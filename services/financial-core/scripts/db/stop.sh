#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

main() {
  if [[ ! -f "${PGDATA}/PG_VERSION" ]]; then
    echo "PG 15A.1 já está parado (instância não inicializada)"
    return 0
  fi

  if is_pg_running; then
    pg_exec pg_ctl -D "${PGDATA}" -m fast -w stop >/dev/null
    echo "PG 15A.1 parado"
  else
    echo "PG 15A.1 já está parado"
  fi
}

main "$@"
