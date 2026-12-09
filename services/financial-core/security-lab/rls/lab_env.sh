#!/usr/bin/env bash
set -euo pipefail

SEC_LAB_RLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CORE_ZERO_ROOT="$(cd "${SEC_LAB_RLS_DIR}/../.." && pwd)"
export SEC_LAB_RLS_DIR CORE_ZERO_ROOT

export SEC_LAB_PGHOST="${SEC_LAB_PGHOST:-127.0.0.1}"
export SEC_LAB_PGPORT="${SEC_LAB_PGPORT:-5435}"
export SEC_LAB_SUPERUSER="${SEC_LAB_SUPERUSER:-postgres}"
export SEC_LAB_PGDB="${SEC_LAB_PGDB:-corezero_sec_lab}"
export SEC_LAB_RESTORE_DB="${SEC_LAB_RESTORE_DB:-corezero_sec_lab_restored}"

export SEC_LAB_DIR="${SEC_LAB_DIR:-${CORE_ZERO_ROOT}/.runtime-nextgen/security-lab}"
export SEC_LAB_PGDATA="${SEC_LAB_DIR}/pgdata"
SEC_LAB_WORKTREE_TAG="$(printf '%s' "${CORE_ZERO_ROOT}" | sha256sum | cut -c1-6)"
export SEC_LAB_SOCKET_DIR="${SEC_LAB_SOCKET_DIR:-/tmp/cz-sl-${SEC_LAB_PGPORT}-${SEC_LAB_WORKTREE_TAG}}"
export SEC_LAB_LOG="${SEC_LAB_DIR}/postgres.log"
export SEC_LAB_BACKUP_DIR="${SEC_LAB_DIR}/backups"
export SEC_LAB_ROLE_PASS="${SEC_LAB_ROLE_PASS:-cz-lab-scram-05b-local}"

# Bloqueio estrito contra toque acidental no ambiente estável ou nextgen principal.
case "${SEC_LAB_PGPORT}" in
  5432|5433|6379|6380|8080|8081|8082|8180)
    echo "ERRO: porta ${SEC_LAB_PGPORT} proibida para o security-lab." >&2
    exit 1
    ;;
esac

if [[ "${SEC_LAB_PGHOST}" != "127.0.0.1" ]]; then
  echo "ERRO: SEC_LAB_PGHOST deve ser estritamente 127.0.0.1." >&2
  exit 1
fi

export SEC_LAB_APP_DSN="${SEC_LAB_APP_DSN:-postgres://cz_app_runtime:${SEC_LAB_ROLE_PASS}@${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_PGDB}?sslmode=disable}"
export SEC_LAB_LEDGER_DSN="${SEC_LAB_LEDGER_DSN:-postgres://cz_ledger_writer:${SEC_LAB_ROLE_PASS}@${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_PGDB}?sslmode=disable}"
export SEC_LAB_AUDITOR_DSN="${SEC_LAB_AUDITOR_DSN:-postgres://cz_auditor_ro:${SEC_LAB_ROLE_PASS}@${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_PGDB}?sslmode=disable}"
export SEC_LAB_SUPPORT_DSN="${SEC_LAB_SUPPORT_DSN:-postgres://cz_support_ro:${SEC_LAB_ROLE_PASS}@${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_PGDB}?sslmode=disable}"
export SEC_LAB_OWNER_PROBE_DSN="${SEC_LAB_OWNER_PROBE_DSN:-postgres://cz_lab_owner_probe:${SEC_LAB_ROLE_PASS}@${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_PGDB}?sslmode=disable}"
export SEC_LAB_RESTORED_APP_DSN="${SEC_LAB_RESTORED_APP_DSN:-postgres://cz_app_runtime:${SEC_LAB_ROLE_PASS}@${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_RESTORE_DB}?sslmode=disable}"

pg_mise() {
  (cd "${CORE_ZERO_ROOT}" && mise x -- "$@")
}

psql_lab_admin() {
  local db="$1"
  shift
  pg_mise psql -h "${SEC_LAB_SOCKET_DIR}" -p "${SEC_LAB_PGPORT}" -U "${SEC_LAB_SUPERUSER}" -d "${db}" -v ON_ERROR_STOP=1 "$@"
}
