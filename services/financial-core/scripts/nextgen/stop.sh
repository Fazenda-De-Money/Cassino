#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

stop_pidfile() {
  local name="$1"
  local pidfile="$2"
  if pid_alive "$pidfile"; then
    local pid
    pid="$(head -n 1 "$pidfile" | tr -d '[:space:]')"
    kill -TERM "$pid" 2>/dev/null || true
    for _ in $(seq 1 25); do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.2
    done
    echo "Parado ${name} nextgen (PID ${pid})"
  fi
  rm -f "$pidfile"
}

stop_pidfile "core-zero" "${PID_DIR}/core-zero.pid"
stop_pidfile "redis" "${PID_DIR}/redis.pid"

if [[ -f "${PGDATA}/postmaster.pid" ]]; then
  if pid_alive "${PGDATA}/postmaster.pid"; then
    mise exec -- pg_ctl -D "$PGDATA" stop -m fast >/dev/null
    echo "Parado postgres nextgen"
  fi
fi
