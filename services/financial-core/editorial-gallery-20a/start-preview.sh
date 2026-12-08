#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$ROOT/.." && pwd)"
PORT="${EDITORIAL_PORT:-4120}"
PID_FILE="$REPO_ROOT/.runtime-nextgen/editorial-20a.pid"
LOG_FILE="$REPO_ROOT/.runtime-nextgen/editorial-20a.log"

mkdir -p "$REPO_ROOT/.runtime-nextgen"

if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "EDITORIAL_20A_RUNNING pid=$(cat "$PID_FILE") url=http://127.0.0.1:${PORT}"
  exit 0
fi

if ss -tln | grep -qE ":${PORT}\b"; then
  echo "ERRO: porta 127.0.0.1:${PORT} ja esta ocupada." >&2
  exit 1
fi

EDITORIAL_PORT="$PORT" nohup node "$ROOT/server.mjs" >"$LOG_FILE" 2>&1 &
echo $! >"$PID_FILE"

for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "EDITORIAL_20A_STARTED pid=$(cat "$PID_FILE") url=http://127.0.0.1:${PORT}"
    exit 0
  fi
  sleep 0.25
done

echo "ERRO: servidor nao respondeu em http://127.0.0.1:${PORT}" >&2
exit 1
