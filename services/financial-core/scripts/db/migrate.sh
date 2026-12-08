#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

run_migrate_cmd() {
  local action="$1"
  (
    export MIGRATION_DATABASE_URL
    MIGRATION_DATABASE_URL="$(build_role_dsn "cz_fc_migrator" "${CZ_PG_MIGRATOR_PASS}" "${CZ_15A1_PGDB}")"
    export DB_SSL_ROOT_CERT="${CERTS}/ca.crt"
    export CORE_ZERO_REQUIRE_TLS="true"
    export CORE_ZERO_FORBID_POSTGRES_ROLE="true"
    cd "${T1_ROOT}"
    mise exec -- go run ./cmd/migrate -action="${action}" -allow-admin-role=false
  )
}

main() {
  ensure_dirs
  load_instance
  ensure_secrets
  ensure_tls_certs

  if ! is_pg_running; then
    echo "ERRO migrate: instância 15A.1 não está ativa; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  sync_cz_fc_roles
  run_migrate_cmd "apply"
  sync_cz_fc_roles
  run_migrate_cmd "check"
}

main "$@"
