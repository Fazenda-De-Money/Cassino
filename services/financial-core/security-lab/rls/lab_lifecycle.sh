#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lab_env.sh
source "${SCRIPT_DIR}/lab_env.sh"

is_running() {
  pg_mise pg_ctl -D "${SEC_LAB_PGDATA}" status >/dev/null 2>&1
}

cmd_start() {
  mkdir -p "${SEC_LAB_DIR}" "${SEC_LAB_SOCKET_DIR}" "${SEC_LAB_BACKUP_DIR}"
  if [[ ! -f "${SEC_LAB_PGDATA}/PG_VERSION" ]]; then
    pg_mise initdb -D "${SEC_LAB_PGDATA}" -U "${SEC_LAB_SUPERUSER}" \
      --encoding=UTF8 --locale=C.UTF-8 --auth-local=trust --auth-host=scram-sha-256 >/dev/null
    cat >> "${SEC_LAB_PGDATA}/postgresql.conf" <<EOF
listen_addresses = '${SEC_LAB_PGHOST}'
port = ${SEC_LAB_PGPORT}
unix_socket_directories = '${SEC_LAB_SOCKET_DIR}'
password_encryption = 'scram-sha-256'
max_connections = 64
EOF
  fi
  if ! is_running; then
    pg_mise pg_ctl -D "${SEC_LAB_PGDATA}" -l "${SEC_LAB_LOG}" -w start >/dev/null
  fi
  echo "security-lab PG17 ativo em ${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}"
}

cmd_init() {
  cmd_start
  psql_lab_admin postgres -c "DROP DATABASE IF EXISTS ${SEC_LAB_PGDB} WITH (FORCE);" >/dev/null
  psql_lab_admin postgres -c "CREATE DATABASE ${SEC_LAB_PGDB} ENCODING 'UTF8';" >/dev/null
  psql_lab_admin "${SEC_LAB_PGDB}" -f "${SEC_LAB_RLS_DIR}/00_roles_and_schema.sql" >/dev/null
  psql_lab_admin "${SEC_LAB_PGDB}" -f "${SEC_LAB_RLS_DIR}/01_rls_policies.sql" >/dev/null
  psql_lab_admin "${SEC_LAB_PGDB}" -f "${SEC_LAB_RLS_DIR}/02_seed_synthetic.sql" >/dev/null
  echo "security-lab schema, FORCE RLS e seeds aplicados em ${SEC_LAB_PGDB}"
}

cmd_backup() {
  cmd_start
  mkdir -p "${SEC_LAB_BACKUP_DIR}"
  local dump_file="${SEC_LAB_BACKUP_DIR}/${SEC_LAB_PGDB}.dump"
  local roles_file="${SEC_LAB_BACKUP_DIR}/roles.sql"
  pg_mise pg_dump -h "${SEC_LAB_SOCKET_DIR}" -p "${SEC_LAB_PGPORT}" -U "${SEC_LAB_SUPERUSER}" \
    -Fc -f "${dump_file}" "${SEC_LAB_PGDB}"
  pg_mise pg_dumpall -h "${SEC_LAB_SOCKET_DIR}" -p "${SEC_LAB_PGPORT}" -U "${SEC_LAB_SUPERUSER}" \
    --roles-only -f "${roles_file}"
  (cd "${SEC_LAB_BACKUP_DIR}" && sha256sum "${SEC_LAB_PGDB}.dump" "roles.sql" > backup.sha256)
  cat "${SEC_LAB_BACKUP_DIR}/backup.sha256"
}

cmd_restore_verify() {
  cmd_start
  local dump_file="${SEC_LAB_BACKUP_DIR}/${SEC_LAB_PGDB}.dump"
  if [[ ! -f "${dump_file}" ]]; then
    echo "ERRO: backup ausente em ${dump_file}" >&2
    exit 1
  fi
  (cd "${SEC_LAB_BACKUP_DIR}" && sha256sum -c backup.sha256 >/dev/null)
  psql_lab_admin postgres -c "DROP DATABASE IF EXISTS ${SEC_LAB_RESTORE_DB} WITH (FORCE);" >/dev/null
  psql_lab_admin postgres -c "CREATE DATABASE ${SEC_LAB_RESTORE_DB} ENCODING 'UTF8';" >/dev/null
  pg_mise pg_restore -h "${SEC_LAB_SOCKET_DIR}" -p "${SEC_LAB_PGPORT}" -U "${SEC_LAB_SUPERUSER}" \
    --no-owner=false -d "${SEC_LAB_RESTORE_DB}" "${dump_file}"

  local rls_count
  rls_count="$(psql_lab_admin "${SEC_LAB_RESTORE_DB}" -At -c \
    "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'sec_lab' AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity;")"
  if [[ "${rls_count}" != "8" ]]; then
    echo "ERRO: esperado 8 tabelas com FORCE RLS restauradas, obtido ${rls_count}" >&2
    exit 1
  fi
  echo "restore-verify OK (${SEC_LAB_RESTORE_DB}: ${rls_count} tabelas FORCE RLS)"
}

cmd_stop() {
  if is_running; then
    pg_mise pg_ctl -D "${SEC_LAB_PGDATA}" -m fast -w stop >/dev/null
    echo "security-lab PG17 parado"
  else
    echo "security-lab PG17 já está parado"
  fi
}

cmd_status() {
  if is_running; then
    echo "UP (${SEC_LAB_PGHOST}:${SEC_LAB_PGPORT}/${SEC_LAB_PGDB})"
  else
    echo "DOWN"
  fi
}

case "${1:-status}" in
  start) cmd_start ;;
  init|reset) cmd_init ;;
  backup) cmd_backup ;;
  restore-verify) cmd_restore_verify ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  *)
    echo "Uso: $0 {start|init|reset|backup|restore-verify|stop|status}" >&2
    exit 1
    ;;
esac
