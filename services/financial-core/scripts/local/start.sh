#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

mkdir -p "$PGDATA" "$REDIS_DIR" "$LOG_DIR" "$PID_DIR" "${CORE_ZERO_ROOT}/bin"

# Garante que não há conflito com processos de outros terminais antes de iniciar.
if ! pid_alive "${PGDATA}/postmaster.pid" && port_in_use "$PGPORT"; then
  echo "ERRO: porta ${PGPORT} (PostgreSQL) já está ocupada por processo externo não gerenciado. Abortando." >&2
  exit 1
fi
if ! pid_alive "${PID_DIR}/redis.pid" && port_in_use "$REDIS_PORT"; then
  echo "ERRO: porta ${REDIS_PORT} (Redis) já está ocupada por processo externo não gerenciado. Abortando." >&2
  exit 1
fi
if ! pid_alive "${PID_DIR}/core-zero.pid" && port_in_use "$CORE_ZERO_PORT"; then
  echo "ERRO: porta ${CORE_ZERO_PORT} (Financial Core) já está ocupada por processo externo não gerenciado. Abortando." >&2
  exit 1
fi

cd "$CORE_ZERO_ROOT"

if [[ ! -f "${PGDATA}/PG_VERSION" ]]; then
  mise exec -- initdb -D "$PGDATA" -U "$PGUSER" --auth=trust >/dev/null
fi

if ! pid_alive "${PGDATA}/postmaster.pid"; then
  mise exec -- pg_ctl -D "$PGDATA" -l "${LOG_DIR}/postgres.log" \
    -o "-h ${PGHOST} -p ${PGPORT} -k ${PGDATA} -c listen_addresses=127.0.0.1 -c max_connections=200 -c synchronous_commit=on" \
    start >/dev/null
fi

for _ in $(seq 1 30); do
  if mise exec -- pg_isready -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d postgres >/dev/null 2>&1; then
    break
  fi
  sleep 0.2
done

if ! mise exec -- psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d postgres -tc \
  "SELECT 1 FROM pg_database WHERE datname='${PGDATABASE}'" | grep -q 1; then
  mise exec -- psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d postgres \
    -c "CREATE DATABASE ${PGDATABASE};" >/dev/null
fi

if ! pid_alive "${PID_DIR}/redis.pid"; then
  mise exec -- redis-server --bind 127.0.0.1 --port "$REDIS_PORT" --protected-mode yes \
    --save "" --appendonly no --daemonize yes \
    --dir "$REDIS_DIR" --pidfile "${PID_DIR}/redis.pid" --logfile "${LOG_DIR}/redis.log"
fi

redis_ready=false
for _ in $(seq 1 25); do
  if mise exec -- redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping 2>/dev/null | grep -qx PONG; then
    redis_ready=true
    break
  fi
  sleep 0.1
done
if [[ "$redis_ready" != "true" ]]; then
  echo "ERRO: Redis local não respondeu PONG em ${REDIS_ADDR}." >&2
  exit 1
fi

if ! pid_alive "${PID_DIR}/core-zero.pid"; then
  mise exec -- go build -o "$BIN_PATH" ./cmd/core-zero
  nohup "$BIN_PATH" >> "${LOG_DIR}/core-zero.log" 2>&1 < /dev/null &
  echo $! > "${PID_DIR}/core-zero.pid"
fi

for _ in $(seq 1 40); do
  if curl -fsS "http://${HTTP_ADDR}/readyz" >/dev/null 2>&1; then
    echo "Financial Core local ativo em http://${HTTP_ADDR} (PG ${PGHOST}:${PGPORT}, Redis ${REDIS_ADDR})"
    exit 0
  fi
  sleep 0.25
done

echo "ERRO: core-zero não atingiu /readyz em 10s. Últimas linhas do log:" >&2
tail -n 30 "${LOG_DIR}/core-zero.log" >&2 || true
exit 1
