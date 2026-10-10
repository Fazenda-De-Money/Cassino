#!/usr/bin/env bash
set -euo pipefail

# Instalador e validador automatizado do pacote PostgreSQL T1 (15A.1 / futuro 15A.3)
# Modos: --mode=local-disposable (padrao, PG 17.12 efemero) | --mode=target-dsn (BOOTSTRAP_ADMIN_DSN)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MODE="local-disposable"
PACKAGE_PATH=""
T1_DIR="${CORE_ZERO_T1_DIR:-${ROOT_DIR}/../core-zero-t01-nextgen}"
TARGET_DSN="${BOOTSTRAP_ADMIN_DSN:-}"
TARGET_DB="${CZ_PG_DB:-corezero_staging}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode=*) MODE="${1#*=}" ;;
    --package=*) PACKAGE_PATH="${1#*=}" ;;
    --t1-dir=*) T1_DIR="${1#*=}" ;;
    *) echo "argumento desconhecido: $1" >&2; exit 2 ;;
  esac
  shift
done

pg_bin() { (cd "${ROOT_DIR}" && mise x conda:postgresql@17.12 -- "$@"); }
free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()'; }
rand_pass() { openssl rand -hex 20; }

WORKDIR="$(mktemp -d /tmp/cz-16b-pg-XXXXXX)"
chmod 700 "${WORKDIR}"
PG1_DATA="${WORKDIR}/pg1"; PG1_SOCK="${WORKDIR}/sock1"; PG1_CERTS="${WORKDIR}/certs1"
PG2_DATA="${WORKDIR}/pg2"; PG2_SOCK="${WORKDIR}/sock2"; PG2_CERTS="${WORKDIR}/certs2"
BAK_DIR="${WORKDIR}/backups"; PKG_DIR="${WORKDIR}/pkg"
mkdir -p "${PG1_DATA}" "${PG1_SOCK}" "${PG1_CERTS}" "${PG2_DATA}" "${PG2_SOCK}" "${PG2_CERTS}" "${BAK_DIR}" "${PKG_DIR}"

cleanup() {
  set +e
  [[ -f "${PG1_DATA}/postmaster.pid" ]] && pg_bin pg_ctl -D "${PG1_DATA}" -m immediate stop >/dev/null 2>&1
  [[ -f "${PG2_DATA}/postmaster.pid" ]] && pg_bin pg_ctl -D "${PG2_DATA}" -m immediate stop >/dev/null 2>&1
  rm -rf "${WORKDIR}"
}
trap cleanup EXIT

resolve_sources() {
  IS_15A3_PACKAGE=0
  if [[ -n "${PACKAGE_PATH}" ]]; then
    if [[ -f "${PACKAGE_PATH}" ]]; then
      if [[ -f "${PACKAGE_PATH}.sha256" ]]; then
        (cd "$(dirname "${PACKAGE_PATH}")" && sha256sum -c "$(basename "${PACKAGE_PATH}.sha256")" >/dev/null)
        echo "OK: SHA-256 do tarball 15A.3 verificado ($(basename "${PACKAGE_PATH}"))"
      fi
      tar -xzf "${PACKAGE_PATH}" -C "${PKG_DIR}"
      PKG_ROOT="$(find "${PKG_DIR}" -maxdepth 2 -type d -name migrations | head -n1 | xargs -r dirname)"
    elif [[ -d "${PACKAGE_PATH}" ]]; then
      PKG_ROOT="${PACKAGE_PATH}"
    else
      echo "ERRO: pacote T1 nao encontrado: ${PACKAGE_PATH}" >&2; exit 1
    fi
    if [[ -f "${PKG_ROOT}/checksums.sha256" ]]; then
      (cd "${PKG_ROOT}" && sha256sum -c checksums.sha256 >/dev/null)
      echo "OK: checksums.sha256 do pacote T1 15A.3 verificados"
    elif [[ -f "${PKG_ROOT}/SHA256SUMS" ]]; then
      (cd "${PKG_ROOT}" && sha256sum -c SHA256SUMS >/dev/null)
      echo "OK: checksums SHA256SUMS do pacote T1 verificados"
    fi
  else
    [[ -d "${T1_DIR}/migrations" ]] || { echo "ERRO: migrations T1 ausentes em ${T1_DIR}" >&2; exit 1; }
    PKG_ROOT="${T1_DIR}"
    echo "INFO: usando migrations e scripts T1 15A.1 em modo somente leitura (${PKG_ROOT})"
  fi
  MIG_DIR="${PKG_ROOT}/migrations"
  if [[ -f "${PKG_ROOT}/bootstrap/01-roles-bootstrap.sql" && -x "${PKG_ROOT}/scripts/apply-migrations.sh" ]]; then
    IS_15A3_PACKAGE=1
    SEED_SQL="${PKG_ROOT}/fixtures/synthetic-fixtures.sql"
    AUDIT_SQL="${PKG_ROOT}/security/security-audit.sql"
  else
    SEED_SQL="${PKG_ROOT}/scripts/db/seed-synthetic.sql"
    AUDIT_SQL="${PKG_ROOT}/scripts/db/security-audit.sql"
  fi
}

gen_certs() {
  local dir="$1" cn="$2"
  openssl genrsa -out "${dir}/ca.key" 2048 >/dev/null 2>&1
  openssl req -x509 -new -nodes -key "${dir}/ca.key" -sha256 -days 7 \
    -subj "/CN=${cn}-CA" -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign" \
    -out "${dir}/ca.crt" >/dev/null 2>&1
  openssl genrsa -out "${dir}/server.key" 2048 >/dev/null 2>&1
  chmod 600 "${dir}/ca.key" "${dir}/server.key"
  cat > "${dir}/ext.cnf" <<'EOF'
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:127.0.0.1,DNS:localhost
EOF
  openssl req -new -key "${dir}/server.key" -subj "/CN=localhost" -out "${dir}/srv.csr" >/dev/null 2>&1
  openssl x509 -req -in "${dir}/srv.csr" -CA "${dir}/ca.crt" -CAkey "${dir}/ca.key" -CAcreateserial \
    -out "${dir}/server.crt" -days 7 -sha256 -extfile "${dir}/ext.cnf" >/dev/null 2>&1
  chmod 644 "${dir}/ca.crt" "${dir}/server.crt"
}

init_cluster() {
  local data="$1" sock="$2" certs="$3" port="$4"
  gen_certs "${certs}" "CORE_ZERO_TEST"
  printf '%s\n' "${P_ADM}" > "${certs}/pgpass.txt"
  chmod 600 "${certs}/pgpass.txt"
  pg_bin initdb -D "${data}" -U postgres --auth=scram-sha-256 --pwfile="${certs}/pgpass.txt" --encoding=UTF8 --locale=C.UTF-8 >/dev/null 2>&1
  rm -f "${certs}/pgpass.txt"
  cat >> "${data}/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = ${port}
unix_socket_directories = '${sock}'
ssl = on
ssl_cert_file = '${certs}/server.crt'
ssl_key_file = '${certs}/server.key'
password_encryption = 'scram-sha-256'
shared_preload_libraries = 'pg_stat_statements'
timezone = 'UTC'
max_connections = 50
EOF
  cat > "${data}/pg_hba.conf" <<'EOF'
local   all             postgres                                scram-sha-256
hostssl all             all             127.0.0.1/32            scram-sha-256
hostssl all             all             ::1/128                 scram-sha-256
EOF
  pg_bin pg_ctl -D "${data}" -l "${data}/pg.log" -o "-k ${sock}" -w start >/dev/null
}

psql_adm() {
  local sock="$1" port="$2" db="$3"
  shift 3
  PGPASSWORD="${P_ADM}" pg_bin psql -h "${sock}" -p "${port}" -U postgres -d "${db}" -v ON_ERROR_STOP=1 "$@"
}

provision_roles() {
  local sock="$1" port="$2" db="$3" dsn="$4"
  if [[ -n "${dsn}" ]]; then
    pg_bin psql "${dsn}" -X -q -o /dev/null -v ON_ERROR_STOP=1 \
      -v cz_db="${db}" \
      -v p_mig="${P_MIG}" -v p_run="${P_RUN}" -v p_aud="${P_AUD}" \
      -v p_rec="${P_REC}" -v p_ro="${P_RO}" -v p_bak="${P_BAK}" -v p_mon="${P_MON}" <<'SQL'
SET client_min_messages = warning;
SELECT set_config('cz.db', :'cz_db', false),
       set_config('cz.p_mig', :'p_mig', false), set_config('cz.p_run', :'p_run', false),
       set_config('cz.p_aud', :'p_aud', false), set_config('cz.p_rec', :'p_rec', false),
       set_config('cz.p_ro', :'p_ro', false),   set_config('cz.p_bak', :'p_bak', false),
       set_config('cz.p_mon', :'p_mon', false);
DO $$
DECLARE v_db TEXT := current_setting('cz.db'); v_r TEXT; v_p TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
    CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  FOR v_r, v_p IN VALUES
    ('cz_fc_migrator', current_setting('cz.p_mig')), ('cz_fc_runtime', current_setting('cz.p_run')),
    ('cz_fc_auditor', current_setting('cz.p_aud')),  ('cz_fc_reconciler', current_setting('cz.p_rec')),
    ('cz_fc_readonly', current_setting('cz.p_ro')),  ('cz_fc_backup', current_setting('cz.p_bak')),
    ('cz_fc_monitor', current_setting('cz.p_mon'))
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_r) THEN
      EXECUTE format('CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L', v_r, v_p);
    ELSE
      EXECUTE format('ALTER ROLE %I WITH PASSWORD %L', v_r, v_p);
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', v_db, v_r);
  END LOOP;
  ALTER ROLE cz_fc_migrator INHERIT;
  EXECUTE 'GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE, SET TRUE';
  EXECUTE format('GRANT CREATE ON DATABASE %I TO cz_fc_migrator', v_db);
  EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_migrator WITH GRANT OPTION';
  EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_owner WITH GRANT OPTION';
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_monitor') THEN
    EXECUTE 'GRANT pg_monitor TO cz_fc_monitor';
  END IF;
END $$;
SQL
    return 0
  fi
  psql_adm "${sock}" "${port}" "${db}" -X -q -o /dev/null \
    -v cz_db="${db}" \
    -v p_mig="${P_MIG}" -v p_run="${P_RUN}" -v p_aud="${P_AUD}" \
    -v p_rec="${P_REC}" -v p_ro="${P_RO}" -v p_bak="${P_BAK}" -v p_mon="${P_MON}" <<'SQL'
SET client_min_messages = warning;
SELECT set_config('cz.db', :'cz_db', false),
       set_config('cz.p_mig', :'p_mig', false), set_config('cz.p_run', :'p_run', false),
       set_config('cz.p_aud', :'p_aud', false), set_config('cz.p_rec', :'p_rec', false),
       set_config('cz.p_ro', :'p_ro', false),   set_config('cz.p_bak', :'p_bak', false),
       set_config('cz.p_mon', :'p_mon', false);
DO $$
DECLARE v_db TEXT := current_setting('cz.db'); v_r TEXT; v_p TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
    CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  FOR v_r, v_p IN VALUES
    ('cz_fc_migrator', current_setting('cz.p_mig')), ('cz_fc_runtime', current_setting('cz.p_run')),
    ('cz_fc_auditor', current_setting('cz.p_aud')),  ('cz_fc_reconciler', current_setting('cz.p_rec')),
    ('cz_fc_readonly', current_setting('cz.p_ro')),  ('cz_fc_backup', current_setting('cz.p_bak')),
    ('cz_fc_monitor', current_setting('cz.p_mon'))
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_r) THEN
      EXECUTE format('CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L', v_r, v_p);
    ELSE
      EXECUTE format('ALTER ROLE %I WITH PASSWORD %L', v_r, v_p);
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', v_db, v_r);
  END LOOP;
  ALTER ROLE cz_fc_migrator INHERIT;
  EXECUTE 'GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE, SET TRUE';
  EXECUTE format('GRANT CREATE ON DATABASE %I TO cz_fc_migrator', v_db);
  EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_migrator WITH GRANT OPTION';
  EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_owner WITH GRANT OPTION';
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_monitor') THEN
    EXECUTE 'GRANT pg_monitor TO cz_fc_monitor';
  END IF;
END $$;
SQL
}

apply_migrations_with_t1() {
  local mig_dsn="$1" ca="$2" port="$3" db="$4"
  if (( IS_15A3_PACKAGE == 1 )); then
    MIGRATOR_PASSWORD="${P_MIG}" pg_bin bash "${PKG_ROOT}/scripts/apply-migrations.sh" \
      --host 127.0.0.1 --port "${port}" --db "${db}" --user cz_fc_migrator \
      --sslmode verify-full --sslrootcert "${ca}" --migrations-dir "${MIG_DIR}"
    return 0
  fi
  export MIGRATION_DATABASE_URL="${mig_dsn}"
  export DB_SSL_ROOT_CERT="${ca}"
  export CORE_ZERO_REQUIRE_TLS="true"
  export CORE_ZERO_FORBID_POSTGRES_ROLE="true"
  (cd "${T1_DIR}" && mise x -- go run ./cmd/migrate -action=apply -allow-admin-role=false >/dev/null)
  (cd "${T1_DIR}" && mise x -- go run ./cmd/migrate -action=check -allow-admin-role=false >/dev/null)
}

verify_rls_roles_and_ab() {
  local port="$1" certs="$2" db="$3"
  local audit_out
  audit_out="$(psql_adm "${PG1_SOCK}" "${port}" "${db}" -At -f "${AUDIT_SQL}")"
  if echo "${audit_out}" | grep -q '|FAIL|'; then
    echo "ERRO security-audit.sql:" >&2
    echo "${audit_out}" | grep '|FAIL|' >&2
    exit 1
  fi
  echo "OK: V01..V10 audit PASS ($(echo "${audit_out}" | grep -c '|PASS|') vetores)"

  # Testes TLS verify-full com roles reais (runtime, auditor, monitor) e isolamento A/B + xact
  PGPASSWORD="${P_RUN}" PGSSLMODE=verify-full PGSSLROOTCERT="${certs}/ca.crt" \
    pg_bin psql -h 127.0.0.1 -p "${port}" -U cz_fc_runtime -d "${db}" -X -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
DO $$
DECLARE v_noctx INT; v_a INT; v_b INT; v_after INT; v_ddl_err TEXT; v_mig_err TEXT; v_super_err TEXT;
BEGIN
  SELECT count(*) INTO v_noctx FROM public.wallets;
  IF v_noctx <> 0 THEN RAISE EXCEPTION 'RLS bypass sem contexto: %', v_noctx; END IF;
  PERFORM fc_sec.set_tx_context('player', 'synth-player-01');
  SELECT count(*) FILTER (WHERE owner_id = 'synth-player-01'),
         count(*) FILTER (WHERE owner_id = 'synth-player-02')
    INTO v_a, v_b FROM public.wallets;
  IF v_a <> 1 OR v_b <> 0 THEN RAISE EXCEPTION 'Isolamento A/B falhou: a=% b=%', v_a, v_b; END IF;
  BEGIN
    CREATE TEMP TABLE t_forbidden_check(x int);
  EXCEPTION WHEN OTHERS THEN v_ddl_err := SQLSTATE; END;
  BEGIN
    EXECUTE 'SELECT count(*) FROM public.schema_migrations';
  EXCEPTION WHEN OTHERS THEN v_mig_err := SQLSTATE; END;
  IF v_mig_err <> '42501' THEN RAISE EXCEPTION 'runtime acessou schema_migrations: %', v_mig_err; END IF;
  BEGIN
    EXECUTE 'SET ROLE postgres';
  EXCEPTION WHEN OTHERS THEN v_super_err := SQLSTATE; END;
  IF v_super_err <> '42501' THEN RAISE EXCEPTION 'runtime assumiu postgres: %', v_super_err; END IF;
END $$;
-- Nova transacao: SET LOCAL deve ter sido limpo
DO $$
DECLARE v_after INT;
BEGIN
  IF pg_catalog.current_setting('app.actor_id', true) IS NOT NULL AND pg_catalog.current_setting('app.actor_id', true) <> '' THEN
    RAISE EXCEPTION 'vazamento de GUC entre transacoes';
  END IF;
  SELECT count(*) INTO v_after FROM public.wallets;
  IF v_after <> 0 THEN RAISE EXCEPTION 'RLS vazou apos COMMIT: %', v_after; END IF;
END $$;
SQL
  echo "OK: isolamento A/B, contexto transacional SET LOCAL e bloqueio schema_migrations/SET ROLE (42501)"

  # Monitor e Auditor negados conforme privilegio minimo
  PGPASSWORD="${P_MON}" PGSSLMODE=verify-full PGSSLROOTCERT="${certs}/ca.crt" \
    pg_bin psql -h 127.0.0.1 -p "${port}" -U cz_fc_monitor -d "${db}" -X -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
DO $$
DECLARE v_err TEXT;
BEGIN
  BEGIN
    PERFORM count(*) FROM public.wallets;
  EXCEPTION WHEN OTHERS THEN v_err := SQLSTATE; END;
  IF v_err <> '42501' THEN RAISE EXCEPTION 'monitor acessou wallets: %', v_err; END IF;
END $$;
SQL
  PGPASSWORD="${P_AUD}" PGSSLMODE=verify-full PGSSLROOTCERT="${certs}/ca.crt" \
    pg_bin psql -h 127.0.0.1 -p "${port}" -U cz_fc_auditor -d "${db}" -X -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
DO $$
DECLARE v_err TEXT;
BEGIN
  PERFORM fc_sec.set_tx_context('auditor', 'audit-check');
  IF (SELECT count(*) FROM public.wallets) < 3 THEN RAISE EXCEPTION 'auditor falhou leitura'; END IF;
  BEGIN
    INSERT INTO public.accounts (id, code, name, account_type, currency, allow_negative, status)
    VALUES ('99999999-0000-4000-8000-000000000001', 'BAD', 'BAD', 'ASSET', 'FCRED', false, 'ACTIVE');
  EXCEPTION WHEN OTHERS THEN v_err := SQLSTATE; END;
  IF v_err <> '42501' THEN RAISE EXCEPTION 'auditor conseguiu INSERT: %', v_err; END IF;
END $$;
SQL
  echo "OK: isolamento cz_fc_monitor e cz_fc_auditor (read-only) verificado"
}

resolve_sources
P_ADM="$(rand_pass)"
P_MIG="$(rand_pass)"; P_RUN="$(rand_pass)"; P_AUD="$(rand_pass)"
P_REC="$(rand_pass)"; P_RO="$(rand_pass)";  P_BAK="$(rand_pass)"; P_MON="$(rand_pass)"

if [[ "${MODE}" == "target-dsn" ]]; then
  [[ -n "${TARGET_DSN}" ]] || { echo "ERRO: defina BOOTSTRAP_ADMIN_DSN para --mode=target-dsn" >&2; exit 1; }
  echo "=== Bootstrap em banco destino via BOOTSTRAP_ADMIN_DSN (sem usar postgres no runtime) ==="
  provision_roles "" "" "${TARGET_DB}" "${TARGET_DSN}"
  echo "OK: roles cz_fc_* provisionadas no alvo (migrations exigem MIGRATION_DATABASE_URL de cz_fc_migrator)"
  exit 0
fi

PORT1="$(free_port)"; PORT2="$(free_port)"
DB_NAME="corezero_16b_test"

echo "=== 1. Provisionando PostgreSQL 17.12 descartavel (${PORT1}) ==="
init_cluster "${PG1_DATA}" "${PG1_SOCK}" "${PG1_CERTS}" "${PORT1}"
psql_adm "${PG1_SOCK}" "${PORT1}" postgres -q -c "CREATE DATABASE \"${DB_NAME}\" ENCODING 'UTF8';"
if (( IS_15A3_PACKAGE == 1 )); then
  psql_adm "${PG1_SOCK}" "${PORT1}" "${DB_NAME}" -X -q -o /dev/null -f "${PKG_ROOT}/bootstrap/00-database-hardening.sql"
  psql_adm "${PG1_SOCK}" "${PORT1}" "${DB_NAME}" -X -q -o /dev/null \
    -v cz_migrator_pass="${P_MIG}" -v cz_runtime_pass="${P_RUN}" \
    -v cz_auditor_pass="${P_AUD}" -v cz_reconciler_pass="${P_REC}" \
    -v cz_readonly_pass="${P_RO}" -v cz_backup_pass="${P_BAK}" \
    -v cz_monitor_pass="${P_MON}" -f "${PKG_ROOT}/bootstrap/01-roles-bootstrap.sql"
else
  psql_adm "${PG1_SOCK}" "${PORT1}" "${DB_NAME}" -q -c "CREATE EXTENSION IF NOT EXISTS pg_stat_statements;"
  provision_roles "${PG1_SOCK}" "${PORT1}" "${DB_NAME}" ""
fi

echo "=== 2. Aplicando 9 migrations T1 via cz_fc_migrator (TLS verify-full) ==="
MIG_DSN="postgres://cz_fc_migrator:${P_MIG}@127.0.0.1:${PORT1}/${DB_NAME}?sslmode=verify-full"
apply_migrations_with_t1 "${MIG_DSN}" "${PG1_CERTS}/ca.crt" "${PORT1}" "${DB_NAME}"
if (( IS_15A3_PACKAGE == 0 )); then
  provision_roles "${PG1_SOCK}" "${PORT1}" "${DB_NAME}" ""
fi

echo "=== 3. Seed sintetico (cz_fc_runtime) e auditoria V01..V10 + RLS A/B ==="
PGPASSWORD="${P_RUN}" PGSSLMODE=verify-full PGSSLROOTCERT="${PG1_CERTS}/ca.crt" \
  pg_bin psql -h 127.0.0.1 -p "${PORT1}" -U cz_fc_runtime -d "${DB_NAME}" -X -q -o /dev/null -v ON_ERROR_STOP=1 -f "${SEED_SQL}"
if (( IS_15A3_PACKAGE == 1 )) && [[ -f "${PKG_ROOT}/tests/rls-portable-matrix.sql" ]]; then
  mat_out="$(PGPASSWORD="${P_RUN}" PGSSLMODE=verify-full PGSSLROOTCERT="${PG1_CERTS}/ca.crt" \
    pg_bin psql -h 127.0.0.1 -p "${PORT1}" -U cz_fc_runtime -d "${DB_NAME}" -X -qAt -f "${PKG_ROOT}/tests/rls-portable-matrix.sql")"
  if echo "${mat_out}" | grep -q '|FAIL|'; then
    echo "ERRO rls-portable-matrix.sql:" >&2; echo "${mat_out}" | grep '|FAIL|' >&2; exit 1
  fi
  echo "OK: rls-portable-matrix.sql 15A.3 PASS ($(echo "${mat_out}" | grep -c '|PASS|') vetores)"
fi
verify_rls_roles_and_ab "${PORT1}" "${PG1_CERTS}" "${DB_NAME}"

echo "=== 4. Persistencia apos restart ==="
pg_bin pg_ctl -D "${PG1_DATA}" -o "-k ${PG1_SOCK}" -w restart >/dev/null
W_COUNT="$(PGPASSWORD="${P_RUN}" PGSSLMODE=verify-full PGSSLROOTCERT="${PG1_CERTS}/ca.crt" \
  pg_bin psql -h 127.0.0.1 -p "${PORT1}" -U cz_fc_runtime -d "${DB_NAME}" -X -qAt -v ON_ERROR_STOP=1 <<'SQL' | grep -E '^[0-9]+$' | tail -n1
BEGIN;
\o /dev/null
SELECT fc_sec.set_tx_context('service','restart-check');
\o
SELECT count(*) FROM public.wallets;
COMMIT;
SQL
)"
[[ "${W_COUNT}" == "3" ]] || { echo "ERRO: persistencia pos-restart falhou (wallets=${W_COUNT})" >&2; exit 1; }
echo "OK: persistencia pos-restart confirmada (wallets=${W_COUNT})"

echo "=== 5. Backup (pg_dump -Fc + pg_dumpall --roles-only + SHA-256) e Restore no cluster 2 (${PORT2}) ==="
PGPASSWORD="${P_ADM}" pg_bin pg_dump -h "${PG1_SOCK}" -p "${PORT1}" -U postgres -Fc -f "${BAK_DIR}/db.dump" "${DB_NAME}"
PGPASSWORD="${P_ADM}" pg_bin pg_dumpall -h "${PG1_SOCK}" -p "${PORT1}" -U postgres --roles-only > "${BAK_DIR}/roles.sql"
(cd "${BAK_DIR}" && sha256sum db.dump roles.sql > backup.sha256 && sha256sum -c backup.sha256 >/dev/null)

init_cluster "${PG2_DATA}" "${PG2_SOCK}" "${PG2_CERTS}" "${PORT2}"
grep -vE '^CREATE ROLE postgres;' "${BAK_DIR}/roles.sql" > "${BAK_DIR}/roles_filtered.sql"
psql_adm "${PG2_SOCK}" "${PORT2}" postgres -X -q -o /dev/null -f "${BAK_DIR}/roles_filtered.sql"
psql_adm "${PG2_SOCK}" "${PORT2}" postgres -X -q -c "CREATE DATABASE \"${DB_NAME}\" ENCODING 'UTF8';"
psql_adm "${PG2_SOCK}" "${PORT2}" "${DB_NAME}" -X -q -c "CREATE EXTENSION IF NOT EXISTS pg_stat_statements;"
PGPASSWORD="${P_ADM}" pg_bin pg_restore -h "${PG2_SOCK}" -p "${PORT2}" -U postgres -d "${DB_NAME}" "${BAK_DIR}/db.dump"

R_FORCE="$(psql_adm "${PG2_SOCK}" "${PORT2}" "${DB_NAME}" -X -qAt -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relrowsecurity AND c.relforcerowsecurity AND ((n.nspname='public' AND c.relname<>'schema_migrations') OR n.nspname='presentation');")"
R_POL="$(psql_adm "${PG2_SOCK}" "${PORT2}" "${DB_NAME}" -X -qAt -c "SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','presentation');")"
R_OWN="$(psql_adm "${PG2_SOCK}" "${PORT2}" "${DB_NAME}" -X -qAt -c "SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','presentation') AND tablename<>'schema_migrations' AND tableowner='cz_fc_owner';")"
R_W="$(PGPASSWORD="${P_RUN}" PGSSLMODE=verify-full PGSSLROOTCERT="${PG2_CERTS}/ca.crt" \
  pg_bin psql -h 127.0.0.1 -p "${PORT2}" -U cz_fc_runtime -d "${DB_NAME}" -X -qAt -v ON_ERROR_STOP=1 <<'SQL' | grep -E '^[0-9]+$' | tail -n1
BEGIN;
\o /dev/null
SELECT fc_sec.set_tx_context('player','synth-player-01');
\o
SELECT count(*) FROM public.wallets;
COMMIT;
SQL
)"
[[ "${R_FORCE}" == "12" && "${R_POL}" == "48" && "${R_OWN}" == "12" && "${R_W}" == "1" ]] || {
  echo "ERRO restore: force_rls=${R_FORCE} policies=${R_POL} owner=${R_OWN} wallets_player1=${R_W}" >&2; exit 1;
}
echo "OK: restore verificado (12/12 FORCE RLS, 48 policies, 12/12 owner=cz_fc_owner, player-01=${R_W}, sha256 PASS)"
