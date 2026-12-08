#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

LINES="${1:-50}"
for f in "${LOG_DIR}/core-zero.log" "${LOG_DIR}/postgres.log" "${LOG_DIR}/redis.log"; do
  echo "=== ${f} ==="
  if [[ -f "$f" ]]; then
    tail -n "$LINES" "$f"
  else
    echo "(ausente)"
  fi
done
