#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

REL_DIR="${SDK_RELEASE_OUT_DIR:-$ROOT_DIR/reports/releases}"
TGZ="$REL_DIR/core-zero-consumer-lab-0.2.0.tgz"
TSC_BIN="${TSC_BIN:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.bin/tsc}"
AJV_PKG_DIR="${AJV_PKG_DIR:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv}"
NODE_TYPES_DIR="${NODE_TYPES_DIR:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/@types+node@24.19.4/node_modules/@types}"

if [ ! -f "$TGZ" ]; then
  echo "FAIL: tarball nao encontrado em $TGZ" >&2
  exit 1
fi
if [ ! -d "$AJV_PKG_DIR" ]; then
  echo "FAIL: ajv@8.20.0 local nao encontrado em $AJV_PKG_DIR" >&2
  exit 1
fi

TMP="$(mktemp -d /tmp/cz-sdk-consumer-XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

echo "=== 1. Instalar tarball em projeto consumidor isolado offline ==="
mkdir -p "$TMP/node_modules/@core-zero/consumer-lab" "$TMP/node_modules/@types"
tar -xzf "$TGZ" -C "$TMP/node_modules/@core-zero/consumer-lab" --strip-components=1
ln -s "$AJV_PKG_DIR" "$TMP/node_modules/ajv"
if [ -d "$NODE_TYPES_DIR/node" ]; then
  cp -r "$NODE_TYPES_DIR/node" "$TMP/node_modules/@types/node"
  if [ -e "$NODE_TYPES_DIR/../undici-types" ]; then
    ln -s "$(readlink -f "$NODE_TYPES_DIR/../undici-types")" "$TMP/node_modules/undici-types"
  fi
fi

cat > "$TMP/package.json" <<'JSON'
{
  "name": "tmp-sdk-consumer",
  "private": true,
  "type": "module",
  "dependencies": {
    "@core-zero/consumer-lab": "0.2.0",
    "ajv": "^8.20.0"
  }
}
JSON

echo "=== 2. Auditoria do conteudo empacotado (zero leaks / zero paths locais) ==="
PKG="$TMP/node_modules/@core-zero/consumer-lab"
test -f "$PKG/dist/index.js" && test -f "$PKG/dist/index.d.ts"
test -f "$PKG/dist/node-ajv.js" && test -f "$PKG/dist/node-ajv.d.ts"
test -f "$PKG/schemas/event-book-v1.schema.json" && test -f "$PKG/schemas/visual-op-v1.schema.json"
test -f "$PKG/fixtures/approved/manifest.json" && test -f "$PKG/package-manifest.json"
if grep -rnE '/home/|/Users/|BEGIN (RSA|EC|OPENSSH) PRIVATE KEY' "$PKG"; then
  echo "FAIL: path local ou chave privada encontrada no pacote" >&2
  exit 1
fi
if grep -rnE 'server_seed|private_key|api_key|token_hash' "$PKG/fixtures" "$PKG/schemas"; then
  echo "FAIL: marcador sensivel vazou nas fixtures ou schemas do pacote" >&2
  exit 1
fi
echo "TARBALL_AUDIT_OK"

echo "=== 3. Teste runtime browser-safe (@core-zero/consumer-lab/browser) ==="
cat > "$TMP/browser-check.mjs" <<'JS'
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  ControlledClock,
  PresentationConsumer,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
  createStagePresentationSession,
  createStructuralValidator,
  validateRawOrParsedEventBook,
} from "@core-zero/consumer-lab/browser";

const pkgRoot = path.resolve("node_modules/@core-zero/consumer-lab");
// Garantir zero referencia Node nos arquivos JS/DTS do grafo browser
for (const entry of fs.readdirSync(path.join(pkgRoot, "dist")).filter((f) => f !== "node-ajv.js" && f !== "node-ajv.d.ts")) {
  const txt = fs.readFileSync(path.join(pkgRoot, "dist", entry), "utf8");
  assert.equal(/\bnode:|process\.|Buffer\.|\bcreateRequire\b/.test(txt), false, `leak Node em dist/${entry}`);
}

const require = createRequire(import.meta.url);
const Ajv2020 = require("ajv/dist/2020").default || require("ajv/dist/2020");
const bookSchema = JSON.parse(fs.readFileSync(path.join(pkgRoot, "schemas/event-book-v1.schema.json"), "utf8"));
const opSchema = JSON.parse(fs.readFileSync(path.join(pkgRoot, "schemas/visual-op-v1.schema.json"), "utf8"));
const validator = createStructuralValidator(Ajv2020, bookSchema, opSchema);

const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, "fixtures/approved/manifest.json"), "utf8"));
assert.equal(manifest.total_fixtures, 23);

const clock = new ControlledClock();
const session = createStagePresentationSession({
  structuralValidator: validator,
  adapter: new ReferencePixiStubAdapter(),
  fallbackAdapter: new ReferenceDOMSVGAdapter(),
  clock,
});

const rouletteRaw = fs.readFileSync(path.join(pkgRoot, manifest.fixtures.find((f) => f.model_id === "roulette_eu").path), "utf8");
const parsed = validateRawOrParsedEventBook(rouletteRaw, validator);
assert.equal(parsed.ok, true);

const run = session.loadAndStart(rouletteRaw, { reducedMotion: true });
for (let i = 0; i < 32; i++) { await Promise.resolve(); clock.runAll(); }
const res = await run;
assert.equal(res.status, "COMPLETED");
const rep = session.replay({ reducedMotion: true });
for (let i = 0; i < 32; i++) { await Promise.resolve(); clock.runAll(); }
const repRes = await rep;
assert.equal(repRes.replayed, true);
assert.equal(session.getSnapshot().replayCount, 1);

await session.dispose();
assert.equal(session.getResourceStats().activeTimers, 0);

const direct = new PresentationConsumer({ structuralValidator: validator, adapter: new ReferenceDOMSVGAdapter(), clock });
const coinRaw = fs.readFileSync(path.join(pkgRoot, manifest.fixtures.find((f) => f.model_id === "coinflip").path), "utf8");
const cRun = direct.present(coinRaw, { reducedMotion: true });
for (let i = 0; i < 32; i++) { await Promise.resolve(); clock.runAll(); }
assert.equal((await cRun).status, "COMPLETED");
await direct.unmount();
console.log("CONSUMER_TMP_BROWSER_OK");
JS
(cd "$TMP" && node browser-check.mjs)

echo "=== 4. Teste runtime Node (@core-zero/consumer-lab/node) ==="
cat > "$TMP/node-check.mjs" <<'JS'
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateRawOrParsedEventBook } from "@core-zero/consumer-lab";
import { createNodeStructuralValidator } from "@core-zero/consumer-lab/node";

const validator = createNodeStructuralValidator();
const pkgRoot = path.resolve("node_modules/@core-zero/consumer-lab");
const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, "fixtures/approved/manifest.json"), "utf8"));
for (const item of manifest.fixtures) {
  const raw = fs.readFileSync(path.join(pkgRoot, item.path), "utf8");
  const res = validateRawOrParsedEventBook(raw, validator);
  assert.equal(res.ok, true, `falha em ${item.path}`);
}
const bad = validateRawOrParsedEventBook('{"schema_version":"event-book-v2"}', validator);
assert.equal(bad.ok, false);
console.log(`CONSUMER_TMP_NODE_OK: ${manifest.fixtures.length}/23 fixtures`);
JS
(cd "$TMP" && env -u AJV2020_PATH node node-check.mjs)

echo "=== 5. Teste de definicoes TypeScript (.d.ts) no consumidor isolado (Browser + Node) ==="
cat > "$TMP/tsconfig.browser.json" <<'JSON'
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023", "DOM"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "types": [],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["browser-types-check.ts"]
}
JSON
cat > "$TMP/browser-types-check.ts" <<'TS'
import {
  PresentationConsumer,
  ReferenceDOMSVGAdapter,
  createStagePresentationSession,
  evaluateVerificationEvidence,
  type EventBook,
  type StagePresentationViewModel,
} from "@core-zero/consumer-lab/browser";

const checkType = (b: EventBook): string => b.authoritative_summary.outcome_integrity_hash;
void PresentationConsumer;
void ReferenceDOMSVGAdapter;
void createStagePresentationSession;
void evaluateVerificationEvidence;
void checkType;
export type { StagePresentationViewModel };
TS
(cd "$TMP" && "$TSC_BIN" -p tsconfig.browser.json)
echo "CONSUMER_TMP_BROWSER_TYPES_OK"

cat > "$TMP/tsconfig.json" <<'JSON'
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "typeRoots": ["./node_modules/@types"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["types-check.ts"]
}
JSON
cat > "$TMP/types-check.ts" <<'TS'
import {
  PresentationConsumer,
  createStagePresentationSession,
  evaluateVerificationEvidence,
  type EventBook,
  type StagePresentationViewModel,
} from "@core-zero/consumer-lab";
import { ReferenceDOMSVGAdapter } from "@core-zero/consumer-lab/browser";
import { createNodeStructuralValidator } from "@core-zero/consumer-lab/node";

const v = createNodeStructuralValidator();
const session = createStagePresentationSession({
  structuralValidator: v,
  adapter: new ReferenceDOMSVGAdapter(),
});
const snap: StagePresentationViewModel = session.getSnapshot();
const checkType = (b: EventBook): string => b.authoritative_summary.outcome_integrity_hash;
void PresentationConsumer;
void evaluateVerificationEvidence;
void snap;
void checkType;
TS
(cd "$TMP" && "$TSC_BIN" -p tsconfig.json)
echo "CONSUMER_TMP_TYPES_OK"
