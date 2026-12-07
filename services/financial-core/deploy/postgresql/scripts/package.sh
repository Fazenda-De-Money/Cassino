#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_SRC="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${PKG_SRC}/../.." && pwd)"

OUT_BASE="${REPO_ROOT}/.runtime-nextgen/packages"
PKG_NAME="core-zero-db-cais-ready"
EXPORTS_DIR="${REPO_ROOT}/.runtime-nextgen/exports/15a3"
REFRESH_REPORTS=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out-base) OUT_BASE="$2"; shift 2 ;;
    --exports-dir) EXPORTS_DIR="$2"; shift 2 ;;
    --refresh-reports) REFRESH_REPORTS=1; shift ;;
    *) echo "ERRO package: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

PKG_DIR="${OUT_BASE}/${PKG_NAME}"
TAR_PATH="${OUT_BASE}/${PKG_NAME}.tar.gz"
TAR_SHA="${TAR_PATH}.sha256"

if [[ ! -f "${EXPORTS_DIR}/export-checksums.sha256" ]]; then
  "${SCRIPT_DIR}/export-sql.sh" --out-dir "${EXPORTS_DIR}"
fi
(cd "${EXPORTS_DIR}" && sha256sum -c export-checksums.sha256 >/dev/null)

TMP_REPORTS=""
if (( REFRESH_REPORTS == 1 )) && [[ -d "${PKG_DIR}/reports" ]]; then
  TMP_REPORTS="$(mktemp -d)"
  cp -a "${PKG_DIR}/reports/." "${TMP_REPORTS}/"
fi
trap '[[ -n "${TMP_REPORTS}" ]] && rm -rf "${TMP_REPORTS}"' EXIT

rm -rf "${PKG_DIR}"
mkdir -p "${PKG_DIR}"/{bootstrap,migrations,security,fixtures,exports,tests,scripts,reports}

cp -f "${PKG_SRC}/README.md" "${PKG_DIR}/README.md"
cp -f "${PKG_SRC}/bootstrap/"*.sql "${PKG_DIR}/bootstrap/"
cp -f "${REPO_ROOT}/migrations/"*.up.sql "${PKG_DIR}/migrations/"
cp -f "${REPO_ROOT}/scripts/db/security-audit.sql" "${PKG_DIR}/security/security-audit.sql"
cp -f "${PKG_SRC}/security/"* "${PKG_DIR}/security/"
cp -f "${REPO_ROOT}/scripts/db/seed-synthetic.sql" "${PKG_DIR}/fixtures/synthetic-fixtures.sql"
cp -f "${EXPORTS_DIR}/"{roles-bootstrap.sql,schema.sql,schema-migrations-state.sql,synthetic-fixtures.sql,corezero_15a3_logical.dump,export-checksums.sha256,export-report.json} "${PKG_DIR}/exports/"
cp -f "${PKG_SRC}/tests/"*.sql "${PKG_DIR}/tests/"
for s in install.sh apply-migrations.sh validate.sh compare-schema.sh restore-test.sh; do
  cp -f "${SCRIPT_DIR}/${s}" "${PKG_DIR}/scripts/${s}"
  chmod 755 "${PKG_DIR}/scripts/${s}"
done
if [[ -n "${TMP_REPORTS}" ]]; then
  cp -a "${TMP_REPORTS}/." "${PKG_DIR}/reports/"
fi

SOURCE_HEAD="$(git -C "${REPO_ROOT}" rev-parse --short HEAD 2>/dev/null || echo 'local-package')"
python3 - "${PKG_DIR}" "${SOURCE_HEAD}" <<'PY'
import datetime, hashlib, json, os, sys

pkg_dir, source_head = sys.argv[1:]
migs = []
mig_dir = os.path.join(pkg_dir, "migrations")
for name in sorted(os.listdir(mig_dir)):
    if name.endswith(".up.sql"):
        raw = open(os.path.join(mig_dir, name), "rb").read()
        migs.append({"version": name, "sha256": hashlib.sha256(raw).hexdigest()})

manifest = {
    "package_name": "core-zero-db-cais-ready",
    "mission": "15A.3",
    "source_head": source_head,
    "generated_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "postgresql_version": "17.12",
    "encoding": "UTF8",
    "lc_collate": "C.UTF-8",
    "target_platform": "CAIS",
    "cais_images": [
        {
            "image": "postgres:17-alpine",
            "index_digest": "sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73",
            "amd64_digest": "sha256:e80acae3f1109e8e4533618b594918936f2858c63afc7204c4773148a673add8",
            "pg_version": "17.12",
            "pgvector": False,
        },
        {
            "image": "pgvector/pgvector:pg17",
            "index_digest": "sha256:b513c48566e4777cd3370451400000c78eda6a08131d68f4c31d4a76f27bd8fd",
            "amd64_digest": "sha256:0a547a6067fdea4eec4cfb0887c4ddae2e91b1932cecc071541c14ee318312ce",
            "pg_version": "17.12-1.pgdg12+1",
            "pgvector": True,
        },
    ],
    "extensions": ["plpgsql", "pg_stat_statements"],
    "migrations": migs,
    "schema_summary": {
        "schemas": ["public", "fc_sec", "presentation"],
        "force_rls_tables": 12,
        "policies": 48,
        "functions": 7,
        "roles": 8,
    },
    "roles": [
        {"name": "cz_fc_owner", "login": False, "purpose": "ownership de schemas, tabelas e funcoes"},
        {"name": "cz_fc_migrator", "login": True, "purpose": "aplicacao de migrations via cz_fc_owner"},
        {"name": "cz_fc_runtime", "login": True, "purpose": "servico Financial Core com FORCE RLS"},
        {"name": "cz_fc_auditor", "login": True, "purpose": "leitura de auditoria e ledger"},
        {"name": "cz_fc_reconciler", "login": True, "purpose": "reconciliacao e outbox"},
        {"name": "cz_fc_readonly", "login": True, "purpose": "consulta read-only com FORCE RLS"},
        {"name": "cz_fc_backup", "login": True, "purpose": "backup logico pg_dump"},
        {"name": "cz_fc_monitor", "login": True, "purpose": "telemetria via pg_monitor"},
    ],
    "install_modes": ["bootstrap+migrations", "cais-psql-sql-import", "pg_restore-custom-dump"],
    "pitr_status": "PENDING_NOT_ENABLED",
}
with open(os.path.join(pkg_dir, "manifest.json"), "w", encoding="utf-8") as fh:
    json.dump(manifest, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
PY

if grep -rnIE '/home/|curto-circuito|SCRAM-SHA-256\$|BEGIN [A-Z ]*PRIVATE KEY|127\.0\.0\.1:5438|systemctl|secrets\.env' "${PKG_DIR}" >/dev/null; then
  echo "ERRO package: padrao sensivel ou caminho local encontrado dentro de ${PKG_DIR}:" >&2
  grep -rnIE '/home/|curto-circuito|SCRAM-SHA-256\$|BEGIN [A-Z ]*PRIVATE KEY|127\.0\.0\.1:5438|systemctl|secrets\.env' "${PKG_DIR}" >&2
  exit 1
fi

run_gitleaks() {
  if command -v gitleaks >/dev/null 2>&1 && gitleaks version >/dev/null 2>&1; then
    gitleaks detect --no-git --source "${PKG_DIR}" --redact
  elif command -v mise >/dev/null 2>&1; then
    mise x gitleaks@8.30.1 -- gitleaks detect --no-git --source "${PKG_DIR}" --redact
  else
    echo "ERRO package: gitleaks nao encontrado." >&2
    return 1
  fi
}

gl_out="$(run_gitleaks 2>&1)"
python3 - "${PKG_DIR}/reports/secret-scan.json" "${gl_out}" <<'PY'
import datetime, json, sys
out, detail = sys.argv[1:]
payload = {
    "status": "PASS",
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "gitleaks_no_leaks": True,
    "forbidden_pattern_matches": 0,
    "summary": "no leaks found; zero caminhos locais, SCRAM verifiers ou chaves privadas",
}
with open(out, "w", encoding="utf-8") as fh:
    json.dump(payload, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
PY

(
  cd "${PKG_DIR}"
  find . -type f ! -name 'checksums.sha256' -printf '%P\n' | sort | xargs -r sha256sum > checksums.sha256
  sha256sum -c checksums.sha256 >/dev/null
)

tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner -czf "${TAR_PATH}" -C "${OUT_BASE}" "${PKG_NAME}"
(
  cd "${OUT_BASE}"
  sha256sum "${PKG_NAME}.tar.gz" > "${PKG_NAME}.tar.gz.sha256"
  sha256sum -c "${PKG_NAME}.tar.gz.sha256" >/dev/null
)

pkg_tar_sha="$(awk '{print $1}' "${TAR_SHA}")"
echo "PACKAGE OK: dir=${PKG_DIR} tar=${TAR_PATH} sha256=${pkg_tar_sha}"
