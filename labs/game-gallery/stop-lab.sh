#!/usr/bin/env bash
set -euo pipefail

LAB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="$LAB_DIR/.runtime"
PIDS_DIR="$RUNTIME_DIR/pids"
PG_BIN="/home/curto-circuito/.local/share/mise/installs/conda-postgresql/17.12/bin"
PGDATA="$RUNTIME_DIR/pgdata"

for name in gallery-server parol-nights fake-partner-api games-api redis; do
  pf="$PIDS_DIR/$name.pid"
  if [ -f "$pf" ]; then
    pid="$(cat "$pf" 2>/dev/null || true)"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
    rm -f "$pf"
  fi
done

if [ -f "$PGDATA/PG_VERSION" ] && "$PG_BIN/pg_isready" -h 127.0.0.1 -p 5442 >/dev/null 2>&1; then
  "$PG_BIN/pg_ctl" -D "$PGDATA" stop
fi
echo "Serviços da galeria encerrados."
