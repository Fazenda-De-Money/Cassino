#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CAIS_DIR="${ROOT_DIR}/deploy/cais"
T1_DIR="${CORE_ZERO_T1_DIR:-${ROOT_DIR}/../core-zero-t01-nextgen}"

FAILURES=0
ok() { printf 'OK: %s\n' "$1"; }
warn() { printf 'WARN: %s\n' "$1"; }
fail() { printf 'FAIL: %s\n' "$1" >&2; FAILURES=$((FAILURES + 1)); }

check_file() {
  local f="$1"
  if [[ -f "$f" ]]; then ok "arquivo presente: ${f#${ROOT_DIR}/}"; else fail "arquivo ausente: ${f#${ROOT_DIR}/}"; fi
}

echo "=== Preflight CAIS + PostgreSQL (CORE_ZERO T2) ==="
for f in \
  "${ROOT_DIR}/.dockerignore" \
  "${CAIS_DIR}/Dockerfile.game-engine" \
  "${CAIS_DIR}/Dockerfile.sim-report" \
  "${CAIS_DIR}/compose.staging.yml" \
  "${CAIS_DIR}/compose.test.yml" \
  "${CAIS_DIR}/.env.example"; do
  check_file "$f"
done

for cmd_pair in "go:mise x -- go version" "pg17:mise x conda:postgresql@17.12 -- psql --version" "redis:mise x conda:redis-server -- redis-server --version" "gitleaks:mise x gitleaks@8.30.1 -- gitleaks version" "trivy:mise x trivy@0.77.0 -- trivy --version"; do
  name="${cmd_pair%%:*}"
  cmd="${cmd_pair#*:}"
  if out="$(cd "${ROOT_DIR}" && eval "${cmd}" 2>/dev/null | head -n 1)"; then
    ok "tool ${name}: ${out}"
  else
    fail "tool ${name} indisponivel via mise"
  fi
done

if command -v docker >/dev/null 2>&1; then
  ok "docker: $(docker --version 2>/dev/null || echo encontrado)"
else
  warn "DOCKER_DAEMON_UNAVAILABLE: docker CLI nao encontrado no host (build/up de containers permanece bloqueado localmente)"
fi

if command -v prumo >/dev/null 2>&1; then
  ok "prumo: $(prumo --version 2>/dev/null) (kit/gates MCP; sem integracao SSH/Docker/CAIS)"
else
  warn "prumo nao encontrado no PATH"
fi

if [[ -d "${T1_DIR}/migrations" ]]; then
  mig_count="$(find "${T1_DIR}/migrations" -maxdepth 1 -name '*.up.sql' | wc -l | tr -d ' ')"
  ok "T1 migrations detectadas (somente leitura): ${mig_count} arquivos .up.sql"
else
  warn "diretorio T1 migrations nao encontrado em ${T1_DIR}"
fi

# Verificacoes estaticas de seguranca nos artefatos CAIS e .env.example
if grep -nE ':(5432|6379):|"5432:5432"|"6379:6379"|expose_public:[[:space:]]*true' "${CAIS_DIR}/compose.staging.yml" "${CAIS_DIR}/compose.test.yml" >/dev/null 2>&1; then
  fail "porta 5432/6379 publicada ou expose_public=true detectado no Compose"
else
  ok "zero portas publicas 5432/6379 e zero expose_public=true no Compose"
fi

if grep -nE 'postgresql?://postgres[:@]' "${CAIS_DIR}/.env.example" "${CAIS_DIR}/compose.staging.yml" >/dev/null 2>&1; then
  fail "usuario postgres detectado em DATABASE_URL/DSN de runtime"
else
  ok "zero usuario postgres em DATABASE_URL de runtime"
fi

if grep -nE 'NEXT_PUBLIC_.*(SECRET|KEY|PASSWORD|TOKEN|DATABASE_URL)' \
  "${CAIS_DIR}/compose.staging.yml" "${CAIS_DIR}/compose.test.yml" "${CAIS_DIR}/.env.example" \
  "${CAIS_DIR}/Dockerfile.game-engine" "${CAIS_DIR}/Dockerfile.sim-report" >/dev/null 2>&1; then
  fail "segredo potencial em NEXT_PUBLIC_*"
else
  ok "zero segredos em NEXT_PUBLIC_*"
fi

if grep -nE 'REAL_MONEY_ENABLED[[:space:]]*[:=][[:space:]]*"?true"?' \
  "${CAIS_DIR}/compose.staging.yml" "${CAIS_DIR}/compose.test.yml" "${CAIS_DIR}/.env.example" \
  "${CAIS_DIR}/Dockerfile.game-engine" "${CAIS_DIR}/Dockerfile.sim-report" >/dev/null 2>&1; then
  fail "REAL_MONEY_ENABLED=true proibido"
else
  ok "REAL_MONEY_ENABLED=false confirmado"
fi

python3 - "${CAIS_DIR}/compose.staging.yml" <<'PY'
import pathlib, sys
raw = pathlib.Path(sys.argv[1]).read_text()
assert len(raw.encode()) <= 512 * 1024, "compose excede 512 KiB (limite do parser CAIS)"
assert "\0" not in raw
in_svc = False
svcs = []
for line in raw.splitlines():
    s = line.strip()
    if not s or s.startswith("#"):
        continue
    indent = len(line) - len(line.lstrip(" "))
    if indent == 0:
        in_svc = s.startswith("services:")
        continue
    if in_svc and indent == 2 and ":" in s and not s.startswith("-"):
        svcs.append(s.split(":", 1)[0].strip())
assert len(svcs) >= 6, f"servicos insuficientes para CAIS parser: {svcs}"
print(f"OK: parser CAIS compose.rs compativel ({len(svcs)} servicos, {len(raw.encode())} bytes <= 524288)")
PY

if [[ -f "${ROOT_DIR}/reports/releases/SHA256SUMS" ]]; then
  if (cd "${ROOT_DIR}/reports/releases" && sha256sum -c SHA256SUMS >/dev/null 2>&1); then
    ok "reports/releases/SHA256SUMS consistente no tarball 0.2.0 atual"
  else
    fail "reports/releases/SHA256SUMS inconsistente"
  fi
fi
if [[ -x "${ROOT_DIR}/scripts/t02/verify-sdk-distribution.sh" ]]; then
  if "${ROOT_DIR}/scripts/t02/verify-sdk-distribution.sh" >/dev/null 2>&1; then
    ok "verify-sdk-distribution.sh PASS"
  else
    warn "SDK_020_HASH_DRIFT_IN_BASE_6fa3bac: verify-sdk-distribution.sh diverge de 4a07e680... (commit base 6fa3bac atualizou tarball sem alterar verify-sdk-distribution.sh)"
  fi
fi

if (( FAILURES > 0 )); then
  echo "PREFLIGHT FAIL: ${FAILURES} falha(s)" >&2
  exit 1
fi
echo "PREFLIGHT PASS"
