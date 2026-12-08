#!/usr/bin/env bash
set -euo pipefail

NEXTGEN_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${RUNTIME_DIR:-${NEXTGEN_ROOT}/.runtime-nextgen}"
HTTP_HOST="${FC_07A_HTTP_HOST:-127.0.0.1}"
HTTP_PORT="${FC_07A_HTTP_PORT:-8180}"
PG_HOST="${FC_06A_PGHOST:-127.0.0.1}"
PG_PORT="${FC_06A_PGPORT:-5436}"
PG_DB="${FC_06A_PGDB:-corezero_06a}"
REDIS_HOST="${FC_07A_REDIS_HOST:-127.0.0.1}"
REDIS_PORT="${FC_07A_REDIS_PORT:-6380}"

PID_DIR="${RUNTIME_DIR}/pids-07a"
LOG_DIR="${RUNTIME_DIR}/logs-07a"
REDIS_DIR="${RUNTIME_DIR}/redis-07a"
BIN_PATH="${RUNTIME_DIR}/bin/core-zero-hardened"
ENV_FILE="${RUNTIME_DIR}/hardened-8180.env"

for forbidden in 8080 5432 6379; do
  if [[ "${HTTP_PORT}" == "${forbidden}" || "${PG_PORT}" == "${forbidden}" || "${REDIS_PORT}" == "${forbidden}" ]]; then
    echo "ERRO: porta estável ${forbidden} é proibida no runtime experimental 07A." >&2
    exit 1
  fi
done
if [[ "${HTTP_HOST}" != "127.0.0.1" || "${PG_HOST}" != "127.0.0.1" || "${REDIS_HOST}" != "127.0.0.1" ]]; then
  echo "ERRO: apenas loopback 127.0.0.1 é permitido." >&2
  exit 1
fi

pid_alive() {
  local f="$1"
  [[ -f "$f" ]] && kill -0 "$(head -n 1 "$f" | tr -d '[:space:]')" 2>/dev/null
}

port_in_use() {
  ss -ltnH "sport = :$1" 2>/dev/null | grep -q .
}

ensure_env_file() {
  mkdir -p "${RUNTIME_DIR}" "${PID_DIR}" "${LOG_DIR}" "${REDIS_DIR}" "$(dirname "${BIN_PATH}")"
  if [[ ! -f "${ENV_FILE}" ]]; then
    umask 077
    cat > "${ENV_FILE}" <<EOF
FC_07A_RUNTIME_PASS=$(openssl rand -hex 24)
CORE_ZERO_ADMIN_API_KEY=$(openssl rand -hex 24)
CORE_ZERO_CLIENT_API_KEY=$(openssl rand -hex 24)
CORE_ZERO_PAYOUT_API_KEY=$(openssl rand -hex 24)
CORE_ZERO_TOKEN_SECRET=$(openssl rand -hex 32)
EOF
    chmod 600 "${ENV_FILE}"
  fi
}

cmd_start() {
  ensure_env_file
  # shellcheck disable=SC1090
  source "${ENV_FILE}"

  if ! pid_alive "${PID_DIR}/core-zero.pid" && port_in_use "${HTTP_PORT}"; then
    echo "ERRO: porta ${HTTP_PORT} já está ocupada por outro processo." >&2
    exit 1
  fi
  if ! pid_alive "${PID_DIR}/redis.pid" && port_in_use "${REDIS_PORT}"; then
    echo "ERRO: porta ${REDIS_PORT} já está ocupada por outro processo." >&2
    exit 1
  fi

  if [[ "$("${NEXTGEN_ROOT}/scripts/nextgen/hardened-pg.sh" status 2>/dev/null || true)" != UP* ]]; then
    "${NEXTGEN_ROOT}/scripts/nextgen/hardened-pg.sh" start >/dev/null
  fi
  if ! "${NEXTGEN_ROOT}/scripts/nextgen/hardened-pg.sh" inventory >/dev/null 2>&1; then
    "${NEXTGEN_ROOT}/scripts/nextgen/hardened-pg.sh" init >/dev/null
  fi
  (cd "${NEXTGEN_ROOT}" && mise exec -- psql -h "${RUNTIME_DIR}/pgdata-06a/sock" -p "${PG_PORT}" -U postgres -d "${PG_DB}" -v ON_ERROR_STOP=1 -c "ALTER ROLE cz_fc_runtime WITH PASSWORD '${FC_07A_RUNTIME_PASS}';" >/dev/null)

  if ! pid_alive "${PID_DIR}/redis.pid"; then
    (cd "${NEXTGEN_ROOT}" && mise exec -- redis-server --bind "${REDIS_HOST}" --port "${REDIS_PORT}" --protected-mode yes \
      --save "" --appendonly no --daemonize yes --dir "${REDIS_DIR}" --pidfile "${PID_DIR}/redis.pid" --logfile "${LOG_DIR}/redis.log")
  fi

  if ! pid_alive "${PID_DIR}/core-zero.pid"; then
    (cd "${NEXTGEN_ROOT}" && mise exec -- go build -o "${BIN_PATH}" ./cmd/core-zero)
    (
      export HTTP_ADDR="${HTTP_HOST}:${HTTP_PORT}"
      export DATABASE_URL="postgres://cz_fc_runtime:${FC_07A_RUNTIME_PASS}@${PG_HOST}:${PG_PORT}/${PG_DB}?sslmode=disable"
      export REDIS_ADDR="${REDIS_HOST}:${REDIS_PORT}"
      export CORE_ZERO_SKIP_MIGRATIONS="true"
      export CORE_ZERO_REQUIRE_HARDENED_DB_ROLE="true"
      export CORE_ZERO_REQUIRE_JTI="true"
      export CORE_ZERO_ENFORCE_SCOPES="true"
      export CORE_ZERO_ENABLE_REVOCATION_STORE="true"
      export CORE_ZERO_TOKEN_ISSUER="core-zero-pam"
      export CORE_ZERO_TOKEN_AUDIENCE="core-zero-financial-core"
      export CORE_ZERO_ADMIN_API_KEY CORE_ZERO_CLIENT_API_KEY CORE_ZERO_PAYOUT_API_KEY CORE_ZERO_TOKEN_SECRET
      nohup "${BIN_PATH}" >> "${LOG_DIR}/core-zero.log" 2>&1 < /dev/null &
      echo $! > "${PID_DIR}/core-zero.pid"
    )
  fi

  for _ in $(seq 1 40); do
    if curl -fsS "http://${HTTP_HOST}:${HTTP_PORT}/readyz" >/dev/null 2>&1; then
      echo "Financial Core hardened ativo em http://${HTTP_HOST}:${HTTP_PORT} (PG ${PG_HOST}:${PG_PORT}/${PG_DB} role=cz_fc_runtime, Redis ${REDIS_HOST}:${REDIS_PORT})"
      return 0
    fi
    sleep 0.2
  done
  echo "ERRO: :${HTTP_PORT} não ficou pronta em 8s." >&2
  tail -n 25 "${LOG_DIR}/core-zero.log" >&2 || true
  return 1
}

stop_pid() {
  local f="$1"
  if pid_alive "$f"; then
    local p
    p="$(head -n 1 "$f" | tr -d '[:space:]')"
    kill -TERM "$p" 2>/dev/null || true
    for _ in $(seq 1 20); do
      kill -0 "$p" 2>/dev/null || break
      sleep 0.15
    done
  fi
  rm -f "$f"
}

cmd_stop() {
  stop_pid "${PID_DIR}/core-zero.pid"
  stop_pid "${PID_DIR}/redis.pid"
  "${NEXTGEN_ROOT}/scripts/nextgen/hardened-pg.sh" stop >/dev/null 2>&1 || true
  echo "DOWN"
}

cmd_status() {
  if pid_alive "${PID_DIR}/core-zero.pid" && [[ "$("${NEXTGEN_ROOT}/scripts/nextgen/hardened-pg.sh" status 2>/dev/null || true)" == UP* ]]; then
    echo "UP"
  else
    echo "DOWN"
  fi
}

cmd_health() {
  local pg_sync role_flags
  pg_sync="$(cd "${NEXTGEN_ROOT}" && mise exec -- psql -h "${RUNTIME_DIR}/pgdata-06a/sock" -p "${PG_PORT}" -U postgres -d "${PG_DB}" -Atc "SHOW synchronous_commit;")"
  role_flags="$(cd "${NEXTGEN_ROOT}" && mise exec -- psql -h "${RUNTIME_DIR}/pgdata-06a/sock" -p "${PG_PORT}" -U postgres -d "${PG_DB}" -Atc "SELECT rolsuper||'|'||rolbypassrls FROM pg_roles WHERE rolname='cz_fc_runtime';")"
  echo "pg_06a=up (synchronous_commit=${pg_sync}, cz_fc_runtime super|bypass=${role_flags})"
  echo "redis_07a=$(cd "${NEXTGEN_ROOT}" && mise exec -- redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" ping)"
  echo "healthz=$(curl -fsS "http://${HTTP_HOST}:${HTTP_PORT}/healthz")"
  echo "readyz=$(curl -fsS "http://${HTTP_HOST}:${HTTP_PORT}/readyz")"
}

case "${1:-}" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  health) cmd_health ;;
  *) echo "Uso: $0 {start|stop|status|health}" >&2; exit 2 ;;
esac
