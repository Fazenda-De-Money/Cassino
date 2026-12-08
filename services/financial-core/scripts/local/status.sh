#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

report_proc() {
  local name="$1"
  local pidfile="$2"
  if pid_alive "$pidfile"; then
    echo "${name}: running (pid=$(head -n 1 "$pidfile" | tr -d '[:space:]'))"
  else
    echo "${name}: stopped"
  fi
}

report_proc "core-zero" "${PID_DIR}/core-zero.pid"
report_proc "postgres" "${PGDATA}/postmaster.pid"
report_proc "redis" "${PID_DIR}/redis.pid"
echo "--- sockets ---"
ss -ltn "sport = :${CORE_ZERO_PORT} or sport = :${PGPORT} or sport = :${REDIS_PORT}" || true
echo "--- endpoints ---"
curl -sS "http://${HTTP_ADDR}/healthz" && echo
curl -sS "http://${HTTP_ADDR}/readyz" && echo
