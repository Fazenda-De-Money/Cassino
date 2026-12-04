#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

TSC_BIN="${TSC_BIN:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.bin/tsc}"
NODE_TYPES_DIR="${NODE_TYPES_DIR:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/@types+node@24.19.4/node_modules/@types}"
export AJV2020_PATH="${AJV2020_PATH:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js}"

echo "=== 1. TypeScript strict typecheck (tsc) ==="
if [ -x "$TSC_BIN" ]; then
  if [ -d "$NODE_TYPES_DIR" ]; then
    "$TSC_BIN" -p consumer-lab/tsconfig.json --typeRoots "$NODE_TYPES_DIR"
  else
    "$TSC_BIN" -p consumer-lab/tsconfig.json
  fi
  echo "TSC_TYPECHECK_OK"
else
  echo "UNAVAILABLE: tsc nao encontrado em $TSC_BIN"
  exit 1
fi

echo "=== 2. Node 24 TypeScript tests (unitarios, cenarios, PBT, corridas, Go/TS, Estudio) ==="
node --test consumer-lab/tests/*.test.ts

echo "=== 3. Executaveis de demonstracao ==="
node consumer-lab/examples/demo-presentation.ts >/dev/null
echo "DEMO_PRESENTATION_OK"
node consumer-lab/examples/demo-studio-verification.ts >/dev/null
echo "DEMO_STUDIO_VERIFICATION_OK"

echo "=== 4. Python jsonschema Draft 2020-12 (consumer + projector) ==="
uvx --offline --with jsonschema python3 scripts/t02/validate-consumer-contracts.py
uvx --offline --with jsonschema python3 scripts/t02/validate-projector-contracts.py

echo "=== 5. AJV 8 Draft 2020-12 strict + BigInt ==="
node scripts/t02/validate-projector-ajv.mjs

echo "=== 6. Build do Pacote Local Consumer SDK (@core-zero/consumer-lab@0.2.0) ==="
./scripts/t02/build-consumer-sdk-release.sh

echo "=== 7. Teste Isolado de Instalacao e Tipagem do SDK ==="
./scripts/t02/test-consumer-sdk-install.sh
