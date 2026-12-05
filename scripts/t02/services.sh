#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$ROOT_DIR/scripts/t02"
FC_URL="${FINANCIAL_CORE_URL:-http://127.0.0.1:8080}"

inspect_dep_readonly() {
  local label="$1" url="$2"
  echo "--- Dependência externa (somente leitura): ${label} (${url}) ---"
  if curl -sf -m 2 "${url}/healthz" >/dev/null 2>&1; then
    echo "HEALTH: ONLINE ($(curl -sf -m 2 "${url}/healthz"))"
    echo "READYZ: $(curl -sf -m 2 "${url}/readyz" || echo '{"status":"unavailable"}')"
  else
    echo "HEALTH: UNAVAILABLE"
  fi
}

cmd="${1:-status}"
case "$cmd" in
  status)
    echo "=== Game Engine (:8081) ==="
    "$SCRIPT_DIR/status.sh" || true
    echo "=== Simulation Report (:8181) ==="
    "$SCRIPT_DIR/sim-status.sh" || true
    inspect_dep_readonly "Financial Core (:8080)" "$FC_URL"
    ;;
  health)
    echo "=== Game Engine (:8081) ==="
    "$SCRIPT_DIR/health.sh" || echo "UNAVAILABLE (:8081)"
    echo "=== Simulation Report (:8181) ==="
    "$SCRIPT_DIR/sim-health.sh" || echo "UNAVAILABLE (:8181)"
    inspect_dep_readonly "Financial Core (:8080)" "$FC_URL"
    ;;
  start-sim)
    "$SCRIPT_DIR/sim-start.sh"
    ;;
  stop-sim)
    "$SCRIPT_DIR/sim-stop.sh"
    ;;
  start-engine)
    "$SCRIPT_DIR/start.sh"
    ;;
  stop-engine)
    "$SCRIPT_DIR/stop.sh"
    ;;
  start-all)
    "$SCRIPT_DIR/sim-start.sh"
    "$SCRIPT_DIR/start.sh"
    ;;
  stop-all)
    "$SCRIPT_DIR/stop.sh"
    "$SCRIPT_DIR/sim-stop.sh"
    ;;
  *)
    echo "uso: $0 {status|health|start-sim|stop-sim|start-engine|stop-engine|start-all|stop-all}" >&2
    exit 1
    ;;
esac
