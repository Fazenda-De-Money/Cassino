#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

write_managed_pg_conf() {
  local conf="${PGDATA}/postgresql.conf"
  local tmp_conf="${PGDATA}/postgresql.conf.tmp"

  awk '
    /^# BEGIN COREZERO_15A1_MANAGED$/ { skip = 1; next }
    /^# END COREZERO_15A1_MANAGED$/   { skip = 0; next }
    !skip { print }
  ' "${conf}" > "${tmp_conf}"

  cat >> "${tmp_conf}" <<EOF
# BEGIN COREZERO_15A1_MANAGED
listen_addresses = '127.0.0.1'
port = ${CZ_15A1_PGPORT}
unix_socket_directories = '${SOCK}'
unix_socket_permissions = 0700
password_encryption = 'scram-sha-256'
ssl = on
ssl_cert_file = '${CERTS}/server.crt'
ssl_key_file = '${CERTS}/server.key'
ssl_min_protocol_version = 'TLSv1.2'
max_connections = 100
shared_buffers = '512MB'
effective_cache_size = '4GB'
work_mem = '8MB'
maintenance_work_mem = '128MB'
random_page_cost = 1.1
effective_io_concurrency = 200
wal_level = replica
max_wal_size = '1GB'
checkpoint_completion_target = 0.9
fsync = on
synchronous_commit = on
full_page_writes = on
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.track = 'all'
log_connections = on
log_disconnections = on
log_line_prefix = '%m [%p] %u@%d %r '
log_min_duration_statement = 200
statement_timeout = 30000
lock_timeout = 5000
idle_in_transaction_session_timeout = 15000
# END COREZERO_15A1_MANAGED
EOF

  mv "${tmp_conf}" "${conf}"
  chmod 600 "${conf}"
}

write_pg_auth_conf() {
  local os_user
  os_user="$(id -un)"

  cat > "${PGDATA}/pg_ident.conf" <<EOF
# CORE_ZERO 15A.1 - Mapeamento local seguro via peer
local_admin     ${os_user}     ${CZ_15A1_SUPERUSER}
EOF

  cat > "${PGDATA}/pg_hba.conf" <<EOF
# CORE_ZERO 15A.1 - Controle restritivo (zero trust, zero 0.0.0.0/0, zero TCP sem TLS)
local   all             ${CZ_15A1_SUPERUSER}                    peer map=local_admin
local   all             all                                     scram-sha-256
hostssl all             all             127.0.0.1/32            scram-sha-256
EOF

  chmod 600 "${PGDATA}/pg_ident.conf" "${PGDATA}/pg_hba.conf"
}

ensure_database_and_extensions() {
  local db_exists
  db_exists="$(psql_local_admin postgres -At -v cz_db="${CZ_15A1_PGDB}" <<'SQL'
SELECT 1 FROM pg_database WHERE datname = :'cz_db';
SQL
)"
  if [[ "${db_exists}" != "1" ]]; then
    psql_local_admin postgres -q -c "CREATE DATABASE \"${CZ_15A1_PGDB}\" ENCODING 'UTF8';" >/dev/null
  fi

  psql_local_admin postgres -q -c "REVOKE ALL ON DATABASE \"${CZ_15A1_PGDB}\" FROM PUBLIC;" >/dev/null
  psql_local_admin "${CZ_15A1_PGDB}" -q <<'SQL' >/dev/null
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SQL
}

main() {
  ensure_dirs
  load_instance
  ensure_secrets
  ensure_tls_certs

  if [[ ! -f "${PGDATA}/PG_VERSION" ]]; then
    pg_exec initdb -D "${PGDATA}" -U "${CZ_15A1_SUPERUSER}" \
      --encoding=UTF8 --locale=C.UTF-8 \
      --auth-local=peer --auth-host=scram-sha-256 >/dev/null
    write_pg_auth_conf
    write_managed_pg_conf
  fi

  if ! is_pg_running; then
    if is_port_in_use "${CZ_15A1_PGPORT}"; then
      echo "ERRO: porta ${CZ_15A1_PGPORT} em uso antes de iniciar a instância 15A.1." >&2
      exit 1
    fi
    pg_exec pg_ctl -D "${PGDATA}" -l "${LOGS}/postgres.log" -w start >/dev/null
  fi

  ensure_database_and_extensions
  sync_cz_fc_roles

  echo "PG 15A.1 ativo em ${CZ_15A1_PGHOST}:${CZ_15A1_PGPORT}/${CZ_15A1_PGDB} (TLS verify-full pronto)"
}

main "$@"
