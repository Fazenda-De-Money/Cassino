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
REQUIRE_TLS=1
FIXTURES_PRESENT=1
REPORT_OUT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) PGHOST="$2"; shift 2 ;;
    --port) PGPORT="$2"; shift 2 ;;
    --database|--db) PGDATABASE="$2"; shift 2 ;;
    --admin-user) ADMIN_USER="$2"; shift 2 ;;
    --admin-password) ADMIN_PASSWORD="$2"; shift 2 ;;
    --sslmode) PGSSLMODE="$2"; shift 2 ;;
    --sslrootcert) PGSSLROOTCERT="$2"; shift 2 ;;
    --require-tls) REQUIRE_TLS="$2"; shift 2 ;;
    --fixtures-present) FIXTURES_PRESENT="$2"; shift 2 ;;
    --report-out) REPORT_OUT="$2"; shift 2 ;;
    *) echo "ERRO validate: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

run_psql() {
  local user="$1" pass="$2"
  shift 2
  local -a env_args=("PGPASSWORD=${pass}" "PGSSLMODE=${PGSSLMODE}")
  [[ -n "${PGSSLROOTCERT}" ]] && env_args+=("PGSSLROOTCERT=${PGSSLROOTCERT}")
  if command -v psql >/dev/null 2>&1 && psql --version >/dev/null 2>&1; then
    env "${env_args[@]}" psql -h "${PGHOST}" -p "${PGPORT}" -U "${user}" -d "${PGDATABASE}" -v ON_ERROR_STOP=1 "$@"
  elif command -v mise >/dev/null 2>&1; then
    env "${env_args[@]}" mise exec -- psql -h "${PGHOST}" -p "${PGPORT}" -U "${user}" -d "${PGDATABASE}" -v ON_ERROR_STOP=1 "$@"
  else
    echo "ERRO validate: psql nao encontrado." >&2
    return 1
  fi
}

AUDIT_SQL="$(resolve_path "security/security-audit.sql" "scripts/db/security-audit.sql")"
MATRIX_SQL="$(resolve_path "tests/rls-portable-matrix.sql" "deploy/postgresql/tests/rls-portable-matrix.sql")"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

run_psql "${ADMIN_USER}" "${ADMIN_PASSWORD}" -At -f "${AUDIT_SQL}" > "${TMP_DIR}/v01_10.txt"

# V11 portatil via SQL (sem depender de PGDATA no filesystem)
v11_meta="$(run_psql "${ADMIN_USER}" "${ADMIN_PASSWORD}" -At -F '|' -c "
  SELECT
    current_setting('ssl'),
    current_setting('password_encryption'),
    (SELECT count(*) FROM pg_catalog.pg_hba_file_rules WHERE auth_method = 'trust'),
    (SELECT count(*) FROM pg_catalog.pg_hba_file_rules WHERE type = 'hostnossl'),
    (SELECT count(*) FROM pg_catalog.pg_hba_file_rules WHERE type IN ('host', 'hostssl'));
")"
IFS='|' read -r rt_ssl rt_enc hba_trust hba_nossl hba_tcp <<< "${v11_meta}"

v11_err=""
[[ "${rt_enc}" == "scram-sha-256" ]] || v11_err+="password_encryption=${rt_enc};"
(( hba_trust == 0 )) || v11_err+="hba_trust=${hba_trust};"
(( hba_nossl == 0 )) || v11_err+="hba_nossl=${hba_nossl};"
(( hba_tcp > 0 )) || v11_err+="hba_tcp=0;"
if (( REQUIRE_TLS == 1 )); then
  [[ "${rt_ssl}" == "on" ]] || v11_err+="ssl=${rt_ssl};"
  mon_probe="$(run_psql "cz_fc_monitor" "${CZ_PG_MONITOR_PASS:-}" -At -c \
    "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();" || true)"
  [[ "${mon_probe}" == "cz_fc_monitor|true" ]] || v11_err+="monitor_tls_probe=${mon_probe};"
fi
if [[ -z "${v11_err}" ]]; then
  printf 'V11|PASS|Zero trust/hostnossl (%s TCP), scram-sha-256, ssl=%s.\n' "${hba_tcp}" "${rt_ssl}" > "${TMP_DIR}/v11.txt"
else
  printf 'V11|FAIL|%s\n' "${v11_err}" > "${TMP_DIR}/v11.txt"
fi

# Checks negativos com roles reais da aplicacao
neg_tsv="${TMP_DIR}/neg.tsv"
: > "${neg_tsv}"
expect_denied() {
  local id="$1" role="$2" pass="$3" sql="$4"
  set +e
  run_psql "${role}" "${pass}" -At -c "${sql}" >/dev/null 2>&1
  local rc=$?
  set -e
  if (( rc != 0 )); then
    printf '%s\tPASS\tnegado\n' "${id}" >> "${neg_tsv}"
  else
    printf '%s\tFAIL\tpermitido\n' "${id}" >> "${neg_tsv}"
  fi
}

expect_denied "N01_runtime_set_role_owner" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS:-}" "SET ROLE cz_fc_owner;"
expect_denied "N02_runtime_schema_migrations" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS:-}" "SELECT count(*) FROM public.schema_migrations;"
expect_denied "N03_runtime_delete_ledger" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS:-}" "DELETE FROM public.ledger_entries;"
expect_denied "N04_monitor_wallets" "cz_fc_monitor" "${CZ_PG_MONITOR_PASS:-}" "SELECT count(*) FROM public.wallets;"
expect_denied "N05_monitor_set_tx" "cz_fc_monitor" "${CZ_PG_MONITOR_PASS:-}" "SELECT fc_sec.set_tx_context('service', 'evil');"
expect_denied "N06_readonly_update_wallets" "cz_fc_readonly" "${CZ_PG_READONLY_PASS:-}" "UPDATE public.wallets SET available_balance = 9999;"
expect_denied "N07_auditor_update_wallets" "cz_fc_auditor" "${CZ_PG_AUDITOR_PASS:-}" "UPDATE public.wallets SET available_balance = 9999;"
expect_denied "N08_backup_delete_wallets" "cz_fc_backup" "${CZ_PG_BACKUP_PASS:-}" "DELETE FROM public.wallets;"

if (( FIXTURES_PRESENT == 1 )); then
  run_psql "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS:-}" -At -f "${MATRIX_SQL}" > "${TMP_DIR}/matrix.txt"
else
  : > "${TMP_DIR}/matrix.txt"
fi

counts_str="$(run_psql "${ADMIN_USER}" "${ADMIN_PASSWORD}" -At -F '|' -c "
  SELECT
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ((n.nspname='public' AND c.relname<>'schema_migrations') OR n.nspname='presentation')
        AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity),
    (SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','presentation')),
    (SELECT count(*) FROM pg_roles WHERE rolname LIKE 'cz_fc_%'),
    (SELECT count(*) FROM pg_roles WHERE rolname LIKE 'cz_fc_%' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreatedb AND NOT rolcreaterole);
")"

python3 - "${TMP_DIR}/v01_10.txt" "${TMP_DIR}/v11.txt" "${neg_tsv}" "${TMP_DIR}/matrix.txt" \
  "${counts_str}" "${PGDATABASE}" "${REPORT_OUT}" <<'PY'
import datetime, json, sys

v1_10_p, v11_p, neg_p, mat_p, counts_str, db, report_out = sys.argv[1:]
frls, pol, roles_tot, roles_safe = [int(x) for x in counts_str.split("|")]

audits = {}
for p in (v1_10_p, v11_p):
    with open(p, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            vid, st, det = line.split("|", 2)
            if vid not in audits or st == "FAIL":
                audits[vid] = {"id": vid, "status": st, "detail": det}

audit_pass = sum(1 for a in audits.values() if a["status"] == "PASS")
audit_fail = sum(1 for a in audits.values() if a["status"] != "PASS")

neg_checks = []
with open(neg_p, encoding="utf-8") as fh:
    for line in fh:
        if line.strip():
            cid, st, det = line.strip().split("\t", 2)
            neg_checks.append({"id": cid, "status": st, "detail": det})

mat_checks = []
with open(mat_p, encoding="utf-8") as fh:
    for line in fh:
        if "|" in line:
            cid, st, det = line.strip().split("|", 2)
            mat_checks.append({"id": cid, "status": st, "detail": det})

neg_ok = all(c["status"] == "PASS" for c in neg_checks)
mat_ok = all(c["status"] == "PASS" for c in mat_checks)
counts_ok = (frls == 12 and pol == 48 and roles_tot == 8 and roles_safe == 8)
overall = (len(audits) == 11 and audit_fail == 0 and neg_ok and mat_ok and counts_ok)

payload = {
    "status": "PASS" if overall else "FAIL",
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "database": db,
    "force_rls": frls,
    "policies": pol,
    "roles_total": roles_tot,
    "roles_isolated": roles_safe,
    "audit_total": len(audits),
    "audit_passed": audit_pass,
    "audit_failed": audit_fail,
    "audits": [audits[k] for k in sorted(audits)],
    "negative_role_checks": neg_checks,
    "portable_rls_matrix": mat_checks,
}
if report_out:
    with open(report_out, "w", encoding="utf-8") as out:
        json.dump(payload, out, indent=2, ensure_ascii=False)
        out.write("\n")

print(f"VALIDATE {'PASS' if overall else 'FAIL'}: audits={audit_pass}/11 force_rls={frls}/12 policies={pol}/48 roles={roles_safe}/8 neg={len(neg_checks)} matrix={len(mat_checks)}")
sys.exit(0 if overall else 1)
PY
