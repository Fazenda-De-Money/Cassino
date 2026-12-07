#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

rotate_backups() {
  local retention="$1"
  local current_ts="$2"
  local -a dumps=()
  local f

  while IFS= read -r f; do
    [[ -n "${f}" ]] && dumps+=("${f}")
  done < <(find "${BACKUPS}" -maxdepth 1 -type f -name 'corezero_15a1_*.dump' -printf '%f\n' | sort -r)

  local total="${#dumps[@]}"
  if (( total <= retention )); then
    printf '%s\n' "${total}"
    return 0
  fi

  local idx old_file old_ts
  for (( idx = retention; idx < total; idx++ )); do
    old_file="${dumps[$idx]}"
    old_ts="${old_file#corezero_15a1_}"
    old_ts="${old_ts%.dump}"
    if [[ "${old_ts}" == "${current_ts}" ]]; then
      continue
    fi
    rm -f \
      "${BACKUPS}/corezero_15a1_${old_ts}.dump" \
      "${BACKUPS}/roles_${old_ts}.sql" \
      "${BACKUPS}/backup_${old_ts}.sha256"
  done

  find "${BACKUPS}" -maxdepth 1 -type f -name 'corezero_15a1_*.dump' | wc -l | tr -d '[:space:]'
}

main() {
  ensure_dirs
  chmod 700 "${BACKUPS}"
  load_instance

  if ! is_pg_running; then
    echo "ERRO backup: instância 15A.1 não está ativa; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  local retention="${CZ_15A1_BACKUP_RETENTION:-7}"
  if [[ ! "${retention}" =~ ^[0-9]+$ ]] || (( retention < 1 )); then
    echo "ERRO backup: CZ_15A1_BACKUP_RETENTION='${retention}' inválido (esperado inteiro >= 1)." >&2
    exit 1
  fi

  local ts
  ts="$(date -u +%Y%m%dT%H%M%SZ)"
  local dump_name="corezero_15a1_${ts}.dump"
  local roles_name="roles_${ts}.sql"
  local sha_name="backup_${ts}.sha256"

  local dump_path="${BACKUPS}/${dump_name}"
  local roles_path="${BACKUPS}/${roles_name}"
  local sha_path="${BACKUPS}/${sha_name}"

  (
    umask 077
    pg_exec pg_dump -h "${SOCK}" -p "${CZ_15A1_PGPORT}" -U "${CZ_15A1_SUPERUSER}" \
      -Fc -f "${dump_path}" "${CZ_15A1_PGDB}"
    pg_exec pg_dumpall -h "${SOCK}" -p "${CZ_15A1_PGPORT}" -U "${CZ_15A1_SUPERUSER}" \
      --roles-only > "${roles_path}"
  )

  chmod 600 "${dump_path}" "${roles_path}"

  (
    cd "${BACKUPS}"
    umask 077
    sha256sum "${dump_name}" "${roles_name}" > "${sha_name}"
  )
  chmod 600 "${sha_path}"

  ln -sfn "${dump_name}" "${BACKUPS}/latest.dump"
  ln -sfn "${roles_name}" "${BACKUPS}/latest.roles.sql"
  ln -sfn "${sha_name}" "${BACKUPS}/latest.sha256"

  local retained_count
  retained_count="$(rotate_backups "${retention}" "${ts}")"

  local dump_bytes roles_bytes dump_sha roles_sha
  dump_bytes="$(stat -c '%s' "${dump_path}")"
  roles_bytes="$(stat -c '%s' "${roles_path}")"
  dump_sha="$(sha256sum "${dump_path}" | awk '{print $1}')"
  roles_sha="$(sha256sum "${roles_path}" | awk '{print $1}')"

  python3 - "${REPORTS}/backup-latest.json" "${ts}" "${CZ_15A1_PGDB}" "${CZ_15A1_PGPORT}" \
    "${dump_name}" "${dump_bytes}" "${dump_sha}" \
    "${roles_name}" "${roles_bytes}" "${roles_sha}" \
    "${sha_name}" "${retention}" "${retained_count}" <<'PY'
import json
import sys
from pathlib import Path

(
    out_path,
    ts,
    db,
    port,
    dump_name,
    dump_bytes,
    dump_sha,
    roles_name,
    roles_bytes,
    roles_sha,
    sha_name,
    retention,
    retained_count,
) = sys.argv[1:]

payload = {
    "status": "PASS",
    "timestamp_utc": ts,
    "database": db,
    "port": int(port),
    "dump_file": dump_name,
    "dump_bytes": int(dump_bytes),
    "dump_sha256": dump_sha,
    "roles_file": roles_name,
    "roles_bytes": int(roles_bytes),
    "roles_sha256": roles_sha,
    "sha256_file": sha_name,
    "retention": int(retention),
    "retained_backups": int(retained_count),
}

p = Path(out_path)
p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
p.chmod(0o600)
PY

  echo "BACKUP OK (${ts}): ${dump_name} (${dump_bytes} bytes, sha256=${dump_sha:0:12}..., retidos=${retained_count}/${retention})"
}

main "$@"
