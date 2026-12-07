#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

TMP_GO_LOG=""
TMP_SQL_TSV=""

cleanup() {
  rm -f "${TMP_GO_LOG}" "${TMP_SQL_TSV}"
}
trap cleanup EXIT

record_sql_check() {
  local id="$1"
  local role="$2"
  local expected="$3"
  local actual="$4"
  local status="$5"
  printf '%s\t%s\t%s\t%s\t%s\n' "${id}" "${role}" "${expected}" "${actual}" "${status}" >> "${TMP_SQL_TSV}"
}

run_tls_expect_denied() {
  local id="$1"
  local role="$2"
  local pass="$3"
  local expected="$4"
  local sql="$5"
  local out rc=0

  set +e
  out="$(psql_tls_role "${role}" "${pass}" "${CZ_15A1_PGDB}" -At <<<"${sql}" 2>&1)"
  rc=$?
  set -e

  out="${out//$'\n'/ }"
  out="${out//$'\t'/ }"
  if (( rc != 0 )); then
    record_sql_check "${id}" "${role}" "${expected}" "negado (${out})" "PASS"
    return 0
  fi
  record_sql_check "${id}" "${role}" "${expected}" "permitido inesperadamente (${out})" "FAIL"
  return 1
}

run_tls_expect_exact() {
  local id="$1"
  local role="$2"
  local pass="$3"
  local expected="$4"
  local sql="$5"
  local out last_line rc=0

  set +e
  out="$(psql_tls_role "${role}" "${pass}" "${CZ_15A1_PGDB}" -At <<<"${sql}" 2>&1)"
  rc=$?
  set -e

  last_line="$(printf '%s\n' "${out}" | awk 'NF && $0 !~ /^(BEGIN|COMMIT|ROLLBACK)$/ {line=$0} END{print line}')"
  out="${out//$'\n'/ }"
  out="${out//$'\t'/ }"
  if (( rc == 0 )) && [[ "${last_line}" == "${expected}" ]]; then
    record_sql_check "${id}" "${role}" "${expected}" "${last_line}" "PASS"
    return 0
  fi
  record_sql_check "${id}" "${role}" "${expected}" "rc=${rc} out=${out}" "FAIL"
  return 1
}

main() {
  ensure_dirs
  if [[ ! -f "${INSTANCE_FILE}" || ! -f "${SECRETS_FILE}" || ! -s "${CERTS}/ca.crt" ]]; then
    echo "ERRO test-rls: artefatos de instância/secrets/CA ausentes; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  load_instance
  set -a
  # shellcheck disable=SC1090
  source "${SECRETS_FILE}"
  set +a

  if ! is_pg_running; then
    echo "ERRO test-rls: instância 15A.1 não está ativa; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  local req_vars=(
    CZ_PG_RUNTIME_PASS
    CZ_PG_READONLY_PASS
    CZ_PG_MONITOR_PASS
    CZ_PG_AUDITOR_PASS
  )
  local v
  for v in "${req_vars[@]}"; do
    if [[ -z "${!v:-}" ]]; then
      echo "ERRO test-rls: variável obrigatória ${v} ausente em ${SECRETS_FILE}." >&2
      exit 1
    fi
  done

  TMP_GO_LOG="$(mktemp)"
  TMP_SQL_TSV="$(mktemp)"
  : > "${TMP_SQL_TSV}"

  local go_rc=0
  set +e
  (
    cd "${T1_ROOT}"
    mise exec -- go test -v -race -count=1 ./internal/ledger -run "TestHardened|TestNativePG"
  ) 2>&1 | tee "${TMP_GO_LOG}"
  go_rc=${PIPESTATUS[0]}
  set -e

  local sql_fail=0
  # Verificações TLS verify-full para cada role real
  run_tls_expect_exact "TLS_runtime" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "cz_fc_runtime|true" \
    "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();" || sql_fail=1
  run_tls_expect_exact "TLS_readonly" "cz_fc_readonly" "${CZ_PG_READONLY_PASS}" "cz_fc_readonly|true" \
    "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();" || sql_fail=1
  run_tls_expect_exact "TLS_monitor" "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "cz_fc_monitor|true" \
    "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();" || sql_fail=1
  run_tls_expect_exact "TLS_auditor" "cz_fc_auditor" "${CZ_PG_AUDITOR_PASS}" "cz_fc_auditor|true" \
    "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();" || sql_fail=1

  # Checks SQL diretos via TLS na instância ativa
  run_tls_expect_exact "SQL_A02_runtime_no_ctx" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "0" \
    "SELECT count(*) FROM public.wallets;" || sql_fail=1
  run_tls_expect_exact "SQL_A02_readonly_no_ctx" "cz_fc_readonly" "${CZ_PG_READONLY_PASS}" "0" \
    "SELECT count(*) FROM public.wallets;" || sql_fail=1
  run_tls_expect_denied "SQL_A03_invalid_role" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "negado (22023)" \
    "SELECT fc_sec.set_tx_context('invalid_role', 'x');" || sql_fail=1
  run_tls_expect_denied "SQL_A08_set_role_owner" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "negado (42501)" \
    "SET ROLE cz_fc_owner;" || sql_fail=1
  run_tls_expect_denied "SQL_A09_monitor_wallets" "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "negado (42501)" \
    "SELECT count(*) FROM public.wallets;" || sql_fail=1
  run_tls_expect_denied "SQL_A09_monitor_set_tx" "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "negado (42501)" \
    "SELECT fc_sec.set_tx_context('service', 'evil');" || sql_fail=1
  run_tls_expect_denied "SQL_A10_runtime_schema_migrations" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "negado (42501)" \
    "SELECT count(*) FROM public.schema_migrations;" || sql_fail=1
  run_tls_expect_denied "SQL_A11_player_insert_accounts" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "negado (42501)" \
    "BEGIN; SELECT fc_sec.set_tx_context('player', 'qa-player'); INSERT INTO public.accounts (id, code, name, account_type) VALUES ('00000000-0000-0000-0000-000000000099', 'qa', 'qa', 'ASSET'); ROLLBACK;" || sql_fail=1
  run_tls_expect_denied "SQL_A12_readonly_update_wallets" "cz_fc_readonly" "${CZ_PG_READONLY_PASS}" "negado (42501)" \
    "UPDATE public.wallets SET available_balance = 9999;" || sql_fail=1
  run_tls_expect_denied "SQL_A12_auditor_update_wallets" "cz_fc_auditor" "${CZ_PG_AUDITOR_PASS}" "negado (42501)" \
    "UPDATE public.wallets SET available_balance = 9999;" || sql_fail=1
  run_tls_expect_denied "SQL_A13_runtime_delete_ledger" "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "negado (42501)" \
    "DELETE FROM public.ledger_entries;" || sql_fail=1
  run_tls_expect_exact "SQL_AUDITOR_read_audit" "cz_fc_auditor" "${CZ_PG_AUDITOR_PASS}" "true" \
    "BEGIN; SELECT fc_sec.set_tx_context('auditor', 'qa-aud'); SELECT (count(*) >= 0)::text FROM public.audit_events; COMMIT;" || sql_fail=1
  run_tls_expect_exact "SQL_READONLY_read_presentation" "cz_fc_readonly" "${CZ_PG_READONLY_PASS}" "true" \
    "BEGIN; SELECT set_config('app.actor_role', 'readonly', true); SELECT (count(*) >= 0)::text FROM presentation.demo_catalog_entries; COMMIT;" || sql_fail=1

  local report_path="${REPORTS}/rls-matrix.json"
  local report_rc=0
  set +e
  python3 - "${TMP_GO_LOG}" "${TMP_SQL_TSV}" "${report_path}" "${go_rc}" "${sql_fail}" \
    "${CZ_15A1_PGHOST}" "${CZ_15A1_PGPORT}" "${CZ_15A1_PGDB}" <<'PY'
import datetime
import json
import re
import sys

go_log_path, sql_tsv_path, report_path, go_rc_s, sql_fail_s, host, port_s, db = sys.argv[1:9]
go_rc = int(go_rc_s)
sql_fail = int(sql_fail_s)

go_cases = {}
pattern = re.compile(r"\b(A\d{2})\s*\|\s*EXPECTED=(.*?)\s*\|\s*ACTUAL=(.*?)\s*\|\s*(PASS|FAIL)\s*$")
with open(go_log_path, "r", encoding="utf-8", errors="replace") as fh:
    for raw in fh:
        m = pattern.search(raw)
        if m:
            cid, exp, act, st = m.groups()
            go_cases[cid] = {
                "id": cid,
                "EXPECTED": exp,
                "ACTUAL": act,
                "STATUS": st,
            }

sql_checks = []
with open(sql_tsv_path, "r", encoding="utf-8", errors="replace") as fh:
    for raw in fh:
        raw = raw.rstrip("\n")
        if not raw:
            continue
        cid, role, exp, act, st = raw.split("\t", 4)
        sql_checks.append({
            "id": cid,
            "role": role,
            "EXPECTED": exp,
            "ACTUAL": act,
            "STATUS": st,
        })

sql_by_prefix = {
    "A02": ["SQL_A02_runtime_no_ctx", "SQL_A02_readonly_no_ctx"],
    "A03": ["SQL_A03_invalid_role"],
    "A08": ["SQL_A08_set_role_owner"],
    "A09": ["SQL_A09_monitor_wallets", "SQL_A09_monitor_set_tx"],
    "A10": ["SQL_A10_runtime_schema_migrations"],
    "A11": ["SQL_A11_player_insert_accounts"],
    "A12": ["SQL_A12_readonly_update_wallets", "SQL_A12_auditor_update_wallets"],
    "A13": ["SQL_A13_runtime_delete_ledger"],
}
sql_map = {item["id"]: item for item in sql_checks}

matrix = []
passed = 0
failed = 0
for i in range(1, 21):
    cid = f"A{i:02d}"
    entry = go_cases.get(cid, {
        "id": cid,
        "EXPECTED": "caso executado na suite Go",
        "ACTUAL": "nao executado ou sem saida estruturada",
        "STATUS": "FAIL",
    })
    linked_sql = [sql_map[k] for k in sql_by_prefix.get(cid, []) if k in sql_map]
    if linked_sql:
        sql_ok = all(s["STATUS"] == "PASS" for s in linked_sql)
        if not sql_ok:
            entry["STATUS"] = "FAIL"
            entry["ACTUAL"] += " | tls_sql=FAIL"
        else:
            entry["ACTUAL"] += " | tls_sql=PASS"
        entry["source"] = "go_test+tls_sql"
    else:
        entry["source"] = "go_test"

    if entry["STATUS"] == "PASS":
        passed += 1
    else:
        failed += 1
    matrix.append(entry)

overall_ok = (go_rc == 0) and (sql_fail == 0) and (failed == 0) and (passed == 20)
payload = {
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "instance": {
        "host": host,
        "port": int(port_s),
        "database": db,
        "sslmode": "verify-full",
    },
    "go_test": {
        "command": 'mise exec -- go test -race -count=1 ./internal/ledger -run "TestHardened|TestNativePG"',
        "exit_code": go_rc,
        "status": "PASS" if go_rc == 0 else "FAIL",
    },
    "tls_sql_checks": sql_checks,
    "matrix": matrix,
    "summary": {
        "total": 20,
        "passed": passed,
        "failed": failed,
        "tls_sql_failed": sql_fail,
        "overall_status": "PASS" if overall_ok else "FAIL",
    },
}
with open(report_path, "w", encoding="utf-8") as out:
    json.dump(payload, out, indent=2, ensure_ascii=False)
    out.write("\n")

print(f"Relatório RLS gerado em {report_path}: passed={passed}/20 failed={failed} tls_sql_failed={sql_fail} overall={payload['summary']['overall_status']}")
sys.exit(0 if overall_ok else 1)
PY
  report_rc=$?
  set -e

  exit "${report_rc}"
}

main "$@"
