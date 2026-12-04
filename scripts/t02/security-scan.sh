#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

GOPATH_BIN="$(mise exec -- go env GOPATH)/bin"
GOBIN_DIR="$(mise exec -- go env GOBIN)"
export PATH="${GOBIN_DIR:+$GOBIN_DIR:}$GOPATH_BIN:$PATH"

echo "=== 1. go vet ==="
mise exec -- go vet ./...

echo "=== 2. detrng runtime isolation ==="
if mise exec -- go list -deps \
  ./cmd/engine-cli ./cmd/game-engine-server ./cmd/sim-report-server \
  ./internal/engine ./internal/httpapi ./internal/mathsdk ./internal/view ./internal/simservice ./internal/projector \
  | grep -q detrng; then
  echo "FAIL: detrng encontrado em dependências de runtime"
  exit 1
fi
echo "OK: NO_DETRNG"

echo "=== 3. govulncheck ==="
if mise exec -- which govulncheck >/dev/null 2>&1; then
  mise exec -- govulncheck ./...
else
  echo "UNAVAILABLE: govulncheck não instalado"
fi

echo "=== 4. gosec ==="
if mise exec -- which gosec >/dev/null 2>&1; then
  mise exec -- gosec -fmt=text -quiet ./...
else
  echo "UNAVAILABLE: gosec não instalado"
fi

echo "=== 5. semgrep (offline, alvos reais Go/Python/JS/TS) ==="
SEMGREP_SEND_METRICS=off uvx --offline --from semgrep semgrep \
  --config .semgrep/t02-security-rules.yml \
  --metrics=off --no-git-ignore \
  internal/ cmd/ sim/simulator/ sim/tests/ load/ consumer-lab/src/ consumer-lab/examples/

echo "=== 6. bandit (sim/simulator) ==="
uvx bandit -r sim/simulator

echo "=== 7. codeql ==="
if command -v codeql >/dev/null 2>&1; then
  echo "CodeQL presente no host"
else
  echo "UNAVAILABLE: codeql CLI ausente localmente"
fi
