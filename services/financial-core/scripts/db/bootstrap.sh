#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

STEP_NAMES=(
  "PRE_FLIGHT"
  "PROVISION"
  "CONFIGURE"
  "MIGRATE"
  "SEED_SYNTHETIC"
  "SECURITY_AUDIT"
  "RLS_TEST"
  "INTEGRITY_TEST"
  "HEALTH_CHECK"
)

declare -A STEP_STATUS
declare -A STEP_DURATION_MS
declare -A STEP_DETAIL
CURRENT_STEP=""
OVERALL_STATUS="RUNNING"
BOOT_START_MS=0

now_ms() {
  python3 -c 'import time; print(int(time.time() * 1000))'
}

init_steps() {
  local s
  for s in "${STEP_NAMES[@]}"; do
    STEP_STATUS["${s}"]="PENDING"
    STEP_DURATION_MS["${s}"]=0
    STEP_DETAIL["${s}"]=""
  done
}

write_summary() {
  ensure_dirs
  local end_ms total_ms
  end_ms="$(now_ms)"
  total_ms=$(( end_ms - BOOT_START_MS ))
  local ts_utc
  ts_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  local records=""
  local s
  for s in "${STEP_NAMES[@]}"; do
    records="${records}${s}|${STEP_STATUS[$s]}|${STEP_DURATION_MS[$s]}|${STEP_DETAIL[$s]}"$'\n'
  done

  python3 - "${REPORTS}/bootstrap-summary.json" "${OVERALL_STATUS}" "${ts_utc}" "${total_ms}" \
    "${CZ_15A1_PGHOST:-127.0.0.1}" "${CZ_15A1_PGPORT:-5438}" "${CZ_15A1_PGDB:-corezero_15a1}" "${records}" <<'PY'
import json
import sys
from pathlib import Path

out_path, overall_status, ts_utc, total_ms, host, port, db, records_raw = sys.argv[1:]

steps = []
for line in records_raw.strip("\n").split("\n"):
    if not line:
        continue
    parts = line.split("|", 3)
    name, status, dur_ms, detail = parts
    steps.append({
        "step": name,
        "status": status,
        "duration_ms": int(dur_ms),
        "detail": detail,
    })

payload = {
    "status": overall_status,
    "timestamp_utc": ts_utc,
    "total_duration_ms": int(total_ms),
    "instance": {
        "host": host,
        "port": int(port),
        "database": db,
    },
    "steps": steps,
}

p = Path(out_path)
p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
p.chmod(0o600)
PY
}

on_exit() {
  local rc=$?
  set +e
  if (( rc != 0 )); then
    OVERALL_STATUS="FAIL"
    if [[ -n "${CURRENT_STEP}" && "${STEP_STATUS[${CURRENT_STEP}]:-}" == "RUNNING" ]]; then
      STEP_STATUS["${CURRENT_STEP}"]="FAIL"
    fi
  fi
  write_summary || true
  exit "${rc}"
}
trap on_exit EXIT

run_step() {
  local name="$1"
  shift
  CURRENT_STEP="${name}"
  STEP_STATUS["${name}"]="RUNNING"
  local s_ms e_ms
  s_ms="$(now_ms)"
  echo ">>> [${name}] iniciando..."
  if "$@"; then
    e_ms="$(now_ms)"
    STEP_DURATION_MS["${name}"]=$(( e_ms - s_ms ))
    STEP_STATUS["${name}"]="PASS"
    STEP_DETAIL["${name}"]="ok"
    echo "<<< [${name}] PASS (${STEP_DURATION_MS[$name]}ms)"
  else
    e_ms="$(now_ms)"
    STEP_DURATION_MS["${name}"]=$(( e_ms - s_ms ))
    STEP_STATUS["${name}"]="FAIL"
    STEP_DETAIL["${name}"]="failed"
    echo "<<< [${name}] FAIL (${STEP_DURATION_MS[$name]}ms)" >&2
    return 1
  fi
  CURRENT_STEP=""
}

step_pre_flight() {
  local cmd
  for cmd in mise openssl python3 ss df sha256sum; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "ERRO PRE_FLIGHT: comando obrigatório '${cmd}' não encontrado." >&2
      return 1
    fi
  done

  for cmd in psql pg_ctl pg_dump pg_restore go; do
    if ! pg_exec which "${cmd}" >/dev/null 2>&1; then
      echo "ERRO PRE_FLIGHT: ferramenta '${cmd}' não disponível via mise." >&2
      return 1
    fi
  done

  local avail_kb
  avail_kb="$(df -Pk "${T1_ROOT}" | tail -n 1 | awk '{print $4}')"
  if [[ -z "${avail_kb}" ]] || (( avail_kb < 1048576 )); then
    echo "ERRO PRE_FLIGHT: espaço livre insuficiente em ${T1_ROOT} (${avail_kb} KiB < 1 GiB)." >&2
    return 1
  fi

  if [[ -f "${INSTANCE_FILE}" ]]; then
    load_instance
    if ! is_pg_running && is_port_in_use "${CZ_15A1_PGPORT}"; then
      echo "ERRO PRE_FLIGHT: porta configurada ${CZ_15A1_PGPORT} já está ocupada por outro processo." >&2
      return 1
    fi
  else
    local candidate_port="${CZ_15A1_PGPORT:-5438}"
    validate_port_value "${candidate_port}"
    if is_port_in_use "${candidate_port}"; then
      select_free_port "${candidate_port}" >/dev/null
    fi
  fi
}

step_provision() {
  "${SCRIPT_DIR}/start.sh"
  load_instance
  ensure_secrets
}

step_configure() {
  local conf="${PGDATA}/postgresql.conf"
  local hba="${PGDATA}/pg_hba.conf"

  [[ -f "${conf}" && -f "${hba}" ]] || {
    echo "ERRO CONFIGURE: arquivos de configuração PG ausentes." >&2
    return 1
  }

  grep -q '^# BEGIN COREZERO_15A1_MANAGED$' "${conf}"
  grep -qE "^fsync[[:space:]]*=[[:space:]]*on" "${conf}"
  grep -qE "^synchronous_commit[[:space:]]*=[[:space:]]*on" "${conf}"
  grep -qE "^full_page_writes[[:space:]]*=[[:space:]]*on" "${conf}"
  grep -qE "^ssl[[:space:]]*=[[:space:]]*on" "${conf}"
  grep -qE "^shared_preload_libraries[[:space:]]*=[[:space:]]*'pg_stat_statements'" "${conf}"

  if grep -vE '^[[:space:]]*(#|$)' "${hba}" | grep -qiE '(^|[[:space:]])(trust|hostnossl)([[:space:]]|$)|0\.0\.0\.0/0'; then
    echo "ERRO CONFIGURE: diretiva insegura encontrada em pg_hba.conf." >&2
    return 1
  fi

  local ext_count
  ext_count="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c \
    "SELECT count(*) FROM pg_extension WHERE extname = 'pg_stat_statements';")"
  [[ "${ext_count}" == "1" ]] || {
    echo "ERRO CONFIGURE: extensão pg_stat_statements não instalada." >&2
    return 1
  }
}

step_migrate() {
  "${SCRIPT_DIR}/migrate.sh"
  "${SCRIPT_DIR}/migrate-check.sh" --strict-clean
}

step_seed_synthetic() {
  psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${CZ_15A1_PGDB}" \
    -At -f "${SCRIPT_DIR}/seed-synthetic.sql" >/dev/null

  local verify
  verify="$(psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${CZ_15A1_PGDB}" -At <<'SQL'
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('service', 'bootstrap-15a1');
SELECT 'synth_wallets=' || count(*) FROM public.wallets WHERE owner_id IN ('system:house', 'synth-player-01', 'synth-player-02');
SELECT 'synth_grant_tx=' || count(*) FROM public.ledger_transactions WHERE idempotency_key = 'boot-15a1-grant-01';
SELECT 'synth_demos=' || count(*) FROM presentation.demo_catalog_entries WHERE slug IN ('synth-demo-01', 'synth-demo-02', 'synth-demo-03');
SELECT 'synth_assets=' || count(*) FROM presentation.asset_references a JOIN presentation.demo_catalog_entries d ON d.id = a.demo_entry_id WHERE d.slug IN ('synth-demo-01', 'synth-demo-02', 'synth-demo-03');
COMMIT;
SQL
)"
  echo "${verify}" | grep -q '^synth_wallets=3$'
  echo "${verify}" | grep -q '^synth_grant_tx=1$'
  echo "${verify}" | grep -q '^synth_demos=3$'
  echo "${verify}" | grep -q '^synth_assets=3$'
}

step_security_audit() {
  if [[ ! -x "${SCRIPT_DIR}/security-audit.sh" ]]; then
    echo "ERRO SECURITY_AUDIT: ${SCRIPT_DIR}/security-audit.sh ausente ou não executável." >&2
    return 1
  fi
  "${SCRIPT_DIR}/security-audit.sh"
}

step_rls_test() {
  if [[ ! -x "${SCRIPT_DIR}/test-rls.sh" ]]; then
    echo "ERRO RLS_TEST: ${SCRIPT_DIR}/test-rls.sh ausente ou não executável." >&2
    return 1
  fi
  "${SCRIPT_DIR}/test-rls.sh"
}

step_integrity_test() {
  local ledger_check
  ledger_check="$(psql_local_admin "${CZ_15A1_PGDB}" -At -F '|' -c "
    SELECT
      COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE 0 END), 0),
      COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END), 0),
      (
        SELECT count(*)
        FROM (
          SELECT transaction_id
          FROM public.ledger_entries
          GROUP BY transaction_id
          HAVING count(*) < 2
              OR COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE 0 END), 0)
                 <> COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END), 0)
        ) bad_tx
      ),
      (
        SELECT count(*)
        FROM public.ledger_entries le
        LEFT JOIN public.ledger_transactions lt ON lt.id = le.transaction_id
        LEFT JOIN public.accounts a ON a.id = le.account_id
        LEFT JOIN public.wallets w ON w.id = le.wallet_id
        WHERE lt.id IS NULL OR a.id IS NULL OR w.id IS NULL
      ),
      (
        SELECT count(*)
        FROM public.wallets w
        LEFT JOIN public.accounts a ON a.id = w.account_id
        WHERE a.id IS NULL
      ),
      (
        SELECT count(*)
        FROM presentation.asset_references ar
        LEFT JOIN presentation.demo_catalog_entries d ON d.id = ar.demo_entry_id
        WHERE d.id IS NULL
      )
    FROM public.ledger_entries;
  ")"

  local sum_debit sum_credit bad_tx orphan_entries orphan_wallets orphan_assets
  IFS='|' read -r sum_debit sum_credit bad_tx orphan_entries orphan_wallets orphan_assets <<< "${ledger_check}"

  if [[ "${sum_debit}" != "${sum_credit}" || "${sum_debit}" == "0" || "${bad_tx}" != "0" || "${orphan_entries}" != "0" || "${orphan_wallets}" != "0" || "${orphan_assets}" != "0" ]]; then
    echo "ERRO INTEGRITY_TEST: falha contábil/integridade (debit=${sum_debit}, credit=${sum_credit}, bad_tx=${bad_tx}, orphan_entries=${orphan_entries}, orphan_wallets=${orphan_wallets}, orphan_assets=${orphan_assets})." >&2
    return 1
  fi

  "${SCRIPT_DIR}/backup.sh"
  "${SCRIPT_DIR}/restore-test.sh"
}

step_health_check() {
  "${SCRIPT_DIR}/health.sh"
  "${SCRIPT_DIR}/doctor.sh"
}

main() {
  BOOT_START_MS="$(now_ms)"
  init_steps
  ensure_dirs

  run_step "PRE_FLIGHT" step_pre_flight
  run_step "PROVISION" step_provision
  run_step "CONFIGURE" step_configure
  run_step "MIGRATE" step_migrate
  run_step "SEED_SYNTHETIC" step_seed_synthetic
  run_step "SECURITY_AUDIT" step_security_audit
  run_step "RLS_TEST" step_rls_test
  run_step "INTEGRITY_TEST" step_integrity_test
  run_step "HEALTH_CHECK" step_health_check

  OVERALL_STATUS="PASS"
  write_summary
  echo "BOOTSTRAP 15A.1 PASS: todas as 9 etapas concluídas (resumo em ${REPORTS}/bootstrap-summary.json)"
}

main "$@"
