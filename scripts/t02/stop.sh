#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${T02_RUNTIME_DIR:-$ROOT_DIR/.runtime-t02}"
PID_FILE="$RUNTIME_DIR/game-engine.pid"

if [ ! -f "$PID_FILE" ]; then
  echo "game-engine-server (T02) não está registrado em $PID_FILE"
  exit 0
fi

PID="$(cat "$PID_FILE" 2>/dev/null || true)"
if [ -z "$PID" ] || ! kill -0 "$PID" 2>/dev/null; then
  rm -f "$PID_FILE"
  echo "game-engine-server (T02) já encerrado"
  exit 0
fi

if [ -r "/proc/$PID/cmdline" ] && ! tr '\0' ' ' <"/proc/$PID/cmdline" | grep -q "game-engine-server"; then
  echo "erro: PID $PID não corresponde a game-engine-server; abortado por segurança" >&2
  exit 1
fi

kill -TERM "$PID"
for _ in $(seq 1 50); do
  if ! kill -0 "$PID" 2>/dev/null; then
    rm -f "$PID_FILE"
    echo "game-engine-server (PID $PID) encerrado com sucesso"
    exit 0
  fi
  sleep 0.1
done

kill -KILL "$PID" 2>/dev/null || true
rm -f "$PID_FILE"
echo "game-engine-server (PID $PID) finalizado via SIGKILL após timeout"
