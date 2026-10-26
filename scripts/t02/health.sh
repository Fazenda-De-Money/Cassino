#!/usr/bin/env bash
set -euo pipefail

HTTP_ADDR="${HTTP_ADDR:-127.0.0.1:8081}"
echo "=== /healthz ==="
curl -sf "http://${HTTP_ADDR}/healthz"
echo ""
echo "=== /readyz ==="
curl -sf "http://${HTTP_ADDR}/readyz"
echo ""
