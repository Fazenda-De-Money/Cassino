#!/usr/bin/env bash
set -euo pipefail

NEXTGEN_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export FC_06A_PGHOST="${FC_06A_PGHOST:-127.0.0.1}"
export FC_06A_PGPORT="${FC_06A_PGPORT:-5436}"
export FC_06A_SUPERUSER="${FC_06A_SUPERUSER:-postgres}"
export FC_06A_PGDB="${FC_06A_PGDB:-corezero_06a}"
export FC_06A_RESTORE_DB="${FC_06A_RESTORE_DB:-corezero_06a_restored}"
export FC_06A_DIR="${FC_06A_DIR:-${NEXTGEN_ROOT}/.runtime-nextgen/pgdata-06a}"
export FC_06A_PGDATA="${FC_06A_DIR}/data"
export FC_06A_SOCK="${FC_06A_DIR}/sock"
export FC_06A_LOG="${FC_06A_DIR}/postgres.log"
export FC_06A_BACKUP_DIR="${FC_06A_DIR}/backups"

case "${FC_06A_PGPORT}" in
  5432|5433|5435|6379|6380|8080|8081|8082|8180)
    echo "ERRO: porta ${FC_06A_PGPORT} proibida para instância experimental 06A." >&2
    exit 1
    ;;
esac

if [[ "${FC_06A_PGHOST}" != "127.0.0.1" ]]; then
  echo "ERRO: FC_06A_PGHOST deve permanecer estritamente 127.0.0.1." >&2
  exit 1
fi

pg_exec() {
  (cd "${NEXTGEN_ROOT}" && mise exec -- "$@")
}

psql_admin() {
  local db="$1"
  shift
  pg_exec psql -h "${FC_06A_SOCK}" -p "${FC_06A_PGPORT}" -U "${FC_06A_SUPERUSER}" -d "${db}" -v ON_ERROR_STOP=1 "$@"
}

is_running() {
  pg_exec pg_ctl -D "${FC_06A_PGDATA}" status >/dev/null 2>&1
}

cmd_start() {
  mkdir -p "${FC_06A_DIR}" "${FC_06A_SOCK}" "${FC_06A_BACKUP_DIR}"
  if [[ ! -f "${FC_06A_PGDATA}/PG_VERSION" ]]; then
    pg_exec initdb -D "${FC_06A_PGDATA}" -U "${FC_06A_SUPERUSER}" \
      --encoding=UTF8 --locale=C.UTF-8 --auth-local=trust --auth-host=scram-sha-256 >/dev/null
    cat >> "${FC_06A_PGDATA}/postgresql.conf" <<EOF
listen_addresses = '${FC_06A_PGHOST}'
port = ${FC_06A_PGPORT}
unix_socket_directories = '${FC_06A_SOCK}'
password_encryption = 'scram-sha-256'
synchronous_commit = on
max_connections = 128
EOF
  fi
  if ! is_running; then
    pg_exec pg_ctl -D "${FC_06A_PGDATA}" -l "${FC_06A_LOG}" -w start >/dev/null
  fi
  echo "PG17 hardened 06A ativo em ${FC_06A_PGHOST}:${FC_06A_PGPORT}"
}

cmd_init() {
  cmd_start
  psql_admin postgres -c "DROP DATABASE IF EXISTS ${FC_06A_PGDB} WITH (FORCE);" >/dev/null
  psql_admin postgres -c "CREATE DATABASE ${FC_06A_PGDB} ENCODING 'UTF8';" >/dev/null
  psql_admin "${FC_06A_PGDB}" -c "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now());" >/dev/null
  for f in $(ls -1 "${NEXTGEN_ROOT}"/migrations/*.up.sql | sort); do
    local base
    base="$(basename "$f")"
    psql_admin "${FC_06A_PGDB}" -f "$f" >/dev/null
    psql_admin "${FC_06A_PGDB}" -c "INSERT INTO schema_migrations (version) VALUES ('${base}') ON CONFLICT DO NOTHING;" >/dev/null
  done
  echo "Migrations 000001..000005 aplicadas em ${FC_06A_PGDB}"
}

cmd_inventory() {
  cmd_start
  psql_admin "${FC_06A_PGDB}" -At -c "SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolcanlogin FROM pg_roles WHERE rolname LIKE 'cz_fc_%' OR rolname = 'postgres' ORDER BY rolname;"
  echo "--- TABLES & FORCE RLS ---"
  psql_admin "${FC_06A_PGDB}" -At -c "SELECT c.relname, pg_get_userbyid(c.relowner), c.relrowsecurity, c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname;"
  echo "--- POLICIES COUNT ---"
  psql_admin "${FC_06A_PGDB}" -At -c "SELECT count(*) FROM pg_policies WHERE schemaname='public';"
  echo "--- FUNCTIONS ---"
  psql_admin "${FC_06A_PGDB}" -At -c "SELECT n.nspname||'.'||p.proname, pg_get_userbyid(p.proowner), p.prosecdef, COALESCE(array_to_string(p.proconfig, ','), 'NONE') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','fc_sec') ORDER BY 1;"
}

cmd_backup() {
  cmd_start
  mkdir -p "${FC_06A_BACKUP_DIR}"
  pg_exec pg_dump -h "${FC_06A_SOCK}" -p "${FC_06A_PGPORT}" -U "${FC_06A_SUPERUSER}" \
    -Fc -f "${FC_06A_BACKUP_DIR}/${FC_06A_PGDB}.dump" "${FC_06A_PGDB}"
  pg_exec pg_dumpall -h "${FC_06A_SOCK}" -p "${FC_06A_PGPORT}" -U "${FC_06A_SUPERUSER}" \
    --roles-only -f "${FC_06A_BACKUP_DIR}/roles.sql"
  (cd "${FC_06A_BACKUP_DIR}" && sha256sum "${FC_06A_PGDB}.dump" "roles.sql" > backup.sha256)
  cat "${FC_06A_BACKUP_DIR}/backup.sha256"
}

cmd_restore_verify() {
  cmd_start
  (cd "${FC_06A_BACKUP_DIR}" && sha256sum -c backup.sha256 >/dev/null)
  psql_admin postgres -c "DROP DATABASE IF EXISTS ${FC_06A_RESTORE_DB} WITH (FORCE);" >/dev/null
  psql_admin postgres -c "CREATE DATABASE ${FC_06A_RESTORE_DB} ENCODING 'UTF8';" >/dev/null
  pg_exec pg_restore -h "${FC_06A_SOCK}" -p "${FC_06A_PGPORT}" -U "${FC_06A_SUPERUSER}" \
    -d "${FC_06A_RESTORE_DB}" "${FC_06A_BACKUP_DIR}/${FC_06A_PGDB}.dump"
  local rls_count
  rls_count="$(psql_admin "${FC_06A_RESTORE_DB}" -At -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity;")"
  if [[ "${rls_count}" != "10" ]]; then
    echo "ERRO: esperado 10 tabelas com FORCE RLS restauradas, obtido ${rls_count}" >&2
    exit 1
  fi
  echo "restore-verify 06A OK (${FC_06A_RESTORE_DB}: ${rls_count} tabelas FORCE RLS)"
}

cmd_stop() {
  if is_running; then
    pg_exec pg_ctl -D "${FC_06A_PGDATA}" -m fast -w stop >/dev/null
    echo "PG17 hardened 06A parado"
  else
    echo "PG17 hardened 06A já está parado"
  fi
}

cmd_status() {
  if is_running; then
    echo "UP (${FC_06A_PGHOST}:${FC_06A_PGPORT}/${FC_06A_PGDB})"
  else
    echo "DOWN"
  fi
}

case "${1:-status}" in
  start) cmd_start ;;
  init) cmd_init ;;
  inventory) cmd_inventory ;;
  backup) cmd_backup ;;
  restore-verify) cmd_restore_verify ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  *)
    echo "Uso: $0 {start|init|inventory|backup|restore-verify|stop|status}" >&2
    exit 1
    ;;
esac
