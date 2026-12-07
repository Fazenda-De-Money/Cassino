#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

assert_setting() {
  local name="$1"
  local expected="$2"
  local actual
  actual="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "SELECT current_setting('${name}');")"
  if [[ "${actual}" != "${expected}" ]]; then
    echo "ERRO health: ${name}='${actual}' (esperado '${expected}')" >&2
    exit 1
  fi
}

main() {
  if [[ ! -f "${INSTANCE_FILE}" ]]; then
    echo "ERRO health: ${INSTANCE_FILE} ausente; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi
  if [[ ! -f "${SECRETS_FILE}" ]]; then
    echo "ERRO health: ${SECRETS_FILE} ausente; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi
  if [[ ! -s "${CERTS}/ca.crt" ]]; then
    echo "ERRO health: certificado CA ${CERTS}/ca.crt ausente." >&2
    exit 1
  fi

  load_instance
  set -a
  # shellcheck disable=SC1090
  source "${SECRETS_FILE}"
  set +a

  if [[ -z "${CZ_PG_RUNTIME_PASS:-}" || -z "${CZ_PG_MONITOR_PASS:-}" ]]; then
    echo "ERRO health: senhas de cz_fc_runtime/cz_fc_monitor ausentes em ${SECRETS_FILE}." >&2
    exit 1
  fi

  pg_exec pg_isready -h "${CZ_15A1_PGHOST}" -p "${CZ_15A1_PGPORT}" -d "${CZ_15A1_PGDB}" -q
  pg_exec pg_isready -h "${SOCK}" -p "${CZ_15A1_PGPORT}" -d "${CZ_15A1_PGDB}" -q

  assert_setting "listen_addresses" "127.0.0.1"
  assert_setting "ssl" "on"
  assert_setting "fsync" "on"
  assert_setting "synchronous_commit" "on"
  assert_setting "full_page_writes" "on"
  assert_setting "password_encryption" "scram-sha-256"

  local preload
  preload="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "SELECT current_setting('shared_preload_libraries');")"
  if [[ "${preload}" != *"pg_stat_statements"* ]]; then
    echo "ERRO health: pg_stat_statements ausente de shared_preload_libraries ('${preload}')" >&2
    exit 1
  fi

  local ext_ok
  ext_ok="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "SELECT count(*) FROM pg_extension WHERE extname = 'pg_stat_statements';")"
  if [[ "${ext_ok}" != "1" ]]; then
    echo "ERRO health: extensão pg_stat_statements não instalada em ${CZ_15A1_PGDB}." >&2
    exit 1
  fi

  local runtime_tls
  runtime_tls="$(psql_tls_role "cz_fc_runtime" "${CZ_PG_RUNTIME_PASS}" "${CZ_15A1_PGDB}" -At -c \
    "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();")"
  if [[ "${runtime_tls}" != "cz_fc_runtime|true" ]]; then
    echo "ERRO health: conexão TLS verify-full com cz_fc_runtime falhou ('${runtime_tls}')." >&2
    exit 1
  fi

  local monitor_tls
  monitor_tls="$(psql_tls_role "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "${CZ_15A1_PGDB}" -At -c \
    "SELECT current_user || '|' || ssl::text || '|' || (SELECT count(*) >= 0 FROM pg_stat_statements)::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();")"
  if [[ "${monitor_tls}" != "cz_fc_monitor|true|true" ]]; then
    echo "ERRO health: conexão TLS verify-full + pg_stat_statements com cz_fc_monitor falhou ('${monitor_tls}')." >&2
    exit 1
  fi

  echo "HEALTH OK (${CZ_15A1_PGHOST}:${CZ_15A1_PGPORT}/${CZ_15A1_PGDB}: TLS verify-full, durabilidade, SCRAM-SHA-256, pg_stat_statements, cz_fc_runtime, cz_fc_monitor)"
}

main "$@"
