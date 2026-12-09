#!/usr/bin/env bash
# Biblioteca compartilhada para ciclo de vida operacional da instância PostgreSQL 15A.1.

if [[ -n "${CZ_DB_COMMON_LOADED:-}" ]]; then
  return 0
fi
CZ_DB_COMMON_LOADED=1

T1_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PG15_DIR="${CZ_15A1_DIR:-${T1_ROOT}/.runtime-nextgen/pgdata-15a1}"
PGDATA="${PG15_DIR}/pgdata"
SOCK="${PG15_DIR}/sock"
CERTS="${PG15_DIR}/certs"
LOGS="${PG15_DIR}/logs"
BACKUPS="${PG15_DIR}/backups"
REPORTS="${PG15_DIR}/reports"
ARCHIVE_WAL="${PG15_DIR}/archive_wal"

INSTANCE_FILE="${PG15_DIR}/instance.env"
SECRETS_FILE="${PG15_DIR}/secrets.env"

FORBIDDEN_PORTS=(5432 5433 5435 5436 5437 6379 6380 8080 8180 8181 3000 3001 3002)

export T1_ROOT PG15_DIR PGDATA SOCK CERTS LOGS BACKUPS REPORTS ARCHIVE_WAL INSTANCE_FILE SECRETS_FILE

ensure_dirs() {
  mkdir -p "${PG15_DIR}" "${PGDATA}" "${SOCK}" "${CERTS}" "${LOGS}" "${BACKUPS}" "${REPORTS}" "${ARCHIVE_WAL}"
  chmod 700 "${PG15_DIR}" "${PGDATA}" "${SOCK}" "${CERTS}"
}

validate_loopback_host() {
  local host="${1:-}"
  if [[ "${host}" != "127.0.0.1" ]]; then
    echo "ERRO: host '${host}' rejeitado; apenas 127.0.0.1 é permitido." >&2
    return 1
  fi
}

is_forbidden_port() {
  local port="$1"
  local p
  for p in "${FORBIDDEN_PORTS[@]}"; do
    if [[ "${port}" == "${p}" ]]; then
      return 0
    fi
  done
  return 1
}

validate_port_value() {
  local port="$1"
  if [[ ! "${port}" =~ ^[0-9]+$ ]] || (( port < 1024 || port > 65535 )); then
    echo "ERRO: porta inválida '${port}'; esperado inteiro entre 1024 e 65535." >&2
    return 1
  fi
  if is_forbidden_port "${port}"; then
    echo "ERRO: porta ${port} é protegida e proibida para a instância 15A.1." >&2
    return 1
  fi
}

is_port_in_use() {
  local port="$1"
  ss -ltnH "sport = :${port}" 2>/dev/null | grep -q .
}

select_free_port() {
  local preferred="$1"
  validate_port_value "${preferred}"
  if ! is_port_in_use "${preferred}"; then
    printf '%s\n' "${preferred}"
    return 0
  fi

  local candidate
  for candidate in $(seq 5438 5499); do
    if is_forbidden_port "${candidate}"; then
      continue
    fi
    if ! is_port_in_use "${candidate}"; then
      printf '%s\n' "${candidate}"
      return 0
    fi
  done

  echo "ERRO: nenhuma porta livre encontrada na faixa 5438..5499." >&2
  return 1
}

load_instance() {
  ensure_dirs

  if [[ -n "${CZ_15A1_PGHOST:-}" ]]; then
    validate_loopback_host "${CZ_15A1_PGHOST}"
  fi
  if [[ -n "${CZ_15A1_PGPORT:-}" ]]; then
    validate_port_value "${CZ_15A1_PGPORT}"
  fi

  if [[ -f "${INSTANCE_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "${INSTANCE_FILE}"
    set +a
    validate_loopback_host "${CZ_15A1_PGHOST:-}"
    validate_port_value "${CZ_15A1_PGPORT:-}"
    if [[ -z "${CZ_15A1_PGDB:-}" || -z "${CZ_15A1_SUPERUSER:-}" ]]; then
      echo "ERRO: ${INSTANCE_FILE} incompleto (CZ_15A1_PGDB/CZ_15A1_SUPERUSER ausente)." >&2
      return 1
    fi
  else
    local host="${CZ_15A1_PGHOST:-127.0.0.1}"
    validate_loopback_host "${host}"
    local db="${CZ_15A1_PGDB:-corezero_15a1}"
    local superuser="${CZ_15A1_SUPERUSER:-postgres}"
    local chosen_port
    chosen_port="$(select_free_port "${CZ_15A1_PGPORT:-5438}")"

    (
      umask 077
      cat > "${INSTANCE_FILE}" <<EOF
CZ_15A1_PGHOST=${host}
CZ_15A1_PGPORT=${chosen_port}
CZ_15A1_PGDB=${db}
CZ_15A1_SUPERUSER=${superuser}
EOF
    )
    chmod 600 "${INSTANCE_FILE}"

    CZ_15A1_PGHOST="${host}"
    CZ_15A1_PGPORT="${chosen_port}"
    CZ_15A1_PGDB="${db}"
    CZ_15A1_SUPERUSER="${superuser}"
  fi

  export CZ_15A1_PGHOST CZ_15A1_PGPORT CZ_15A1_PGDB CZ_15A1_SUPERUSER
}

ensure_secrets() {
  ensure_dirs
  local required_keys=(
    CZ_PG_MIGRATOR_PASS
    CZ_PG_RUNTIME_PASS
    CZ_PG_AUDITOR_PASS
    CZ_PG_RECONCILER_PASS
    CZ_PG_READONLY_PASS
    CZ_PG_BACKUP_PASS
    CZ_PG_MONITOR_PASS
    CZ_PG_ADMIN_API_KEY
    CZ_PG_CLIENT_API_KEY
  )

  (
    umask 077
    if [[ ! -f "${SECRETS_FILE}" ]]; then
      : > "${SECRETS_FILE}"
    fi
    chmod 600 "${SECRETS_FILE}"

    set -a
    # shellcheck disable=SC1090
    source "${SECRETS_FILE}"
    set +a

    local key val
    for key in "${required_keys[@]}"; do
      if [[ -z "${!key:-}" || "${!key:-}" == cz-fc-*-local-scram ]]; then
        val="$(openssl rand -hex 24)"
        printf '%s=%s\n' "${key}" "${val}" >> "${SECRETS_FILE}"
      fi
    done
  )

  chmod 600 "${SECRETS_FILE}"
  set -a
  # shellcheck disable=SC1090
  source "${SECRETS_FILE}"
  set +a
}

ensure_tls_certs() {
  ensure_dirs

  if [[ ! -s "${CERTS}/ca.key" || ! -s "${CERTS}/ca.crt" ]]; then
    (
      umask 077
      openssl genrsa -out "${CERTS}/ca.key" 2048 2>/dev/null
    )
    chmod 600 "${CERTS}/ca.key"
    openssl req -x509 -new -nodes \
      -key "${CERTS}/ca.key" \
      -sha256 -days 3650 \
      -subj "/CN=CORE_ZERO_15A1_CA/O=CORE_ZERO" \
      -addext "basicConstraints=critical,CA:TRUE" \
      -addext "keyUsage=critical,keyCertSign,cRLSign" \
      -out "${CERTS}/ca.crt" 2>/dev/null
    chmod 644 "${CERTS}/ca.crt"
  fi

  if [[ ! -s "${CERTS}/server.key" || ! -s "${CERTS}/server.crt" ]]; then
    local ext_file="${CERTS}/.server.ext.tmp"
    local csr_file="${CERTS}/.server.csr.tmp"
    (
      umask 077
      openssl genrsa -out "${CERTS}/server.key" 2048 2>/dev/null
      cat > "${ext_file}" <<'EOF'
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:127.0.0.1,DNS:localhost
EOF
    )
    chmod 600 "${CERTS}/server.key"
    openssl req -new \
      -key "${CERTS}/server.key" \
      -subj "/CN=localhost/O=CORE_ZERO_15A1" \
      -out "${csr_file}" 2>/dev/null
    openssl x509 -req \
      -in "${csr_file}" \
      -CA "${CERTS}/ca.crt" \
      -CAkey "${CERTS}/ca.key" \
      -CAcreateserial \
      -out "${CERTS}/server.crt" \
      -days 365 -sha256 \
      -extfile "${ext_file}" 2>/dev/null
    chmod 644 "${CERTS}/server.crt"
    rm -f "${csr_file}" "${ext_file}" "${CERTS}/ca.srl"
  fi
}

pg_exec() {
  (cd "${T1_ROOT}" && mise exec -- "$@")
}

is_pg_running() {
  [[ -f "${PGDATA}/PG_VERSION" ]] && pg_exec pg_ctl -D "${PGDATA}" status >/dev/null 2>&1
}

psql_local_admin() {
  local db="$1"
  shift
  pg_exec psql -h "${SOCK}" -p "${CZ_15A1_PGPORT}" -U "${CZ_15A1_SUPERUSER}" -d "${db}" -v ON_ERROR_STOP=1 "$@"
}

psql_tls_role() {
  local role="$1"
  local pass="$2"
  local db="$3"
  shift 3
  (
    export PGPASSWORD="${pass}"
    export PGSSLMODE="verify-full"
    export PGSSLROOTCERT="${CERTS}/ca.crt"
    pg_exec psql -h "${CZ_15A1_PGHOST}" -p "${CZ_15A1_PGPORT}" -U "${role}" -d "${db}" -v ON_ERROR_STOP=1 "$@"
  )
}

build_role_dsn() {
  local role="$1"
  local pass="$2"
  local db="$3"
  printf 'postgres://%s:%s@%s:%s/%s?sslmode=verify-full' \
    "${role}" "${pass}" "${CZ_15A1_PGHOST}" "${CZ_15A1_PGPORT}" "${db}"
}

sync_cz_fc_roles() {
  psql_local_admin "${CZ_15A1_PGDB}" -q -o /dev/null \
    -v cz_db="${CZ_15A1_PGDB}" \
    -v cz_migrator_pass="${CZ_PG_MIGRATOR_PASS}" \
    -v cz_runtime_pass="${CZ_PG_RUNTIME_PASS}" \
    -v cz_auditor_pass="${CZ_PG_AUDITOR_PASS}" \
    -v cz_reconciler_pass="${CZ_PG_RECONCILER_PASS}" \
    -v cz_readonly_pass="${CZ_PG_READONLY_PASS}" \
    -v cz_backup_pass="${CZ_PG_BACKUP_PASS}" \
    -v cz_monitor_pass="${CZ_PG_MONITOR_PASS}" <<'SQL'
SET client_min_messages = warning;
SELECT set_config('cz.db', :'cz_db', false);
SELECT set_config('cz.migrator_pass', :'cz_migrator_pass', false);
SELECT set_config('cz.runtime_pass', :'cz_runtime_pass', false);
SELECT set_config('cz.auditor_pass', :'cz_auditor_pass', false);
SELECT set_config('cz.reconciler_pass', :'cz_reconciler_pass', false);
SELECT set_config('cz.readonly_pass', :'cz_readonly_pass', false);
SELECT set_config('cz.backup_pass', :'cz_backup_pass', false);
SELECT set_config('cz.monitor_pass', :'cz_monitor_pass', false);

DO $$
DECLARE
    v_db TEXT := current_setting('cz.db');
    v_role TEXT;
    v_pass TEXT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
        CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;

    FOR v_role, v_pass IN
        VALUES
            ('cz_fc_migrator',   current_setting('cz.migrator_pass')),
            ('cz_fc_runtime',    current_setting('cz.runtime_pass')),
            ('cz_fc_auditor',    current_setting('cz.auditor_pass')),
            ('cz_fc_reconciler', current_setting('cz.reconciler_pass')),
            ('cz_fc_readonly',   current_setting('cz.readonly_pass')),
            ('cz_fc_backup',     current_setting('cz.backup_pass')),
            ('cz_fc_monitor',    current_setting('cz.monitor_pass'))
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
            EXECUTE format(
                'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
                v_role, v_pass
            );
        ELSE
            EXECUTE format('ALTER ROLE %I WITH PASSWORD %L', v_role, v_pass);
        END IF;

        EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', v_db, v_role);
    END LOOP;

    ALTER ROLE cz_fc_migrator INHERIT;
    EXECUTE 'GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE, SET TRUE';
    EXECUTE format('GRANT CREATE ON DATABASE %I TO cz_fc_migrator', v_db);
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_migrator WITH GRANT OPTION';
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_owner WITH GRANT OPTION';

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_monitor') THEN
        EXECUTE 'GRANT pg_monitor TO cz_fc_monitor';
    END IF;
END
$$;
SQL
}
