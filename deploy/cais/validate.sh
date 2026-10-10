#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CAIS_DIR="${ROOT_DIR}/deploy/cais"
ACTION="${1:-}"
REQUIRE_DOCKER=0
[[ "${2:-}" == "--require-docker" ]] && REQUIRE_DOCKER=1

free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()'; }
run_go() { (cd "${ROOT_DIR}" && mise exec -- "$@"); }

run_preflight() {
  "${CAIS_DIR}/preflight.sh"
}

run_build() {
  local tmp
  tmp="$(mktemp -d /tmp/cz-16b-build-XXXXXX)"
  trap 'rm -rf "${tmp}"' RETURN
  echo "=== Build Go T2 (CGO_ENABLED=0) ==="
  run_go env CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o "${tmp}/game-engine-server" ./cmd/game-engine-server
  run_go env CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o "${tmp}/sim-report-server" ./cmd/sim-report-server
  echo "OK: game-engine-server e sim-report-server compilados com CGO_ENABLED=0"

  if command -v docker >/dev/null 2>&1; then
    echo "=== Docker build T2 ==="
    docker build -f "${CAIS_DIR}/Dockerfile.game-engine" -t core-zero-game-engine:staging-test "${ROOT_DIR}"
    docker build -f "${CAIS_DIR}/Dockerfile.sim-report" -t core-zero-sim-report:staging-test "${ROOT_DIR}"
  else
    echo "UNAVAILABLE: DOCKER_BUILD=UNAVAILABLE_DOCKER_DAEMON_MISSING (docker CLI ausente neste host)"
    (( REQUIRE_DOCKER == 1 )) && exit 1
  fi
  return 0
}

run_redis_and_smoke_tests() {
  local tmp ge_pid="" sr_pid="" rd_pid=""
  tmp="$(mktemp -d /tmp/cz-16b-smoke-XXXXXX)"
  chmod 700 "${tmp}"
  cleanup_smoke() {
    set +e
    [[ -n "${ge_pid}" ]] && kill -TERM "${ge_pid}" 2>/dev/null && wait "${ge_pid}" 2>/dev/null
    [[ -n "${sr_pid}" ]] && kill -TERM "${sr_pid}" 2>/dev/null && wait "${sr_pid}" 2>/dev/null
    [[ -n "${rd_pid}" ]] && kill -TERM "${rd_pid}" 2>/dev/null && wait "${rd_pid}" 2>/dev/null
    rm -rf "${tmp}"
  }
  trap cleanup_smoke RETURN

  echo "=== 1. Suite Go com -race ==="
  run_go go test -race -count=1 ./...

  echo "=== 2. Redis 8.12.0 descartavel (requirepass) ==="
  local rport rpass
  rport="$(free_port)"
  rpass="$(openssl rand -hex 16)"
  (cd "${ROOT_DIR}" && mise x conda:redis-server -- redis-server --port "${rport}" --bind 127.0.0.1 --requirepass "${rpass}" --save "" --appendonly no --dir "${tmp}" >"${tmp}/redis.log" 2>&1) &
  rd_pid=$!
  python3 - "${rport}" "${rpass}" <<'PY'
import socket, sys, time
port, pw = int(sys.argv[1]), sys.argv[2]
def cmd(s, *parts):
    payload = f"*{len(parts)}\r\n".encode() + b"".join(f"${len(p)}\r\n{p}\r\n".encode() for p in parts)
    s.sendall(payload)
    return s.recv(1024).decode(errors="replace")
for _ in range(30):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1) as s:
            assert "NOAUTH" in cmd(s, "PING"), "Redis respondeu PING sem AUTH!"
            assert "+OK" in cmd(s, "AUTH", pw)
            assert "+PONG" in cmd(s, "PING")
            assert "+OK" in cmd(s, "SET", "cz:16b:probe", "ok")
            assert "ok" in cmd(s, "GET", "cz:16b:probe")
            print("OK: Redis descartavel validado (NOAUTH sem senha, AUTH+PING+SET/GET com senha)")
            sys.exit(0)
    except OSError:
        time.sleep(0.1)
raise SystemExit("ERRO: timeout aguardando Redis descartavel")
PY
  kill -TERM "${rd_pid}" && wait "${rd_pid}" && rd_pid=""

  echo "=== 3. Smoke HTTP /healthz, /readyz (incl. 503 degraded) e SIGTERM ==="
  run_go env CGO_ENABLED=0 go build -o "${tmp}/sim-report-server" ./cmd/sim-report-server
  run_go env CGO_ENABLED=0 go build -o "${tmp}/game-engine-server" ./cmd/game-engine-server

  local sport gport dead_fc
  sport="$(free_port)"; gport="$(free_port)"; dead_fc="$(free_port)"
  SIM_REPORT_ADDR="127.0.0.1:${sport}" SIM_REPORTS_DIR="${tmp}" SIM_FIXTURES_DIR="${ROOT_DIR}/contracts" \
    "${tmp}/sim-report-server" >"${tmp}/sr.log" 2>&1 &
  sr_pid=$!

  GAME_ENGINE_ALLOW_PRIVATE_BIND=false HTTP_ADDR="127.0.0.1:${gport}" DATA_DIR="${tmp}/ge-data" \
    RUN_RECOVERY_ON_STARTUP=false FINANCIAL_CORE_URL="http://127.0.0.1:${dead_fc}" \
    FINANCIAL_CORE_API_KEY="$(openssl rand -hex 16)" GAME_ENGINE_ADMIN_KEY="$(openssl rand -hex 16)" \
    GAME_ENGINE_TOKEN_SECRET="$(openssl rand -hex 32)" GAME_ENGINE_TOKEN_ISSUER="core-zero-pam" \
    "${tmp}/game-engine-server" >"${tmp}/ge.log" 2>&1 &
  ge_pid=$!

  python3 - "${sport}" "${gport}" <<'PY'
import sys, time, urllib.request, urllib.error
sp, gp = int(sys.argv[1]), int(sys.argv[2])
def get_code(url):
    try:
        with urllib.request.urlopen(url, timeout=2) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
for _ in range(40):
    try:
        if get_code(f"http://127.0.0.1:{sp}/readyz") == 200 and get_code(f"http://127.0.0.1:{gp}/healthz") == 200:
            break
    except Exception:
        time.sleep(0.1)
else:
    raise SystemExit("ERRO: timeout no warmup de sim-report/game-engine")
assert get_code(f"http://127.0.0.1:{sp}/healthz") == 200
assert get_code(f"http://127.0.0.1:{sp}/readyz") == 200
assert get_code(f"http://127.0.0.1:{gp}/healthz") == 200
assert get_code(f"http://127.0.0.1:{gp}/readyz") == 503, "game-engine deveria retornar 503 sem Financial Core!"
print("OK: sim-report /healthz=200 /readyz=200; game-engine /healthz=200 /readyz=503 (fail-closed sem FC)")
PY

  kill -TERM "${sr_pid}" && wait "${sr_pid}" && sr_pid=""
  kill -TERM "${ge_pid}" && wait "${ge_pid}" && ge_pid=""
  echo "OK: SIGTERM graceful shutdown (exit 0) em ambos binarios"
}

run_security_audit() {
  echo "=== 1. Security scan T2 (go vet, detrng, govulncheck, gosec, semgrep, bandit) ==="
  "${ROOT_DIR}/scripts/t02/security-scan.sh"

  echo "=== 2. Trivy config deploy/cais ==="
  (cd "${ROOT_DIR}" && mise x trivy@0.77.0 -- trivy config --severity MEDIUM,HIGH,CRITICAL --exit-code 1 deploy/cais)

  echo "=== 3. Gitleaks worktree novo (deploy/cais + Makefile + cmd + docs) ==="
  (cd "${ROOT_DIR}" && mise x gitleaks@8.30.1 -- gitleaks detect --source deploy/cais --no-git --no-banner --redact)
  (cd "${ROOT_DIR}" && mise x gitleaks@8.30.1 -- gitleaks detect --source Makefile --no-git --no-banner --redact)

  echo "=== 4. Gitleaks historico completo (BLOCKED_HISTORICAL_SECRET preservado, sem imprimir valores) ==="
  local hist_rpt
  hist_rpt="$(mktemp /tmp/cz-16b-gl-XXXXXX.json)"
  trap 'rm -f "${hist_rpt}"' RETURN
  (cd "${ROOT_DIR}" && mise x gitleaks@8.30.1 -- gitleaks detect --source . --no-banner --redact -f json -r "${hist_rpt}" >/dev/null 2>&1 || true)
  python3 - "${hist_rpt}" <<'PY'
import json, sys
data = json.load(open(sys.argv[1])) if sys.argv[1] else []
print(f"SECRET_SCAN_STATUS=BLOCKED_HISTORICAL_SECRET (findings_historicos={len(data)}; zero em deploy/cais/)")
PY

  echo "=== 5. Modulos e licencas Go ==="
  run_go go list -m all
}

case "${ACTION}" in
  --preflight) run_preflight ;;
  --build) run_build ;;
  --db-check|--backup-test) "${CAIS_DIR}/install-t1-db-package.sh" --mode=local-disposable ;;
  --test) run_redis_and_smoke_tests ;;
  --security-audit) run_security_audit ;;
  --cais-connect) python3 "${CAIS_DIR}/cais-client.py" connect ;;
  --cais-discover) python3 "${CAIS_DIR}/cais-client.py" discover ;;
  --cais-mcp-check) python3 "${CAIS_DIR}/cais-client.py" mcp-check ;;
  --gates-review) python3 "${CAIS_DIR}/cais-client.py" gates-review ;;
  --package-15a3)
    pkg="${CORE_ZERO_15A3_PACKAGE:-${ROOT_DIR}/../core-zero-t01-nextgen/.runtime-nextgen/packages/core-zero-db-cais-ready.tar.gz}"
    "${CAIS_DIR}/install-t1-db-package.sh" --mode=local-disposable --package="${pkg}"
    ;;
  --readiness)
    run_preflight
    run_build
    "${CAIS_DIR}/install-t1-db-package.sh" --mode=local-disposable
    run_redis_and_smoke_tests
    run_security_audit
    echo "LOCAL_STAGING_PARTIAL_PASS (REMOTE_DEPLOYMENT_READINESS=BLOCKED: docker CLI ausente + BLOCKED_HISTORICAL_SECRET + SDK_020_HASH_DRIFT + PRIVATE_ACCESS)"
    ;;
  *)
    echo "Uso: $0 <--preflight|--build|--db-check|--test|--security-audit|--backup-test|--readiness|--cais-connect|--cais-discover|--cais-mcp-check|--package-15a3|--gates-review>" >&2
    exit 2
    ;;
esac
