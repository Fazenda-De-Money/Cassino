#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

cd "$CORE_ZERO_ROOT"
mise exec -- go vet ./...
mise exec -- go test -race -count=1 ./...
