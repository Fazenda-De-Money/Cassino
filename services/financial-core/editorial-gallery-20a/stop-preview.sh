#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$ROOT/.." && pwd)"
PID_FILE="$REPO_ROOT/.runtime-nextgen/editorial-20a.pid"

if [ -f "$PID_FILE" ]; then
  PID="$(cat "$PID_FILE")"
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID"
    sleep 0.3
  fi
  rm -f "$PID_FILE"
  echo "EDITORIAL_20A_STOPPED"
else
  echo "EDITORIAL_20A_NOT_RUNNING"
fi
