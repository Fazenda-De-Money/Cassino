#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

main() {
  ensure_dirs
  if [[ -f "${INSTANCE_FILE}" ]]; then
    load_instance
  else
    CZ_15A1_PGHOST="${CZ_15A1_PGHOST:-127.0.0.1}"
    CZ_15A1_PGPORT="${CZ_15A1_PGPORT:-5438}"
    CZ_15A1_PGDB="${CZ_15A1_PGDB:-corezero_15a1}"
    CZ_15A1_SUPERUSER="${CZ_15A1_SUPERUSER:-postgres}"
    export CZ_15A1_PGHOST CZ_15A1_PGPORT CZ_15A1_PGDB CZ_15A1_SUPERUSER
  fi

  local status_json
  status_json="$("${SCRIPT_DIR}/status.sh" --json)"

  local ts_utc
  ts_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  local pg15_bytes=0 pgdata_bytes=0 wal_bytes=0 archive_wal_bytes=0
  [[ -d "${PG15_DIR}" ]] && pg15_bytes="$(du -sb "${PG15_DIR}" 2>/dev/null | awk '{print $1}' || echo 0)"
  [[ -d "${PGDATA}" ]] && pgdata_bytes="$(du -sb "${PGDATA}" 2>/dev/null | awk '{print $1}' || echo 0)"
  [[ -d "${PGDATA}/pg_wal" ]] && wal_bytes="$(du -sb "${PGDATA}/pg_wal" 2>/dev/null | awk '{print $1}' || echo 0)"
  [[ -d "${ARCHIVE_WAL}" ]] && archive_wal_bytes="$(du -sb "${ARCHIVE_WAL}" 2>/dev/null | awk '{print $1}' || echo 0)"

  local cpu_cores load_1m load_5m load_15m mem_total_kb mem_avail_kb
  cpu_cores="$(nproc 2>/dev/null || echo 1)"
  read -r load_1m load_5m load_15m _ < /proc/loadavg
  mem_total_kb="$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)"
  mem_avail_kb="$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)"

  local df_line fs_total_bytes fs_used_bytes fs_avail_bytes fs_use_pct
  df_line="$(df -B1 "${PG15_DIR}" | tail -n 1)"
  read -r _ fs_total_bytes fs_used_bytes fs_avail_bytes fs_use_pct _ <<< "${df_line}"

  if ! is_pg_running; then
    python3 - "${REPORTS}/doctor.json" "${ts_utc}" "${status_json}" \
      "${pg15_bytes}" "${pgdata_bytes}" "${wal_bytes}" "${archive_wal_bytes}" \
      "${cpu_cores}" "${load_1m}" "${load_5m}" "${load_15m}" \
      "${mem_total_kb}" "${mem_avail_kb}" \
      "${fs_total_bytes}" "${fs_used_bytes}" "${fs_avail_bytes}" "${fs_use_pct}" \
      "${REPORTS}" "${BACKUPS}" <<'PY'
import json
import sys
from pathlib import Path

(
    out_path, ts_utc, status_raw,
    pg15_b, pgdata_b, wal_b, arch_b,
    cores, l1, l5, l15,
    mem_tot_kb, mem_avail_kb,
    fs_tot, fs_used, fs_avail, fs_pct,
    reports_dir, backups_dir
) = sys.argv[1:]

payload = {
    "status": "FAIL",
    "reason": "postgres_down",
    "timestamp_utc": ts_utc,
    "pg_status": json.loads(status_raw),
    "storage": {
        "pg15_dir_bytes": int(pg15_b),
        "pgdata_bytes": int(pgdata_b),
        "pg_wal_bytes": int(wal_b),
        "archive_wal_bytes": int(arch_b),
        "fs_total_bytes": int(fs_tot),
        "fs_used_bytes": int(fs_used),
        "fs_avail_bytes": int(fs_avail),
        "fs_use_percent": fs_pct,
    },
    "host": {
        "cpu_cores": int(cores),
        "load_avg": [float(l1), float(l5), float(l15)],
        "mem_total_bytes": int(mem_tot_kb) * 1024,
        "mem_available_bytes": int(mem_avail_kb) * 1024,
    },
}
p = Path(out_path)
p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
p.chmod(0o600)
PY
    echo "DOCTOR FAIL: instância PG 15A.1 está DOWN." >&2
    exit 1
  fi

  local settings_row
  settings_row="$(psql_local_admin "${CZ_15A1_PGDB}" -At -F '|' -c "
    SELECT
      current_setting('ssl'),
      current_setting('fsync'),
      current_setting('synchronous_commit'),
      current_setting('full_page_writes'),
      pg_database_size(current_database());
  ")"
  local v_ssl v_fsync v_sync_commit v_fpw db_bytes
  IFS='|' read -r v_ssl v_fsync v_sync_commit v_fpw db_bytes <<< "${settings_row}"

  local activity_json deadlocks slow_queries_json
  activity_json="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "
    SELECT json_build_object(
      'total', count(*),
      'active', count(*) FILTER (WHERE state = 'active'),
      'idle', count(*) FILTER (WHERE state = 'idle'),
      'idle_in_transaction', count(*) FILTER (WHERE state = 'idle in transaction'),
      'waiting', count(*) FILTER (WHERE wait_event_type IS NOT NULL AND state = 'active')
    )::text
    FROM pg_stat_activity
    WHERE datname = current_database() OR datname IS NULL;
  ")"

  deadlocks="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c \
    "SELECT deadlocks FROM pg_stat_database WHERE datname = current_database();")"

  slow_queries_json="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "
    SELECT COALESCE(json_agg(row_to_json(q)), '[]'::json)::text
    FROM (
      SELECT
        calls,
        round(mean_exec_time::numeric, 3) AS mean_exec_ms,
        round(max_exec_time::numeric, 3) AS max_exec_ms,
        left(regexp_replace(query, '[[:space:]]+', ' ', 'g'), 160) AS query_sample
      FROM pg_stat_statements
      WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
        AND mean_exec_time >= 200
      ORDER BY mean_exec_time DESC
      LIMIT 5
    ) q;
  " 2>/dev/null || echo "[]")"

  local doctor_status="PASS"
  local fail_reason=""
  if [[ "${v_fsync}" != "on" || "${v_ssl}" != "on" || "${v_sync_commit}" != "on" || "${v_fpw}" != "on" ]]; then
    doctor_status="FAIL"
    fail_reason="durability_or_ssl_disabled"
  fi

  python3 - "${REPORTS}/doctor.json" "${doctor_status}" "${fail_reason}" "${ts_utc}" "${status_json}" \
    "${v_ssl}" "${v_fsync}" "${v_sync_commit}" "${v_fpw}" "${db_bytes}" \
    "${activity_json}" "${deadlocks}" "${slow_queries_json}" \
    "${pg15_bytes}" "${pgdata_bytes}" "${wal_bytes}" "${archive_wal_bytes}" \
    "${cpu_cores}" "${load_1m}" "${load_5m}" "${load_15m}" \
    "${mem_total_kb}" "${mem_avail_kb}" \
    "${fs_total_bytes}" "${fs_used_bytes}" "${fs_avail_bytes}" "${fs_use_pct}" \
    "${REPORTS}" "${BACKUPS}" <<'PY'
import json
import os
import sys
import time
from pathlib import Path

(
    out_path, doctor_status, fail_reason, ts_utc, status_raw,
    v_ssl, v_fsync, v_sync_commit, v_fpw, db_bytes,
    activity_raw, deadlocks, slow_raw,
    pg15_b, pgdata_b, wal_b, arch_b,
    cores, l1, l5, l15,
    mem_tot_kb, mem_avail_kb,
    fs_tot, fs_used, fs_avail, fs_pct,
    reports_dir, backups_dir
) = sys.argv[1:]

def read_json_summary(path: Path):
    if not path.exists():
        return {"present": False, "status": "MISSING"}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        age_sec = max(0, int(time.time() - path.stat().st_mtime))
        status = data.get("status") or data.get("summary", {}).get("overall_status", "UNKNOWN")
        return {
            "present": True,
            "status": status,
            "timestamp_utc": data.get("timestamp_utc") or data.get("timestamp") or data.get("generated_at"),
            "age_seconds": age_sec,
        }
    except Exception as exc:
        return {"present": True, "status": "UNREADABLE", "error": str(exc)}

latest_dump = Path(backups_dir) / "latest.dump"
backup_age_sec = None
if latest_dump.exists():
    backup_age_sec = max(0, int(time.time() - latest_dump.resolve().stat().st_mtime))

backup_report = read_json_summary(Path(reports_dir) / "backup-latest.json")
backup_report["latest_dump_age_seconds"] = backup_age_sec

payload = {
    "status": doctor_status,
    "reason": fail_reason or None,
    "timestamp_utc": ts_utc,
    "pg_status": json.loads(status_raw),
    "settings": {
        "ssl": v_ssl,
        "fsync": v_fsync,
        "synchronous_commit": v_sync_commit,
        "full_page_writes": v_fpw,
    },
    "database_bytes": int(db_bytes),
    "connections": json.loads(activity_raw),
    "deadlocks": int(deadlocks),
    "slow_queries_ge_200ms": json.loads(slow_raw),
    "storage": {
        "pg15_dir_bytes": int(pg15_b),
        "pgdata_bytes": int(pgdata_b),
        "pg_wal_bytes": int(wal_b),
        "archive_wal_bytes": int(arch_b),
        "fs_total_bytes": int(fs_tot),
        "fs_used_bytes": int(fs_used),
        "fs_avail_bytes": int(fs_avail),
        "fs_use_percent": fs_pct,
    },
    "host": {
        "cpu_cores": int(cores),
        "load_avg": [float(l1), float(l5), float(l15)],
        "mem_total_bytes": int(mem_tot_kb) * 1024,
        "mem_available_bytes": int(mem_avail_kb) * 1024,
    },
    "reports": {
        "backup": backup_report,
        "restore_test": read_json_summary(Path(reports_dir) / "restore-test.json"),
        "security_audit": read_json_summary(Path(reports_dir) / "security-audit.json"),
    },
}

p = Path(out_path)
p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
p.chmod(0o600)

conn = payload["connections"]
print(
    f"DOCTOR {doctor_status}: db_bytes={db_bytes} conns={conn['active']}/{conn['total']} "
    f"deadlocks={deadlocks} ssl={v_ssl} fsync={v_fsync} disk_avail={int(fs_avail) // (1024*1024)}MiB "
    f"backup={backup_report['status']} restore={payload['reports']['restore_test']['status']} "
    f"audit={payload['reports']['security_audit']['status']}"
)
PY

  if [[ "${doctor_status}" != "PASS" ]]; then
    echo "ERRO doctor: verificação falhou (${fail_reason})." >&2
    exit 1
  fi
}

main "$@"
