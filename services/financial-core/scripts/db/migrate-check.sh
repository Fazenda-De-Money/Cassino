#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

lint_sql_file() {
  local file="$1"
  awk -v fname="${file}" '
  {
    line = $0
    sub(/--.*/, "", line)
    buf = buf " " line
  }
  END {
    while (match(buf, /\/\*/)) {
      pre = substr(buf, 1, RSTART - 1)
      rem = substr(buf, RSTART + 2)
      end_idx = index(rem, "*/")
      if (end_idx == 0) {
        buf = pre
        break
      }
      buf = pre " " substr(rem, end_idx + 2)
    }

    norm = tolower(buf)
    gsub(/[[:space:]]+/, " ", norm)
    err = 0

    if (norm ~ /using *\( *true *\)/) {
      printf "LINT ERRO (%s): política USING (true) proibida.\n", fname > "/dev/stderr"
      err = 1
    }
    if (norm ~ /with check *\( *true *\)/) {
      printf "LINT ERRO (%s): política WITH CHECK (true) proibida.\n", fname > "/dev/stderr"
      err = 1
    }
    if (norm ~ /(^|[^a-z0-9_])truncate([^a-z0-9_]|$)/) {
      printf "LINT ERRO (%s): comando TRUNCATE proibido em migration.\n", fname > "/dev/stderr"
      err = 1
    }
    if (norm ~ /(^|[^a-z0-9_])trust([^a-z0-9_]|$)/) {
      printf "LINT ERRO (%s): diretiva TRUST proibida.\n", fname > "/dev/stderr"
      err = 1
    }

    rest = norm
    while (match(rest, /security +definer/)) {
      prefix = substr(rest, 1, RSTART - 1)
      suffix = substr(rest, RSTART + RLENGTH)

      n = split(prefix, parts, /(;|create +(or +replace +)?function )/)
      head = parts[n]
      tail = suffix
      if (match(tail, /(;|\$[^$]*\$)/)) {
        tail = substr(tail, 1, RSTART - 1)
      }
      ctx = head " " tail
      if (ctx !~ /set +search_path *= *\x27\x27/) {
        printf "LINT ERRO (%s): SECURITY DEFINER sem SET search_path = \x27\x27.\n", fname > "/dev/stderr"
        err = 1
      }
      rest = suffix
    }

    exit err
  }' "${file}"
}

lint_all_migrations() {
  local count=0
  local f
  for f in "${T1_ROOT}"/migrations/*.up.sql; do
    [[ -f "${f}" ]] || continue
    lint_sql_file "${f}"
    count=$((count + 1))
  done
  if (( count == 0 )); then
    echo "ERRO lint: nenhuma migration *.up.sql encontrada em ${T1_ROOT}/migrations." >&2
    exit 1
  fi
  echo "SQL lint OK (${count} arquivos *.up.sql verificados)"
}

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
  local strict_clean=0
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --strict-clean) strict_clean=1 ;;
      *)
        echo "Uso: $0 [--strict-clean]" >&2
        exit 2
        ;;
    esac
    shift
  done

  lint_all_migrations

  ensure_dirs
  load_instance
  ensure_secrets
  ensure_tls_certs

  if ! is_pg_running; then
    echo "ERRO migrate-check: instância 15A.1 não está ativa; execute scripts/db/start.sh primeiro." >&2
    exit 1
  fi

  local dry_run_out
  dry_run_out="$(run_migrate_cmd "dry-run")"
  printf '%s\n' "${dry_run_out}"

  local pending_count
  pending_count="$(printf '%s\n' "${dry_run_out}" | grep -oE '"count"[[:space:]]*:[[:space:]]*[0-9]+' | head -n 1 | grep -oE '[0-9]+' || echo "0")"

  run_migrate_cmd "check"

  if (( strict_clean == 1 && pending_count > 0 )); then
    echo "ERRO migrate-check (--strict-clean): ${pending_count} migration(s) pendente(s)." >&2
    exit 1
  fi
}

main "$@"
