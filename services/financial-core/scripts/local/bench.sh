#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

cd "$CORE_ZERO_ROOT"
mise exec -- go run ./cmd/bench
if [[ -f "${CORE_ZERO_ROOT}/scripts/bench/k6-wallet-load.js" ]] && curl -fsS "http://${HTTP_ADDR}/readyz" >/dev/null 2>&1; then
  mise exec -- k6 run "${CORE_ZERO_ROOT}/scripts/bench/k6-wallet-load.js"
fi
