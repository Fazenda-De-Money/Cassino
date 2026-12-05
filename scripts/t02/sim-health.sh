#!/usr/bin/env bash
set -euo pipefail

SIM_REPORT_ADDR="${SIM_REPORT_ADDR:-127.0.0.1:8181}"

for ep in /healthz /readyz /v1/models /v1/simulations /v1/fixtures; do
  echo "=== ${ep} ==="
  curl -sf -D - "http://${SIM_REPORT_ADDR}${ep}" | awk 'BEGIN{body=0} /^\r?$/{body=1; next} !body && /X-Core-Zero-/ {print} body {print; exit}'
done
