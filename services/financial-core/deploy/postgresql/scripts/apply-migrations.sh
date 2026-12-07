#!/usr/bin/env bash
set -euo pipefail

PKG_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGRATIONS_DIR="${MIGRATIONS_DIR:-}"
if [[ -z "${MIGRATIONS_DIR}" ]]; then
  if [[ -d "${PKG_ROOT}/migrations" ]]; then
    MIGRATIONS_DIR="${PKG_ROOT}/migrations"
  else
    MIGRATIONS_DIR="$(cd "${PKG_ROOT}/../.." && pwd)/migrations"
  fi
fi

PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"
PGDATABASE="${PGDATABASE:-corezero}"
MIGRATOR_USER="${MIGRATOR_USER:-cz_fc_migrator}"
MIGRATOR_PASSWORD="${MIGRATOR_PASSWORD:-${CZ_PG_MIGRATOR_PASS:-${PGPASSWORD:-}}}"
PGSSLMODE="${PGSSLMODE:-verify-full}"
PGSSLROOTCERT="${PGSSLROOTCERT:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) PGHOST="$2"; shift 2 ;;
    --port) PGPORT="$2"; shift 2 ;;
    --database|--db) PGDATABASE="$2"; shift 2 ;;
    --user) MIGRATOR_USER="$2"; shift 2 ;;
    --sslmode) PGSSLMODE="$2"; shift 2 ;;
    --sslrootcert) PGSSLROOTCERT="$2"; shift 2 ;;
    --migrations-dir) MIGRATIONS_DIR="$2"; shift 2 ;;
    *) echo "ERRO apply-migrations: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

case "${MIGRATOR_USER}" in
  postgres|supabase_admin|service_role)
    echo "ERRO apply-migrations: role privilegiada '${MIGRATOR_USER}' proibida para aplicar migrations." >&2
    exit 1
    ;;
esac

if [[ -z "${MIGRATOR_PASSWORD}" ]]; then
  echo "ERRO apply-migrations: MIGRATOR_PASSWORD / CZ_PG_MIGRATOR_PASS nao informada." >&2
  exit 1
fi
[[ -d "${MIGRATIONS_DIR}" ]] || { echo "ERRO apply-migrations: diretorio nao encontrado: ${MIGRATIONS_DIR}" >&2; exit 1; }

run_psql() {
  local -a ssl_env=("PGPASSWORD=${MIGRATOR_PASSWORD}" "PGSSLMODE=${PGSSLMODE}")
  [[ -n "${PGSSLROOTCERT}" ]] && ssl_env+=("PGSSLROOTCERT=${PGSSLROOTCERT}")
  if command -v psql >/dev/null 2>&1 && psql --version >/dev/null 2>&1; then
    env "${ssl_env[@]}" psql -h "${PGHOST}" -p "${PGPORT}" -U "${MIGRATOR_USER}" -d "${PGDATABASE}" -v ON_ERROR_STOP=1 "$@"
  elif command -v mise >/dev/null 2>&1; then
    env "${ssl_env[@]}" mise exec -- psql -h "${PGHOST}" -p "${PGPORT}" -U "${MIGRATOR_USER}" -d "${PGDATABASE}" -v ON_ERROR_STOP=1 "$@"
  else
    echo "ERRO apply-migrations: psql nao encontrado." >&2
    return 1
  fi
}

run_psql -q <<'SQL' >/dev/null
BEGIN;
SELECT pg_advisory_xact_lock(9001001001);
CREATE TABLE IF NOT EXISTS public.schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum_sha256 TEXT NOT NULL DEFAULT '';
ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS execution_ms BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS applied_by TEXT NOT NULL DEFAULT '';
COMMIT;
SQL

shopt -s nullglob
mig_files=("${MIGRATIONS_DIR}"/*.up.sql)
shopt -u nullglob
if (( ${#mig_files[@]} == 0 )); then
  echo "ERRO apply-migrations: nenhum arquivo *.up.sql em ${MIGRATIONS_DIR}." >&2
  exit 1
fi
IFS=$'\n' read -r -d '' -a mig_files < <(printf '%s\n' "${mig_files[@]}" | sort && printf '\0') || true

applied=0
skipped=0
for f in "${mig_files[@]}"; do
  ver="$(basename "${f}")"
  sha="$(sha256sum "${f}" | awk '{print $1}')"
  existing="$(run_psql -At -v v="${ver}" -c "SELECT COALESCE(checksum_sha256, '') FROM public.schema_migrations WHERE version = :'v';" | head -n 1 || true)"
  row_cnt="$(run_psql -At -v v="${ver}" -c "SELECT count(*) FROM public.schema_migrations WHERE version = :'v';")"

  if [[ "${row_cnt}" == "1" ]]; then
    if [[ -z "${existing}" ]]; then
      run_psql -q -v v="${ver}" -v s="${sha}" -c "UPDATE public.schema_migrations SET checksum_sha256 = :'s' WHERE version = :'v' AND checksum_sha256 = '';" >/dev/null
    elif [[ "${existing}" != "${sha}" ]]; then
      echo "ERRO apply-migrations: drift de checksum em '${ver}' (esperado=${sha}, banco=${existing})." >&2
      exit 1
    fi
    skipped=$(( skipped + 1 ))
    continue
  fi

  t0="$(python3 -c 'import time; print(int(time.time()*1000))')"
  {
    echo "\\set ON_ERROR_STOP 1"
    echo "BEGIN;"
    echo "SELECT pg_advisory_xact_lock(9001001001);"
    cat "${f}"
    echo ""
    t1_expr="0"
    echo "INSERT INTO public.schema_migrations (version, checksum_sha256, execution_ms, applied_by) VALUES ('${ver}', '${sha}', ${t1_expr}, current_user);"
    echo "COMMIT;"
  } | run_psql -q >/dev/null
  t1="$(python3 -c 'import time; print(int(time.time()*1000))')"
  dur=$(( t1 - t0 ))
  run_psql -q -v v="${ver}" -v d="${dur}" -c "UPDATE public.schema_migrations SET execution_ms = :'d'::bigint WHERE version = :'v';" >/dev/null
  applied=$(( applied + 1 ))
done

echo "MIGRATIONS OK: APPLIED=${applied} SKIPPED=${skipped} TOTAL=${#mig_files[@]}"
