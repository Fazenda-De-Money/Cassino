#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${T02_RUNTIME_DIR:-$ROOT_DIR/.runtime-t02}"
PID_FILE="$RUNTIME_DIR/sim-report.pid"
SIM_REPORT_ADDR="${SIM_REPORT_ADDR:-127.0.0.1:8181}"

if [ -f "$PID_FILE" ]; then
  PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
    echo "RUNNING pid=$PID addr=http://${SIM_REPORT_ADDR}"
    curl -sf "http://${SIM_REPORT_ADDR}/healthz" || echo '{"status":"unreachable"}'
    echo ""
    curl -sf "http://${SIM_REPORT_ADDR}/readyz" || echo '{"status":"not_ready"}'
    echo ""
    exit 0
  fi
fi

echo "STOPPED"
exit 1
