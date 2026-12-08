#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${PKG_ROOT}/../.." && pwd)"

PGHOST=""
PGPORT="${PGPORT:-5438}"
PGDATABASE="${PGDATABASE:-corezero_15a1}"
PGUSER="${PGUSER:-postgres}"
PGPASSWORD_ARG="${PGPASSWORD:-}"
PGSSLMODE="${PGSSLMODE:-prefer}"
PGSSLROOTCERT="${PGSSLROOTCERT:-}"
OUT_DIR="${REPO_ROOT}/.runtime-nextgen/exports/15a3"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) PGHOST="$2"; shift 2 ;;
    --port) PGPORT="$2"; shift 2 ;;
    --database|--db) PGDATABASE="$2"; shift 2 ;;
    --user) PGUSER="$2"; shift 2 ;;
    --password) PGPASSWORD_ARG="$2"; shift 2 ;;
    --sslmode) PGSSLMODE="$2"; shift 2 ;;
    --sslrootcert) PGSSLROOTCERT="$2"; shift 2 ;;
    --out-dir) OUT_DIR="$2"; shift 2 ;;
    *) echo "ERRO export-sql: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

if [[ -z "${PGHOST}" ]]; then
  if [[ -d "${REPO_ROOT}/.runtime-nextgen/pgdata-15a1/sock" && "${PGPORT}" == "5438" ]]; then
    PGHOST="${REPO_ROOT}/.runtime-nextgen/pgdata-15a1/sock"
  else
    PGHOST="127.0.0.1"
  fi
fi

run_pg_bin() {
  local tool="$1"
  shift
  local -a env_args=("PGSSLMODE=${PGSSLMODE}")
  [[ -n "${PGPASSWORD_ARG}" ]] && env_args+=("PGPASSWORD=${PGPASSWORD_ARG}")
  [[ -n "${PGSSLROOTCERT}" ]] && env_args+=("PGSSLROOTCERT=${PGSSLROOTCERT}")
  if command -v "${tool}" >/dev/null 2>&1 && "${tool}" --version >/dev/null 2>&1; then
    env "${env_args[@]}" "${tool}" "$@"
  elif command -v mise >/dev/null 2>&1; then
    env "${env_args[@]}" mise exec -- "${tool}" "$@"
  else
    echo "ERRO export-sql: '${tool}' nao encontrado." >&2
    return 1
  fi
}

mkdir -p "${OUT_DIR}"
chmod 700 "${OUT_DIR}"

ROLES_OUT="${OUT_DIR}/roles-bootstrap.sql"
SCHEMA_OUT="${OUT_DIR}/schema.sql"
MIG_STATE_OUT="${OUT_DIR}/schema-migrations-state.sql"
FIXTURES_OUT="${OUT_DIR}/synthetic-fixtures.sql"
DUMP_OUT="${OUT_DIR}/corezero_15a3_logical.dump"

cp -f "${PKG_ROOT}/bootstrap/roles-bootstrap.sql" "${ROLES_OUT}"
if [[ -f "${PKG_ROOT}/fixtures/synthetic-fixtures.sql" ]]; then
  cp -f "${PKG_ROOT}/fixtures/synthetic-fixtures.sql" "${FIXTURES_OUT}"
else
  cp -f "${REPO_ROOT}/scripts/db/seed-synthetic.sql" "${FIXTURES_OUT}"
fi

run_pg_bin pg_dump -h "${PGHOST}" -p "${PGPORT}" -U "${PGUSER}" -d "${PGDATABASE}" \
  --schema-only --no-password -f "${SCHEMA_OUT}"

run_pg_bin pg_dump -h "${PGHOST}" -p "${PGPORT}" -U "${PGUSER}" -d "${PGDATABASE}" \
  -Fc --no-password -f "${DUMP_OUT}"

{
  echo "-- CORE_ZERO 15A.3: Estado das migrations aplicadas (para paridade apos schema.sql textual)."
  run_pg_bin psql -h "${PGHOST}" -p "${PGPORT}" -U "${PGUSER}" -d "${PGDATABASE}" -At -c "
    SELECT format(
      'INSERT INTO public.schema_migrations (version, checksum_sha256, execution_ms, applied_by) VALUES (%L, %L, %s, %L) ON CONFLICT (version) DO NOTHING;',
      version, checksum_sha256, execution_ms, applied_by
    )
    FROM public.schema_migrations
    ORDER BY version;
  "
} > "${MIG_STATE_OUT}"

# Validar ausencia de DROP/CLEAN e de qualquer credencial/verifier/caminho local
for tf in "${ROLES_OUT}" "${SCHEMA_OUT}" "${MIG_STATE_OUT}" "${FIXTURES_OUT}"; do
  if grep -qE 'SCRAM-SHA-256\$|PRIVATE KEY|/home/|curto-circuito|--clean|DROP TABLE|DROP SCHEMA' "${tf}"; then
    echo "ERRO export-sql: padrao proibido detectado em $(basename "${tf}")." >&2
    exit 1
  fi
done

(
  cd "${OUT_DIR}"
  sha256sum roles-bootstrap.sql schema.sql schema-migrations-state.sql synthetic-fixtures.sql corezero_15a3_logical.dump > export-checksums.sha256
  sha256sum -c export-checksums.sha256 >/dev/null
)

python3 - "${OUT_DIR}" "${PGDATABASE}" <<'PY'
import datetime, hashlib, json, os, sys
out_dir, db = sys.argv[1:]
files = ["roles-bootstrap.sql", "schema.sql", "schema-migrations-state.sql", "synthetic-fixtures.sql", "corezero_15a3_logical.dump"]
meta = {}
for name in files:
    p = os.path.join(out_dir, name)
    data = open(p, "rb").read()
    meta[name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
report = {
    "status": "PASS",
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "source_database": db,
    "artifacts": meta,
}
with open(os.path.join(out_dir, "export-report.json"), "w", encoding="utf-8") as fh:
    json.dump(report, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
PY

echo "EXPORT OK: out=${OUT_DIR} files=5 checksums=verified"
