#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

echo "[chaos] Executando testes de resiliência com injeção de falha TCP em PG/Redis isolados..."
mise exec -- go test -race -timeout 60s -count=1 -v -run TestChaosResilience ./internal/api
