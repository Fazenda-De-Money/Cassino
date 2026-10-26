#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

mise exec -- go vet ./...
mise exec -- go test -race -count=1 ./...
(cd sim && uv run pytest -v && uv run python -O -m pytest -v)
"$ROOT_DIR/scripts/t02/security-scan.sh"
