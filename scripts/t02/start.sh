#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${T02_RUNTIME_DIR:-$ROOT_DIR/.runtime-t02}"
PID_FILE="$RUNTIME_DIR/game-engine.pid"
LOG_FILE="$RUNTIME_DIR/game-engine.log"
BIN_PATH="$RUNTIME_DIR/game-engine-server"

mkdir -p "$RUNTIME_DIR"
chmod 0700 "$RUNTIME_DIR"

if [ -f "$PID_FILE" ]; then
  OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    echo "game-engine-server (T02) já em execução (PID $OLD_PID)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

export HTTP_ADDR="${HTTP_ADDR:-127.0.0.1:8081}"
export DATA_DIR="${DATA_DIR:-$RUNTIME_DIR/data}"
export FINANCIAL_CORE_URL="${FINANCIAL_CORE_URL:-http://127.0.0.1:8080}"

if [ -z "${FINANCIAL_CORE_API_KEY:-}" ] || [ -z "${GAME_ENGINE_ADMIN_KEY:-}" ]; then
  echo "erro: defina FINANCIAL_CORE_API_KEY e GAME_ENGINE_ADMIN_KEY antes de iniciar" >&2
  exit 1
fi

(cd "$ROOT_DIR" && mise exec -- go build -o "$BIN_PATH" ./cmd/game-engine-server)
touch "$LOG_FILE"
chmod 0600 "$LOG_FILE"

nohup "$BIN_PATH" >>"$LOG_FILE" 2>&1 &
NEW_PID=$!
echo "$NEW_PID" >"$PID_FILE"
chmod 0600 "$PID_FILE"

for _ in $(seq 1 40); do
  if ! kill -0 "$NEW_PID" 2>/dev/null; then
    echo "erro: game-engine-server encerrou prematuramente; veja $LOG_FILE" >&2
    rm -f "$PID_FILE"
    exit 1
  fi
  if curl -sf "http://${HTTP_ADDR}/healthz" >/dev/null 2>&1; then
    echo "game-engine-server iniciado em http://${HTTP_ADDR} (PID $NEW_PID)"
    exit 0
  fi
  sleep 0.1
done

echo "erro: timeout aguardando /healthz em http://${HTTP_ADDR}" >&2
exit 1
