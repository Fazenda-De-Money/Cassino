#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
FINGERPRINT_SQL="${PKG_ROOT}/tests/schema-fingerprint.sql"

SRC_HOST="127.0.0.1"
SRC_PORT="5438"
SRC_DB="corezero_15a1"
SRC_USER="postgres"
SRC_PASSWORD=""
SRC_SSLMODE="prefer"
SRC_SSLROOTCERT=""

DST_HOST="127.0.0.1"
DST_PORT="5432"
DST_DB="corezero"
DST_USER="postgres"
DST_PASSWORD=""
DST_SSLMODE="verify-full"
DST_SSLROOTCERT=""

SKIP_MIGRATION_ROWS=0
REPORT_OUT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --source-host) SRC_HOST="$2"; shift 2 ;;
    --source-port) SRC_PORT="$2"; shift 2 ;;
    --source-db) SRC_DB="$2"; shift 2 ;;
    --source-user) SRC_USER="$2"; shift 2 ;;
    --source-password) SRC_PASSWORD="$2"; shift 2 ;;
    --source-sslmode) SRC_SSLMODE="$2"; shift 2 ;;
    --source-sslrootcert) SRC_SSLROOTCERT="$2"; shift 2 ;;
    --target-host) DST_HOST="$2"; shift 2 ;;
    --target-port) DST_PORT="$2"; shift 2 ;;
    --target-db) DST_DB="$2"; shift 2 ;;
    --target-user) DST_USER="$2"; shift 2 ;;
    --target-password) DST_PASSWORD="$2"; shift 2 ;;
    --target-sslmode) DST_SSLMODE="$2"; shift 2 ;;
    --target-sslrootcert) DST_SSLROOTCERT="$2"; shift 2 ;;
    --skip-migration-rows) SKIP_MIGRATION_ROWS=1; shift ;;
    --report-out) REPORT_OUT="$2"; shift 2 ;;
    *) echo "ERRO compare-schema: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

run_fp() {
  local host="$1" port="$2" db="$3" user="$4" pass="$5" sslm="$6" rootcert="$7"
  local -a env_args=("PGSSLMODE=${sslm}")
  [[ -n "${pass}" ]] && env_args+=("PGPASSWORD=${pass}")
  [[ -n "${rootcert}" ]] && env_args+=("PGSSLROOTCERT=${rootcert}")
  if command -v psql >/dev/null 2>&1 && psql --version >/dev/null 2>&1; then
    env "${env_args[@]}" psql -h "${host}" -p "${port}" -U "${user}" -d "${db}" -v ON_ERROR_STOP=1 -At -f "${FINGERPRINT_SQL}"
  elif command -v mise >/dev/null 2>&1; then
    env "${env_args[@]}" mise exec -- psql -h "${host}" -p "${port}" -U "${user}" -d "${db}" -v ON_ERROR_STOP=1 -At -f "${FINGERPRINT_SQL}"
  else
    echo "ERRO compare-schema: psql nao encontrado." >&2
    return 1
  fi
}

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

run_fp "${SRC_HOST}" "${SRC_PORT}" "${SRC_DB}" "${SRC_USER}" "${SRC_PASSWORD}" "${SRC_SSLMODE}" "${SRC_SSLROOTCERT}" > "${TMP_DIR}/src.fp"
run_fp "${DST_HOST}" "${DST_PORT}" "${DST_DB}" "${DST_USER}" "${DST_PASSWORD}" "${DST_SSLMODE}" "${DST_SSLROOTCERT}" > "${TMP_DIR}/dst.fp"

python3 - "${TMP_DIR}/src.fp" "${TMP_DIR}/dst.fp" "${SKIP_MIGRATION_ROWS}" "${SRC_DB}" "${DST_DB}" "${REPORT_OUT}" <<'PY'
import datetime, json, sys
from collections import defaultdict

src_p, dst_p, skip_mig_s, src_db, dst_db, report_out = sys.argv[1:]
skip_mig = int(skip_mig_s) == 1

def load_fp(path):
    items = set()
    counts = defaultdict(int)
    with open(path, encoding="utf-8") as fh:
        for raw in fh:
            line = raw.rstrip("\n")
            if not line:
                continue
            sec = line.split("|", 1)[0]
            if skip_mig and sec == "MIGRATION":
                continue
            items.add(line)
            counts[sec] += 1
    return items, dict(sorted(counts.items()))

src_set, src_counts = load_fp(src_p)
dst_set, dst_counts = load_fp(dst_p)

only_src = sorted(src_set - dst_set)
only_dst = sorted(dst_set - src_set)
critical = len(only_src) + len(only_dst)

payload = {
    "status": "PASS" if critical == 0 else "FAIL",
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "source_database": src_db,
    "target_database": dst_db,
    "skip_migration_rows": skip_mig,
    "critical_divergences": critical,
    "source_counts": src_counts,
    "target_counts": dst_counts,
    "only_in_source": only_src[:50],
    "only_in_target": only_dst[:50],
}
if report_out:
    with open(report_out, "w", encoding="utf-8") as out:
        json.dump(payload, out, indent=2, ensure_ascii=False)
        out.write("\n")

print(f"SCHEMA-PARITY {'PASS' if critical == 0 else 'FAIL'}: critical_divergences={critical} sections={len(src_counts)}")
if critical > 0:
    for line in only_src[:10]:
        print("  - SRC:", line)
    for line in only_dst[:10]:
        print("  + DST:", line)
    sys.exit(1)
PY
