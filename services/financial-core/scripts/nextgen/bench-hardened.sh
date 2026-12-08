#!/usr/bin/env bash
set -euo pipefail

NEXTGEN_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT_PATH="${1:-${NEXTGEN_ROOT}/.runtime-nextgen/benchmarks/07a-report.json}"

cd "${NEXTGEN_ROOT}"
mise exec -- go run ./cmd/hardenedbench -out "${OUT_PATH}"
