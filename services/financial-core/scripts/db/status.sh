#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/ }"
  s="${s//$'\r'/}"
  printf '%s' "${s}"
}

main() {
  local json_mode=0
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --json) json_mode=1 ;;
      *)
        echo "Uso: $0 [--json]" >&2
        exit 2
        ;;
    esac
    shift
  done

  if [[ -f "${INSTANCE_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "${INSTANCE_FILE}"
    set +a
  fi

  local host="${CZ_15A1_PGHOST:-127.0.0.1}"
  local port="${CZ_15A1_PGPORT:-5438}"
  local db="${CZ_15A1_PGDB:-corezero_15a1}"
  local superuser="${CZ_15A1_SUPERUSER:-postgres}"
  export CZ_15A1_PGHOST="${host}" CZ_15A1_PGPORT="${port}" CZ_15A1_PGDB="${db}" CZ_15A1_SUPERUSER="${superuser}"

  local state="DOWN"
  local pid=0
  local pg_version="unknown"
  local tls_active="false"
  local active_connections=0

  if is_pg_running; then
    state="UP"
    if [[ -f "${PGDATA}/postmaster.pid" ]]; then
      pid="$(head -n 1 "${PGDATA}/postmaster.pid" | tr -d '[:space:]')"
      [[ "${pid}" =~ ^[0-9]+$ ]] || pid=0
    fi

    local info_row
    info_row="$(psql_local_admin "${db}" -At -F '|' -c "
      SELECT
        current_setting('server_version'),
        (current_setting('ssl') = 'on')::text,
        (SELECT count(*) FROM pg_stat_activity WHERE state IS NOT NULL)::text;
    " 2>/dev/null || true)"

    if [[ -n "${info_row}" ]]; then
      IFS='|' read -r pg_version tls_active active_connections <<< "${info_row}"
    fi
  fi

  if (( json_mode == 1 )); then
    printf '{\n'
    printf '  "state": "%s",\n' "$(json_escape "${state}")"
    printf '  "host": "%s",\n' "$(json_escape "${host}")"
    printf '  "port": %s,\n' "${port}"
    printf '  "database": "%s",\n' "$(json_escape "${db}")"
    printf '  "pid": %s,\n' "${pid}"
    printf '  "pg_version": "%s",\n' "$(json_escape "${pg_version}")"
    printf '  "tls_active": %s,\n' "${tls_active}"
    printf '  "active_connections": %s\n' "${active_connections}"
    printf '}\n'
  else
    printf 'state=%s host=%s port=%s database=%s pid=%s pg_version=%s tls_active=%s active_connections=%s\n' \
      "${state}" "${host}" "${port}" "${db}" "${pid}" "${pg_version}" "${tls_active}" "${active_connections}"
  fi
}

main "$@"
