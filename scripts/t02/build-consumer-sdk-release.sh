#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

TSC_BIN="${TSC_BIN:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.bin/tsc}"
NODE_TYPES_DIR="${NODE_TYPES_DIR:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/@types+node@24.19.4/node_modules/@types}"
OUT_DIR="${SDK_RELEASE_OUT_DIR:-$ROOT_DIR/reports/releases}"

if [ ! -x "$TSC_BIN" ]; then
  echo "FAIL: tsc nao encontrado em $TSC_BIN" >&2
  exit 1
fi

echo "=== 1. Verificar integridade SHA-256 dos contratos congelados (03B.2) ==="
python3 - <<'PY'
import hashlib, pathlib, sys

checks = {
    "contracts/event-book-v1.schema.json": "d2de17df1d8ff09325e7bb70975e213d13a7f3a0261a2b0175e44637a4454075",
    "contracts/visual-op-v1.schema.json": "4c0006d056d747cdb1361c92813f8b5e725741a9ff3bcc037e4380819942b025",
    "contracts/presentation-fixtures/coinflip-loss.fixture.json": "78ce045ffc012cbdc3d114cde7888c12116d1180c1833dda6487cdf55d6aea1c",
    "contracts/presentation-fixtures/coinflip-win.fixture.json": "695ed739af65427d76f60875863dd436a90c226ad879511a54dea1c21ded927d",
    "contracts/presentation-fixtures/dice-exact-win.fixture.json": "d02dcd349b9ae7893c402d2dc2d017fb11af0dbe85854735ef38535d7525aa6c",
    "contracts/presentation-fixtures/dice-high-loss.fixture.json": "fbd683619fd4328c2f2c9edcfe39c0ee0929592ae2d94f3520023dafd4b87189",
    "contracts/presentation-fixtures/roulette-red-win.fixture.json": "660d414efba090e61c5a604341b8cc7014d8bf2b8220bc5d8311b3c67e69c159",
    "contracts/presentation-fixtures/roulette-zero-loss.fixture.json": "69f55a0b359fa8037a48433028aab203db7c39ca13ebb0b8c7194bf4d42fa4d6",
    "contracts/presentation-fixtures/slots-double-cherry-win.fixture.json": "721b5869b5df7203371b22d94437bf2fd7b073948c2c5091414a22fec6600810",
    "contracts/presentation-fixtures/slots-no-win-loss.fixture.json": "8241b19304af86747aedbbed8be2221ea7ea78735ae4a23b1b40a6e3f3874817",
}
for rel, want in checks.items():
    got = hashlib.sha256(pathlib.Path(rel).read_bytes()).hexdigest()
    if got != want:
        print(f"FAIL: SHA-256 mismatch em {rel}: got={got} want={want}", file=sys.stderr)
        sys.exit(1)
print(f"FROZEN_CONTRACTS_SHA256_OK: {len(checks)}/{len(checks)}")
PY

STAGE="$(mktemp -d /tmp/cz-sdk-stage-XXXXXX)"
trap 'rm -rf "$STAGE"' EXIT

echo "=== 2. Preparar staging isolado e compilar JS + .d.ts ==="
cp -r consumer-lab/src "$STAGE/src"
cp consumer-lab/package.json consumer-lab/tsconfig.json consumer-lab/tsconfig.build.json consumer-lab/README.md "$STAGE/"
python3 - "$STAGE/src" <<'PY'
import pathlib, re, sys
for p in pathlib.Path(sys.argv[1]).glob("*.ts"):
    text = p.read_text(encoding="utf-8")
    text = re.sub(r"""((?:from|import)\s+["']\./[^"']+)\.ts(["'])""", r"\1.js\2", text)
    p.write_text(text, encoding="utf-8")
PY

if [ -d "$NODE_TYPES_DIR" ]; then
  "$TSC_BIN" -p "$STAGE/tsconfig.build.json" --typeRoots "$NODE_TYPES_DIR"
else
  "$TSC_BIN" -p "$STAGE/tsconfig.build.json"
fi

echo "=== 3. Anexar schemas aprovados, fixtures autorizadas e gerar manifestos ==="
mkdir -p "$STAGE/schemas" "$STAGE/fixtures/approved/frozen" "$STAGE/fixtures/approved/projector" "$STAGE/fixtures/approved/consumer"
cp contracts/event-book-v1.schema.json contracts/visual-op-v1.schema.json "$STAGE/schemas/"
cp contracts/presentation-fixtures/*.fixture.json "$STAGE/fixtures/approved/frozen/"
cp contracts/projector-fixtures/*.fixture.json "$STAGE/fixtures/approved/projector/"
cp consumer-lab/fixtures/positive/*.fixture.json "$STAGE/fixtures/approved/consumer/"

python3 - "$STAGE" <<'PY'
import hashlib, json, pathlib, sys

stage = pathlib.Path(sys.argv[1])
approved = stage / "fixtures" / "approved"
fixtures_meta = []
for group in ("frozen", "projector", "consumer"):
    for f in sorted((approved / group).glob("*.fixture.json")):
        data = json.loads(f.read_text(encoding="utf-8"))
        fixtures_meta.append({
            "group": group,
            "path": f"fixtures/approved/{group}/{f.name}",
            "book_id": data["book_id"],
            "model_id": data["model"]["model_id"],
            "mode": data["model"]["mode"],
            "sha256": hashlib.sha256(f.read_bytes()).hexdigest(),
        })

(approved / "manifest.json").write_text(json.dumps({
    "schema_version": "event-book-v1",
    "total_fixtures": len(fixtures_meta),
    "fixtures": fixtures_meta,
}, indent=2) + "\n", encoding="utf-8")

pkg = json.loads((stage / "package.json").read_text(encoding="utf-8"))
file_hashes = {}
for folder in ("dist", "schemas", "fixtures"):
    for f in sorted((stage / folder).rglob("*")):
        if f.is_file():
            rel = f.relative_to(stage).as_posix()
            file_hashes[rel] = hashlib.sha256(f.read_bytes()).hexdigest()
for top in ("package.json", "README.md"):
    f = stage / top
    file_hashes[top] = hashlib.sha256(f.read_bytes()).hexdigest()

manifest = {
    "package": pkg["name"],
    "version": pkg["version"],
    "local_only": True,
    "real_money_enabled": False,
    "exports": pkg["exports"],
    "peerDependencies": pkg["peerDependencies"],
    "dependencyLicenses": {
        "ajv": {"version": "8.20.0", "license": "MIT", "role": "peerDependency"},
        "typescript": {"version": "5.9.3", "license": "Apache-2.0", "role": "build-time"},
    },
    "frozenSchemaSha256": {
        "schemas/event-book-v1.schema.json": file_hashes["schemas/event-book-v1.schema.json"],
        "schemas/visual-op-v1.schema.json": file_hashes["schemas/visual-op-v1.schema.json"],
    },
    "fileSha256": file_hashes,
}
(stage / "package-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
PY

rm -rf "$STAGE/src" "$STAGE/tsconfig.json" "$STAGE/tsconfig.build.json"

echo "=== 4. Empacotar tarball local (npm pack, zero publish) ==="
mkdir -p "$OUT_DIR"
TARBALL_NAME="$(npm pack "$STAGE" --pack-destination "$OUT_DIR" --silent | tail -n 1)"
MANIFEST_OUT="$OUT_DIR/core-zero-consumer-lab-0.2.0.manifest.json"
cp "$STAGE/package-manifest.json" "$MANIFEST_OUT"
(cd "$OUT_DIR" && sha256sum "$TARBALL_NAME" "$(basename "$MANIFEST_OUT")" > SHA256SUMS)
cat "$OUT_DIR/SHA256SUMS"
