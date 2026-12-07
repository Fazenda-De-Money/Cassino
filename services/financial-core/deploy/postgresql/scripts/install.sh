#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

resolve_path() {
  local pkg_rel="$1" repo_rel="$2"
  if [[ -e "${PKG_ROOT}/${pkg_rel}" ]]; then
    printf '%s\n' "${PKG_ROOT}/${pkg_rel}"
  else
    printf '%s\n' "$(cd "${PKG_ROOT}/../.." && pwd)/${repo_rel}"
  fi
}

PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"
PGDATABASE="${PGDATABASE:-corezero}"
ADMIN_USER="${ADMIN_USER:-postgres}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-${PGPASSWORD:-}}"
PGSSLMODE="${PGSSLMODE:-verify-full}"
PGSSLROOTCERT="${PGSSLROOTCERT:-}"
SKIP_FIXTURES=0
SKIP_VALIDATE=0
REQUIRE_TLS=1
CREDENTIALS_OUT=""
REPORT_OUT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) PGHOST="$2"; shift 2 ;;
    --port) PGPORT="$2"; shift 2 ;;
    --database|--db) PGDATABASE="$2"; shift 2 ;;
    --admin-user) ADMIN_USER="$2"; shift 2 ;;
    --admin-password-env) ADMIN_PASSWORD="${!2:-}"; shift 2 ;;
    --sslmode) PGSSLMODE="$2"; shift 2 ;;
    --sslrootcert) PGSSLROOTCERT="$2"; shift 2 ;;
    --skip-fixtures) SKIP_FIXTURES=1; shift ;;
    --skip-validate) SKIP_VALIDATE=1; shift ;;
    --require-tls) REQUIRE_TLS="$2"; shift 2 ;;
    --credentials-out) CREDENTIALS_OUT="$2"; shift 2 ;;
    --report-out) REPORT_OUT="$2"; shift 2 ;;
    *) echo "ERRO install: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

run_psql_creds() {
  local user="$1" pass="$2"
  shift 2
  local -a env_args=("PGPASSWORD=${pass}" "PGSSLMODE=${PGSSLMODE}")
  [[ -n "${PGSSLROOTCERT}" ]] && env_args+=("PGSSLROOTCERT=${PGSSLROOTCERT}")
  if command -v psql >/dev/null 2>&1 && psql --version >/dev/null 2>&1; then
    env "${env_args[@]}" psql -h "${PGHOST}" -p "${PGPORT}" -U "${user}" -d "${PGDATABASE}" -v ON_ERROR_STOP=1 "$@"
  elif command -v mise >/dev/null 2>&1; then
    env "${env_args[@]}" mise exec -- psql -h "${PGHOST}" -p "${PGPORT}" -U "${user}" -d "${PGDATABASE}" -v ON_ERROR_STOP=1 "$@"
  else
    echo "ERRO install: psql nao encontrado." >&2
    return 1
  fi
}

# Etapa 1: Requisitos e integridade de pacote
for cmd in sha256sum openssl python3; do
  command -v "${cmd}" >/dev/null 2>&1 || { echo "ERRO install: comando '${cmd}' ausente." >&2; exit 1; }
done
if [[ -f "${PKG_ROOT}/checksums.sha256" ]]; then
  (cd "${PKG_ROOT}" && sha256sum -c checksums.sha256 >/dev/null)
fi

MIGRATIONS_DIR="$(resolve_path "migrations" "migrations")"
FIXTURES_SQL="$(resolve_path "fixtures/synthetic-fixtures.sql" "scripts/db/seed-synthetic.sql")"

# Etapa 2: Validar ambiente de destino (PG 17 UTF8)
meta="$(run_psql_creds "${ADMIN_USER}" "${ADMIN_PASSWORD}" -At -F '|' -c \
  "SELECT current_setting('server_version_num'), current_setting('server_version'), current_setting('server_encoding'), datcollate, current_setting('TimeZone') FROM pg_database WHERE datname = current_database();")"
IFS='|' read -r ver_num ver_str enc collate tz <<< "${meta}"
if (( ver_num < 170000 || ver_num >= 180000 )); then
  echo "ERRO install: esperado PostgreSQL 17, obtido '${ver_str}' (${ver_num})." >&2
  exit 1
fi
[[ "${enc}" == "UTF8" ]] || { echo "ERRO install: encoding '${enc}' invalido (esperado UTF8)." >&2; exit 1; }

# Etapa 3: Credenciais sem impressao + hardening + bootstrap de roles
for k in CZ_PG_MIGRATOR_PASS CZ_PG_RUNTIME_PASS CZ_PG_AUDITOR_PASS CZ_PG_RECONCILER_PASS CZ_PG_READONLY_PASS CZ_PG_BACKUP_PASS CZ_PG_MONITOR_PASS; do
  if [[ -z "${!k:-}" ]]; then
    export "${k}=$(openssl rand -hex 24)"
  fi
done
if [[ -n "${CREDENTIALS_OUT}" ]]; then
  (
    umask 077
    mkdir -p "$(dirname "${CREDENTIALS_OUT}")"
    cat > "${CREDENTIALS_OUT}" <<EOF
CZ_PG_MIGRATOR_PASS=${CZ_PG_MIGRATOR_PASS}
CZ_PG_RUNTIME_PASS=${CZ_PG_RUNTIME_PASS}
CZ_PG_AUDITOR_PASS=${CZ_PG_AUDITOR_PASS}
CZ_PG_RECONCILER_PASS=${CZ_PG_RECONCILER_PASS}
CZ_PG_READONLY_PASS=${CZ_PG_READONLY_PASS}
CZ_PG_BACKUP_PASS=${CZ_PG_BACKUP_PASS}
CZ_PG_MONITOR_PASS=${CZ_PG_MONITOR_PASS}
EOF
  )
  chmod 600 "${CREDENTIALS_OUT}"
fi

run_psql_creds "${ADMIN_USER}" "${ADMIN_PASSWORD}" -q -f "${PKG_ROOT}/bootstrap/00-database-hardening.sql" >/dev/null
run_psql_creds "${ADMIN_USER}" "${ADMIN_PASSWORD}" -q \
  -v cz_migrator_pass="${CZ_PG_MIGRATOR_PASS}" \
  -v cz_runtime_pass="${CZ_PG_RUNTIME_PASS}" \
  -v cz_auditor_pass="${CZ_PG_AUDITOR_PASS}" \
  -v cz_reconciler_pass="${CZ_PG_RECONCILER_PASS}" \
  -v cz_readonly_pass="${CZ_PG_READONLY_PASS}" \
  -v cz_backup_pass="${CZ_PG_BACKUP_PASS}" \
  -v cz_monitor_pass="${CZ_PG_MONITOR_PASS}" \
  -f "${PKG_ROOT}/bootstrap/01-roles-bootstrap.sql" >/dev/null

# Etapa 4: Migrations 000001..000009 via cz_fc_migrator
mig_out="$("${SCRIPT_DIR}/apply-migrations.sh" \
  --host "${PGHOST}" --port "${PGPORT}" --database "${PGDATABASE}" \
  --user "cz_fc_migrator" --sslmode "${PGSSLMODE}" \
  ${PGSSLROOTCERT:+--sslrootcert "${PGSSLROOTCERT}"} \
  --migrations-dir "${MIGRATIONS_DIR}")"

# Etapa 5: Confirmar 12/12 FORCE RLS e 48/48 policies
counts="$(run_psql_creds "${ADMIN_USER}" "${ADMIN_PASSWORD}" -At -F '|' -c "
  SELECT
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ((n.nspname='public' AND c.relname<>'schema_migrations') OR n.nspname='presentation')
        AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity),
    (SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','presentation'));
")"
IFS='|' read -r force_rls policies <<< "${counts}"
[[ "${force_rls}" == "12" && "${policies}" == "48" ]] || {
  echo "ERRO install: esperado force_rls=12 policies=48, obtido ${force_rls}/${policies}." >&2
  exit 1
}

# Etapa 6: Fixtures sinteticas via cz_fc_runtime
fixtures_status="SKIPPED"
if (( SKIP_FIXTURES == 0 )); then
  run_psql_creds "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" -q -f "${FIXTURES_SQL}" >/dev/null
  fixtures_status="APPLIED"
fi

# Etapa 7: Validar auditoria e matriz RLS portatil
validate_status="SKIPPED"
if (( SKIP_VALIDATE == 0 )); then
  "${SCRIPT_DIR}/validate.sh" \
    --host "${PGHOST}" --port "${PGPORT}" --database "${PGDATABASE}" \
    --admin-user "${ADMIN_USER}" --admin-password "${ADMIN_PASSWORD}" \
    --sslmode "${PGSSLMODE}" ${PGSSLROOTCERT:+--sslrootcert "${PGSSLROOTCERT}"} \
    --require-tls "${REQUIRE_TLS}" --fixtures-present "$((1 - SKIP_FIXTURES))" >/dev/null
  validate_status="PASS"
fi

# Etapa 8: Relatorio sanitizado (sem credenciais nem caminhos pessoais)
if [[ -n "${REPORT_OUT}" ]]; then
  mkdir -p "$(dirname "${REPORT_OUT}")"
  python3 - "${REPORT_OUT}" "${ver_str}" "${enc}" "${collate}" "${tz}" "${PGDATABASE}" "${force_rls}" "${policies}" "${mig_out}" "${fixtures_status}" "${validate_status}" <<'PY'
import json, sys, datetime
out, ver, enc, col, tz, db, frls, pol, mig, fix, val = sys.argv[1:]
payload = {
    "status": "PASS",
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "database": db,
    "pg_version": ver,
    "encoding": enc,
    "lc_collate": col,
    "timezone": tz,
    "force_rls": int(frls),
    "policies": int(pol),
    "migrations_summary": mig,
    "fixtures": fix,
    "validate": val,
}
with open(out, "w", encoding="utf-8") as fh:
    json.dump(payload, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
PY
fi

echo "INSTALL OK: db=${PGDATABASE} pg=${ver_str} force_rls=${force_rls}/12 policies=${policies}/48 ${mig_out} fixtures=${fixtures_status} validate=${validate_status}"
