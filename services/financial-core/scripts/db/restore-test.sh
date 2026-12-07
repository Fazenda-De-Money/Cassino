#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

TEST_DB="corezero_15a1_restore_test"
CLEANUP_REGISTERED=0

cleanup() {
  local rc=$?
  set +e
  if (( CLEANUP_REGISTERED == 1 )) && is_pg_running; then
    psql_local_admin postgres -q -c "DROP DATABASE IF EXISTS \"${TEST_DB}\" WITH (FORCE);" >/dev/null 2>&1 \
      || psql_local_admin postgres -q -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";" >/dev/null 2>&1 \
      || true
  fi
  exit "${rc}"
}
trap cleanup EXIT

count_table_rows() {
  local db="$1"
  local fq_table="$2"
  psql_local_admin "${db}" -At -c "SELECT count(*) FROM ${fq_table};"
}

main() {
  ensure_dirs
  load_instance
  ensure_secrets

  if ! is_pg_running; then
    echo "ERRO restore-test: instância 15A.1 não está ativa; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  if [[ ! -f "${BACKUPS}/latest.sha256" || ! -f "${BACKUPS}/latest.dump" ]]; then
    echo "ERRO restore-test: latest.sha256 ou latest.dump ausente em ${BACKUPS}; execute scripts/db/backup.sh primeiro." >&2
    exit 1
  fi

  (
    cd "${BACKUPS}"
    sha256sum -c latest.sha256 >/dev/null
  )

  local dump_real
  dump_real="$(readlink -f "${BACKUPS}/latest.dump")"
  if [[ ! -f "${dump_real}" ]]; then
    echo "ERRO restore-test: arquivo alvo de latest.dump não encontrado." >&2
    exit 1
  fi

  CLEANUP_REGISTERED=1
  psql_local_admin postgres -q -c "DROP DATABASE IF EXISTS \"${TEST_DB}\" WITH (FORCE);" >/dev/null 2>&1 \
    || psql_local_admin postgres -q -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";" >/dev/null 2>&1 \
    || true

  psql_local_admin postgres -q -c "CREATE DATABASE \"${TEST_DB}\" ENCODING 'UTF8';" >/dev/null
  psql_local_admin postgres -q -c "REVOKE ALL ON DATABASE \"${TEST_DB}\" FROM PUBLIC;" >/dev/null

  local start_ms end_ms rto_ms
  start_ms="$(python3 -c 'import time; print(int(time.time() * 1000))')"

  pg_exec pg_restore -h "${SOCK}" -p "${CZ_15A1_PGPORT}" -U "${CZ_15A1_SUPERUSER}" \
    -d "${TEST_DB}" --exit-on-error "${dump_real}" >/dev/null

  end_ms="$(python3 -c 'import time; print(int(time.time() * 1000))')"
  rto_ms=$(( end_ms - start_ms ))

  psql_local_admin postgres -q -c "GRANT CONNECT ON DATABASE \"${TEST_DB}\" TO cz_fc_runtime, cz_fc_auditor, cz_fc_reconciler, cz_fc_readonly, cz_fc_monitor, cz_fc_migrator;" >/dev/null

  local schemas_count pub_force_rls pres_force_rls total_force_rls
  local pub_policies pres_policies total_policies
  local fn_total fn_hardened

  schemas_count="$(psql_local_admin "${TEST_DB}" -At -c \
    "SELECT count(*) FROM pg_namespace WHERE nspname IN ('public', 'fc_sec', 'presentation');")"
  if [[ "${schemas_count}" != "3" ]]; then
    echo "ERRO restore-test: esperados 3 schemas (public, fc_sec, presentation), obtidos '${schemas_count}'." >&2
    exit 1
  fi

  pub_force_rls="$(psql_local_admin "${TEST_DB}" -At -c "
    SELECT count(*)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relname <> 'schema_migrations'
      AND c.relrowsecurity
      AND c.relforcerowsecurity;
  ")"
  pres_force_rls="$(psql_local_admin "${TEST_DB}" -At -c "
    SELECT count(*)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'presentation'
      AND c.relkind = 'r'
      AND c.relrowsecurity
      AND c.relforcerowsecurity;
  ")"
  total_force_rls=$(( pub_force_rls + pres_force_rls ))
  if [[ "${pub_force_rls}" != "10" || "${pres_force_rls}" != "2" || "${total_force_rls}" != "12" ]]; then
    echo "ERRO restore-test: FORCE RLS inválido (public=${pub_force_rls}/10, presentation=${pres_force_rls}/2)." >&2
    exit 1
  fi

  pub_policies="$(psql_local_admin "${TEST_DB}" -At -c "SELECT count(*) FROM pg_policies WHERE schemaname = 'public';")"
  pres_policies="$(psql_local_admin "${TEST_DB}" -At -c "SELECT count(*) FROM pg_policies WHERE schemaname = 'presentation';")"
  total_policies=$(( pub_policies + pres_policies ))
  if [[ "${pub_policies}" != "40" || "${pres_policies}" != "8" || "${total_policies}" != "48" ]]; then
    echo "ERRO restore-test: contagem de policies inválida (public=${pub_policies}/40, presentation=${pres_policies}/8)." >&2
    exit 1
  fi

  fn_total="$(psql_local_admin "${TEST_DB}" -At -c "
    SELECT count(*)
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'fc_sec')
      AND p.prokind = 'f'
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.objid = p.oid AND d.deptype = 'e'
      );
  ")"
  fn_hardened="$(psql_local_admin "${TEST_DB}" -At -c "
    SELECT count(*)
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'fc_sec')
      AND p.prokind = 'f'
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.objid = p.oid AND d.deptype = 'e'
      )
      AND EXISTS (
        SELECT 1
        FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
        WHERE cfg ~ '^search_path=(\"\"|)$'
      );
  ")"
  if [[ "${fn_total}" != "7" || "${fn_hardened}" != "7" ]]; then
    echo "ERRO restore-test: funções hardened inválidas (total=${fn_total}/7, search_path=''=${fn_hardened}/7)." >&2
    exit 1
  fi

  local tables=(
    "public.accounts"
    "public.wallets"
    "public.ledger_transactions"
    "public.ledger_entries"
    "public.audit_events"
    "presentation.demo_catalog_entries"
    "presentation.asset_references"
  )

  local counts_pairs=""
  local tbl src_cnt dst_cnt
  for tbl in "${tables[@]}"; do
    src_cnt="$(count_table_rows "${CZ_15A1_PGDB}" "${tbl}")"
    dst_cnt="$(count_table_rows "${TEST_DB}" "${tbl}")"
    if [[ "${src_cnt}" != "${dst_cnt}" ]]; then
      echo "ERRO restore-test: divergência de contagem em ${tbl} (origem=${src_cnt}, restaurado=${dst_cnt})." >&2
      exit 1
    fi
    counts_pairs="${counts_pairs}${tbl}=${src_cnt};"
  done

  local tls_check
  tls_check="$(psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${TEST_DB}" -At <<'SQL'
SELECT 'ssl=' || ssl::text || '|user=' || current_user FROM pg_stat_ssl WHERE pid = pg_backend_pid();
SELECT 'no_ctx_wallets=' || count(*) FROM public.wallets;
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('service', 'restore-test-15a1');
SELECT 'ctx_wallets=' || count(*) FROM public.wallets;
SELECT 'ctx_demo=' || count(*) FROM presentation.demo_catalog_entries;
COMMIT;
SQL
)"

  local expected_wallets expected_demo
  expected_wallets="$(count_table_rows "${TEST_DB}" "public.wallets")"
  expected_demo="$(count_table_rows "${TEST_DB}" "presentation.demo_catalog_entries")"

  echo "${tls_check}" | grep -q '^ssl=true|user=cz_fc_runtime$'
  echo "${tls_check}" | grep -q '^no_ctx_wallets=0$'
  echo "${tls_check}" | grep -q "^ctx_wallets=${expected_wallets}$"
  echo "${tls_check}" | grep -q "^ctx_demo=${expected_demo}$"

  psql_local_admin postgres -q -c "DROP DATABASE IF EXISTS \"${TEST_DB}\" WITH (FORCE);" >/dev/null 2>&1 \
    || psql_local_admin postgres -q -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";" >/dev/null
  CLEANUP_REGISTERED=0

  local ts_utc
  ts_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  python3 - "${REPORTS}/restore-test.json" "${ts_utc}" "${CZ_15A1_PGDB}" "${TEST_DB}" \
    "$(basename "${dump_real}")" "${rto_ms}" "${schemas_count}" \
    "${pub_force_rls}" "${pres_force_rls}" "${total_force_rls}" \
    "${pub_policies}" "${pres_policies}" "${total_policies}" \
    "${fn_total}" "${fn_hardened}" "${counts_pairs}" <<'PY'
import json
import sys
from pathlib import Path

(
    out_path,
    ts_utc,
    source_db,
    test_db,
    dump_file,
    rto_ms,
    schemas_count,
    pub_rls,
    pres_rls,
    total_rls,
    pub_pol,
    pres_pol,
    total_pol,
    fn_total,
    fn_hardened,
    counts_pairs,
) = sys.argv[1:]

row_counts = {}
for item in counts_pairs.strip(";").split(";"):
    if not item:
        continue
    k, v = item.split("=", 1)
    row_counts[k] = int(v)

payload = {
    "status": "PASS",
    "timestamp_utc": ts_utc,
    "source_database": source_db,
    "test_database": test_db,
    "dump_file": dump_file,
    "sha256_verified": True,
    "rto_ms": int(rto_ms),
    "schemas_verified": int(schemas_count),
    "force_rls": {
        "public": int(pub_rls),
        "presentation": int(pres_rls),
        "total": int(total_rls),
    },
    "policies": {
        "public": int(pub_pol),
        "presentation": int(pres_pol),
        "total": int(total_pol),
    },
    "functions": {
        "total": int(fn_total),
        "search_path_empty": int(fn_hardened),
    },
    "row_counts": row_counts,
    "tls_runtime_read_verified": True,
    "temp_database_cleaned": True,
}

p = Path(out_path)
p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
p.chmod(0o600)
PY

  echo "RESTORE-TEST PASS: rto=${rto_ms}ms, schemas=${schemas_count}/3, force_rls=${total_force_rls}/12, policies=${total_policies}/48, funcs=${fn_hardened}/7, sha256=OK, tls_runtime=OK"
}

main "$@"
