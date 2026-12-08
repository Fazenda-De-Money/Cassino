#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

run_explain_json() {
  local sql="$1"
  psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${CZ_15A1_PGDB}" -At <<SQL
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('service', 'benchmark-15a1');
${sql}
COMMIT;
SQL
}

main() {
  ensure_dirs
  load_instance
  ensure_secrets

  if ! is_pg_running; then
    echo "ERRO benchmark: instância 15A.1 não está ativa; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  local durability_row
  durability_row="$(psql_local_admin "${CZ_15A1_PGDB}" -At -F '|' -c "
    SELECT
      current_setting('fsync'),
      current_setting('synchronous_commit'),
      current_setting('full_page_writes'),
      current_setting('ssl');
  ")"
  local v_fsync v_sync_commit v_fpw v_ssl
  IFS='|' read -r v_fsync v_sync_commit v_fpw v_ssl <<< "${durability_row}"
  if [[ "${v_fsync}" != "on" || "${v_sync_commit}" != "on" || "${v_fpw}" != "on" ]]; then
    echo "ERRO benchmark: durabilidade comprometida (fsync=${v_fsync}, synchronous_commit=${v_sync_commit}, full_page_writes=${v_fpw})." >&2
    exit 1
  fi

  local sample_wallet_id
  sample_wallet_id="$(psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${CZ_15A1_PGDB}" -At <<'SQL'
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('service', 'benchmark-15a1');
SELECT COALESCE(
  (SELECT id::text FROM public.wallets ORDER BY created_at ASC LIMIT 1),
  '00000000-0000-0000-0000-000000000000'
);
COMMIT;
SQL
)"
  sample_wallet_id="$(printf '%s' "${sample_wallet_id}" | grep -E '^[0-9a-fA-F-]{36}$' | head -n 1 || echo "00000000-0000-0000-0000-000000000000")"

  local sample_jti
  sample_jti="$(psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${CZ_15A1_PGDB}" -At <<'SQL'
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('service', 'benchmark-15a1');
SELECT COALESCE(
  (SELECT jti FROM public.revoked_tokens ORDER BY revoked_at DESC LIMIT 1),
  'bench-jti-none'
);
COMMIT;
SQL
)"
  sample_jti="$(printf '%s' "${sample_jti}" | grep -v '^BEGIN' | grep -v '^COMMIT' | grep -v '^$' | tail -n 1 || echo "bench-jti-none")"
  sample_jti="${sample_jti//\'/}"

  local q1_json q2_json q3_json q4_json
  q1_json="$(run_explain_json "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT jti, expires_at FROM public.revoked_tokens WHERE jti = '${sample_jti}';")"
  q2_json="$(run_explain_json "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id, owner_id, available_balance, reserved_balance, version FROM public.wallets WHERE id = '${sample_wallet_id}'::uuid;")"
  q3_json="$(run_explain_json "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id, entry_uid, transaction_id, direction, amount, balance_after, created_at FROM public.ledger_entries WHERE wallet_id = '${sample_wallet_id}'::uuid ORDER BY id DESC LIMIT 50;")"
  q4_json="$(run_explain_json "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT d.id, d.slug, d.name, d.availability, a.asset_key, a.asset_kind, a.relative_path FROM presentation.demo_catalog_entries d LEFT JOIN presentation.asset_references a ON a.demo_entry_id = d.id ORDER BY d.created_at DESC, a.created_at ASC LIMIT 50;")"

  local db_stats_json tables_json pgss_json locks_json sizes_json
  db_stats_json="$(psql_tls_role "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "${CZ_15A1_PGDB}" -At -c "
    SELECT json_build_object(
      'database', datname,
      'database_bytes', pg_database_size(datname),
      'deadlocks', deadlocks,
      'blks_hit', blks_hit,
      'blks_read', blks_read,
      'cache_hit_ratio', CASE WHEN (blks_hit + blks_read) > 0 THEN round((blks_hit::numeric / (blks_hit + blks_read)) * 100, 4) ELSE 100.0 END,
      'xact_commit', xact_commit,
      'xact_rollback', xact_rollback,
      'temp_files', temp_files,
      'temp_bytes', temp_bytes
    )::text
    FROM pg_stat_database
    WHERE datname = current_database();
  ")"

  tables_json="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)::text
    FROM (
      SELECT
        schemaname,
        relname,
        seq_scan,
        idx_scan,
        n_live_tup,
        n_dead_tup,
        last_autovacuum
      FROM pg_stat_user_tables
      WHERE schemaname IN ('public', 'presentation')
      ORDER BY schemaname, relname
    ) t;
  ")"

  sizes_json="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "
    SELECT COALESCE(json_agg(row_to_json(s)), '[]'::json)::text
    FROM (
      SELECT
        n.nspname AS schema_name,
        c.relname AS table_name,
        pg_relation_size(c.oid) AS table_bytes,
        pg_indexes_size(c.oid) AS indexes_bytes,
        pg_total_relation_size(c.oid) AS total_bytes
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname IN ('public', 'presentation')
        AND c.relkind = 'r'
      ORDER BY total_bytes DESC, table_name ASC
    ) s;
  ")"

  pgss_json="$(psql_tls_role "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "${CZ_15A1_PGDB}" -At -c "
    SELECT COALESCE(json_agg(row_to_json(q)), '[]'::json)::text
    FROM (
      SELECT
        calls,
        round(total_exec_time::numeric, 3) AS total_exec_ms,
        round(mean_exec_time::numeric, 3) AS mean_exec_ms,
        round(max_exec_time::numeric, 3) AS max_exec_ms,
        rows,
        shared_blks_hit,
        shared_blks_read,
        left(regexp_replace(query, '[[:space:]]+', ' ', 'g'), 180) AS query_sample
      FROM pg_stat_statements
      WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
      ORDER BY total_exec_time DESC
      LIMIT 10
    ) q;
  ")"

  locks_json="$(psql_tls_role "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "${CZ_15A1_PGDB}" -At -c "
    SELECT COALESCE(json_agg(row_to_json(l)), '[]'::json)::text
    FROM (
      SELECT
        locktype,
        mode,
        granted,
        count(*) AS lock_count
      FROM pg_locks
      WHERE database = (SELECT oid FROM pg_database WHERE datname = current_database())
         OR database IS NULL
      GROUP BY locktype, mode, granted
      ORDER BY lock_count DESC, locktype, mode
    ) l;
  ")"

  local ts_utc
  ts_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  python3 - "${REPORTS}/benchmark.json" "${ts_utc}" "${CZ_15A1_PGDB}" "${CZ_15A1_PGPORT}" \
    "${v_fsync}" "${v_sync_commit}" "${v_fpw}" "${v_ssl}" \
    "${q1_json}" "${q2_json}" "${q3_json}" "${q4_json}" \
    "${db_stats_json}" "${tables_json}" "${sizes_json}" "${pgss_json}" "${locks_json}" <<'PY'
import json
import sys
from pathlib import Path

(
    out_path,
    ts_utc,
    db_name,
    port,
    v_fsync,
    v_sync_commit,
    v_fpw,
    v_ssl,
    q1_raw,
    q2_raw,
    q3_raw,
    q4_raw,
    db_stats_raw,
    tables_raw,
    sizes_raw,
    pgss_raw,
    locks_raw,
) = sys.argv[1:]

def parse_explain(raw: str, name: str):
    start = raw.find("[")
    end = raw.rfind("]")
    if start == -1 or end == -1:
        raise ValueError(f"EXPLAIN JSON inválido para {name}")
    doc = json.loads(raw[start : end + 1])[0]
    plan = doc.get("Plan", {})
    return {
        "query": name,
        "planning_time_ms": doc.get("Planning Time"),
        "execution_time_ms": doc.get("Execution Time"),
        "node_type": plan.get("Node Type"),
        "shared_hit_blocks": plan.get("Shared Hit Blocks", 0),
        "shared_read_blocks": plan.get("Shared Read Blocks", 0),
        "actual_rows": plan.get("Actual Rows", 0),
        "plan": plan,
    }

explains = [
    parse_explain(q1_raw, "revoked_tokens_lookup"),
    parse_explain(q2_raw, "wallets_by_id"),
    parse_explain(q3_raw, "ledger_entries_paginated"),
    parse_explain(q4_raw, "presentation_catalog_join"),
]

payload = {
    "status": "PASS",
    "timestamp_utc": ts_utc,
    "database": db_name,
    "port": int(port),
    "durability_and_tls": {
        "fsync": v_fsync,
        "synchronous_commit": v_sync_commit,
        "full_page_writes": v_fpw,
        "ssl": v_ssl,
    },
    "explain_analyze": explains,
    "pg_stat_database": json.loads(db_stats_raw),
    "pg_stat_user_tables": json.loads(tables_raw),
    "relation_sizes": json.loads(sizes_raw),
    "pg_stat_statements_top10": json.loads(pgss_raw),
    "pg_locks_summary": json.loads(locks_raw),
}

p = Path(out_path)
p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
p.chmod(0o600)

db_s = payload["pg_stat_database"]
print(
    f"BENCHMARK OK: db={db_name} size={db_s['database_bytes']}B cache_hit={db_s['cache_hit_ratio']}% deadlocks={db_s['deadlocks']} "
    f"fsync={v_fsync} sync_commit={v_sync_commit} fpw={v_fpw}"
)
for ex in explains:
    print(
        f"  - {ex['query']}: node={ex['node_type']} plan={ex['planning_time_ms']}ms exec={ex['execution_time_ms']}ms "
        f"hit={ex['shared_hit_blocks']} read={ex['shared_read_blocks']} rows={ex['actual_rows']}"
    )
PY
}

main "$@"
