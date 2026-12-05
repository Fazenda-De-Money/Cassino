#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

REL_DIR="${SDK_RELEASE_OUT_DIR:-$ROOT_DIR/reports/releases}"
TGZ="$REL_DIR/core-zero-consumer-lab-0.2.0.tgz"
MANIFEST="$REL_DIR/core-zero-consumer-lab-0.2.0.manifest.json"
WANT_TGZ_SHA="4a07e6805a6907efdf68e646d4a4686e87590dea88ff271e4b6398561b13ccac"
WANT_MANIFEST_SHA="6905fa38c97f3a9be3872524ae435336fb82fb3789032a228c836972628ee974"

if [ ! -f "$TGZ" ] || [ ! -f "$MANIFEST" ]; then
  ./scripts/t02/build-consumer-sdk-release.sh
fi

python3 - "$TGZ" "$MANIFEST" "$WANT_TGZ_SHA" "$WANT_MANIFEST_SHA" "$ROOT_DIR/consumer-lab/examples/browser-safe-stage.ts" <<'PY'
import hashlib, json, pathlib, re, sys

tgz, manifest, want_tgz, want_manifest, browser_example = [pathlib.Path(p) if i in (0, 1, 4) else p for i, p in enumerate(sys.argv[1:])]
got_tgz = hashlib.sha256(tgz.read_bytes()).hexdigest()
got_manifest = hashlib.sha256(manifest.read_bytes()).hexdigest()
if got_tgz != want_tgz:
    raise SystemExit(f"FAIL: tarball SHA-256 divergente: got={got_tgz} want={want_tgz}")
if got_manifest != want_manifest:
    raise SystemExit(f"FAIL: manifest SHA-256 divergente: got={got_manifest} want={want_manifest}")

data = json.loads(manifest.read_text(encoding="utf-8"))
if data.get("package") != "@core-zero/consumer-lab" or data.get("version") != "0.2.0":
    raise SystemExit(f"FAIL: metadados inesperados no manifest: {data.get('package')}@{data.get('version')}")

src = browser_example.read_text(encoding="utf-8")
if re.search(r'node:[a-z0-9_-]+|\bprocess\.[a-zA-Z_]|\bBuffer\.|\bcreateRequire\s*\(|document\.|window\.', src):
    raise SystemExit("FAIL: browser-safe-stage.ts contem APIs proibidas de Node ou DOM")

print(f"SDK_PACKAGE_PATH={tgz.resolve()}")
print(f"SDK_MANIFEST_PATH={manifest.resolve()}")
print(f"SDK_SHA256_OK={got_tgz}")
print("BROWSER_STAGE_EXAMPLE_PURE_OK")
PY

./scripts/t02/test-consumer-sdk-install.sh
