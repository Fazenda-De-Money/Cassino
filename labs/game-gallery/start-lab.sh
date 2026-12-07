#!/usr/bin/env bash
set -euo pipefail

LAB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="$LAB_DIR/.runtime"
PIDS_DIR="$RUNTIME_DIR/pids"
LOGS_DIR="$RUNTIME_DIR/logs"
PG_BIN="/home/curto-circuito/.local/share/mise/installs/conda-postgresql/17.12/bin"
REDIS_BIN="/home/curto-circuito/.local/share/mise/installs/conda-redis-server/8.12.0/bin"
PGDATA="$RUNTIME_DIR/pgdata"
REDIS_DIR="$RUNTIME_DIR/redis"
VFAIR_DIR="$LAB_DIR/vendor/vfair-games"
PAROL_DIR="$LAB_DIR/vendor/parol-nights"

mkdir -p "$PIDS_DIR" "$LOGS_DIR" "$REDIS_DIR"

kill_pidfile() {
  local pf="$1"
  if [ -f "$pf" ]; then
    local pid
    pid="$(cat "$pf" 2>/dev/null || true)"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      sleep 0.4
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    fi
    rm -f "$pf"
  fi
}

kill_by_port() {
  local port="$1"
  local pids
  pids="$(ss -tlnp 2>/dev/null | awk -v p=":${port}$" '$4 ~ p {print $NF}' | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | sort -u || true)"
  for pid in $pids; do
    if [ -n "$pid" ]; then
      kill "$pid" 2>/dev/null || true
      sleep 0.3
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    fi
  done
}

wait_http() {
  local url="$1"
  local name="$2"
  local retries="${3:-45}"
  for _ in $(seq 1 "$retries"); do
    if curl -sf --max-time 2 "$url" >/dev/null 2>&1; then
      echo "OK: $name ($url)"
      return 0
    fi
    sleep 0.5
  done
  echo "FALHA: timeout aguardando $name ($url)" >&2
  return 1
}

echo "=== Reiniciando processos isolados da Galeria CORE_ZERO (sem duplicatas) ==="
for name in gallery-server games-api fake-partner-api parol-nights; do
  kill_pidfile "$PIDS_DIR/$name.pid"
done
for p in 4308 4310 4312 4321 4322 4323 4331 4332 4333 4334 4335 4336 4341 4342 4343 4344; do
  kill_by_port "$p"
done

# Postgres isolado (5442)
if [ -f "$PGDATA/PG_VERSION" ]; then
  if ! "$PG_BIN/pg_isready" -h 127.0.0.1 -p 5442 >/dev/null 2>&1; then
    "$PG_BIN/pg_ctl" -D "$PGDATA" -l "$LOGS_DIR/postgres.log" -o "-k $RUNTIME_DIR -p 5442" start
  fi
  echo "OK: postgres (127.0.0.1:5442)"
fi

# Redis isolado (6389)
if ! nc -z 127.0.0.1 6389 2>/dev/null; then
  "$REDIS_BIN/redis-server" --bind 127.0.0.1 --port 6389 --dir "$REDIS_DIR" --daemonize yes --pidfile "$PIDS_DIR/redis.pid" --logfile "$LOGS_DIR/redis.log"
fi
echo "OK: redis (127.0.0.1:6389)"

# VFair games-api (4310) & fake-partner-api (4312)
if [ -f "$VFAIR_DIR/dist/apps/games-api/main.js" ]; then
  (
    cd "$VFAIR_DIR"
    set -a
    source "$VFAIR_DIR/apps/games-api/.env"
    set +a
    nohup node "$VFAIR_DIR/dist/apps/games-api/main.js" > "$LOGS_DIR/games-api.log" 2>&1 < /dev/null &
    echo $! > "$PIDS_DIR/games-api.pid"
  )
  wait_http "http://127.0.0.1:4310/api" "vfair games-api" 30
fi

if [ -f "$VFAIR_DIR/dist/apps/fake-partner-api/main.js" ]; then
  (
    cd "$VFAIR_DIR"
    set -a
    source "$VFAIR_DIR/apps/fake-partner-api/.env"
    set +a
    nohup node "$VFAIR_DIR/dist/apps/fake-partner-api/main.js" > "$LOGS_DIR/fake-partner-api.log" 2>&1 < /dev/null &
    echo $! > "$PIDS_DIR/fake-partner-api.pid"
  )
  for _ in $(seq 1 30); do
    if nc -z 127.0.0.1 4312 2>/dev/null; then
      echo "OK: vfair fake-partner-api (127.0.0.1:4312)"
      break
    fi
    sleep 0.5
  done
fi

# Parol Nights (4342) em modo dev para manter painel debug Free Spins / Hold & Win
if [ -d "$PAROL_DIR/node_modules" ]; then
  (
    cd "$PAROL_DIR"
    nohup npx vite --host 127.0.0.1 --port 4342 --strictPort > "$LOGS_DIR/parol-nights.log" 2>&1 < /dev/null &
    echo $! > "$PIDS_DIR/parol-nights.pid"
  )
  wait_http "http://127.0.0.1:4342/" "parol-nights" 30
fi

# Galeria & servidores estáticos (4308 + portas estáticas dos apps compilados)
nohup node "$LAB_DIR/server/gallery-server.mjs" > "$LOGS_DIR/gallery-server.log" 2>&1 < /dev/null &
echo $! > "$PIDS_DIR/gallery-server.pid"
wait_http "http://127.0.0.1:4308/api/health" "gallery-server" 30

echo "=== Galeria pronta: http://localhost:4308 ==="

if [ "${1:-}" = "--foreground" ]; then
  trap '"$LAB_DIR/stop-lab.sh"; exit 0' INT TERM
  while true; do
    sleep 5
  done
fi
