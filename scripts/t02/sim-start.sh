#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${T02_RUNTIME_DIR:-$ROOT_DIR/.runtime-t02}"
PID_FILE="$RUNTIME_DIR/sim-report.pid"
LOG_FILE="$RUNTIME_DIR/sim-report.log"
BIN_PATH="$RUNTIME_DIR/sim-report-server"

export SIM_REPORT_ADDR="${SIM_REPORT_ADDR:-127.0.0.1:8181}"
export SIM_REPORTS_DIR="${SIM_REPORTS_DIR:-$RUNTIME_DIR/reports/stats}"
export SIM_FIXTURES_DIR="${SIM_FIXTURES_DIR:-$ROOT_DIR/contracts}"

case "$SIM_REPORT_ADDR" in
  127.0.0.1:*|localhost:*|"[::1]":*) ;;
  *)
    echo "erro: SIM_REPORT_ADDR deve usar exclusivamente loopback (127.0.0.1 / localhost / [::1])" >&2
    exit 1
    ;;
esac

mkdir -p "$RUNTIME_DIR" "$SIM_REPORTS_DIR/experiments"
chmod 0700 "$RUNTIME_DIR"

if [ -f "$PID_FILE" ]; then
  OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    echo "sim-report-server (T02) já em execução (PID $OLD_PID)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

shopt -s nullglob
EXISTING_EXPS=("$SIM_REPORTS_DIR/experiments"/*.json)
shopt -u nullglob
if [ ${#EXISTING_EXPS[@]} -eq 0 ] && [ -x "$ROOT_DIR/sim/.venv/bin/python" ]; then
  PYTHONPATH="$ROOT_DIR/sim" "$ROOT_DIR/sim/.venv/bin/python" -m simulator.cli \
    --models all --modes default --rounds 10000 --seed 20260402 \
    --experiment-id exp-07b-local-seed --skip-charts --out-dir "$SIM_REPORTS_DIR" >/dev/null
fi

(cd "$ROOT_DIR" && mise exec -- go build -o "$BIN_PATH" ./cmd/sim-report-server)
touch "$LOG_FILE"
chmod 0600 "$LOG_FILE"

nohup "$BIN_PATH" -addr "$SIM_REPORT_ADDR" -reports-dir "$SIM_REPORTS_DIR" -fixtures-dir "$SIM_FIXTURES_DIR" >>"$LOG_FILE" 2>&1 &
NEW_PID=$!
echo "$NEW_PID" >"$PID_FILE"
chmod 0600 "$PID_FILE"

for _ in $(seq 1 40); do
  if ! kill -0 "$NEW_PID" 2>/dev/null; then
    echo "erro: sim-report-server encerrou prematuramente; veja $LOG_FILE" >&2
    rm -f "$PID_FILE"
    exit 1
  fi
  if curl -sf "http://${SIM_REPORT_ADDR}/healthz" >/dev/null 2>&1 && curl -sf "http://${SIM_REPORT_ADDR}/readyz" >/dev/null 2>&1; then
    echo "sim-report-server iniciado em http://${SIM_REPORT_ADDR} (PID $NEW_PID)"
    exit 0
  fi
  sleep 0.1
done

echo "erro: timeout aguardando /healthz e /readyz em http://${SIM_REPORT_ADDR}" >&2
exit 1
