#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MODE="${1:-simulate-local}"
SIM_PORT="${CZ_12A_SIM_PORT:-5437}"
SIM_HTTP_PORT="${CZ_12A_SIM_HTTP_PORT:-18181}"
TMP_DIR=""

cleanup() {
  local rc=$?
  set +e
  if [[ -n "${TMP_DIR}" && -f "${TMP_DIR}/api.pid" ]]; then
    local apid
    apid="$(cat "${TMP_DIR}/api.pid" 2>/dev/null || true)"
    [[ -n "${apid}" ]] && kill -TERM "${apid}" 2>/dev/null || true
  fi
  if [[ -n "${TMP_DIR}" && -d "${TMP_DIR}/pgdata" ]]; then
    (cd "${ROOT_DIR}" && mise exec -- pg_ctl -D "${TMP_DIR}/pgdata" stop -m immediate >/dev/null 2>&1 || true)
  fi
  if [[ -n "${TMP_DIR}" && -d "${TMP_DIR}" ]]; then
    rm -rf "${TMP_DIR}"
  fi
  exit "${rc}"
}
trap cleanup EXIT

run_psql() {
  (cd "${ROOT_DIR}" && mise exec -- psql "$@")
}

check_tls_sql_assertions() {
  local mig_uri="$1"
  local rt_uri="$2"
  local ca_cert="$3"
  local sql_out mig_out
  sql_out="$(PGSSLROOTCERT="${ca_cert}" run_psql "${rt_uri}" -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT 'force_rls=' || count(*) FILTER (WHERE c.relrowsecurity AND c.relforcerowsecurity) || '/' || count(*)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> 'schema_migrations';
SELECT 'policies=' || count(*) FROM pg_policies WHERE schemaname = 'public';
SELECT 'bad_roles=' || count(*) FROM pg_roles WHERE rolname LIKE 'cz_fc_%' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb);
SQL
)"
  mig_out="$(PGSSLROOTCERT="${ca_cert}" run_psql "${mig_uri}" -v ON_ERROR_STOP=1 -At -c "SELECT 'migrations=' || count(*) FROM public.schema_migrations;")"
  echo "${sql_out}"
  echo "${mig_out}"
  echo "${sql_out}" | grep -q '^force_rls=10/10$'
  echo "${sql_out}" | grep -q '^policies=40$'
  echo "${sql_out}" | grep -q '^bad_roles=0$'
  echo "${mig_out}" | grep -q '^migrations=9$'
  if PGSSLROOTCERT="${ca_cert}" run_psql "${rt_uri}" -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM public.schema_migrations;" >/dev/null 2>&1; then
    echo "ERRO: cz_fc_runtime não deveria ler schema_migrations" >&2
    exit 1
  fi
  echo "runtime_schema_migrations_blocked=PASS"
}

mode_simulate_local() {
  for p in 5432 5436 8080 8180 6379 6380; do
    if [[ "${SIM_PORT}" == "$p" || "${SIM_HTTP_PORT}" == "$p" ]]; then
      echo "ERRO: porta protegida $p não pode ser usada na simulação." >&2
      exit 1
    fi
  done

  TMP_DIR="$(mktemp -d /tmp/cz-12a-supasim.XXXXXX)"
  local pgdata="${TMP_DIR}/pgdata"
  local pgsock="${TMP_DIR}/sock"
  local certs="${TMP_DIR}/certs"
  mkdir -p "${pgdata}" "${pgsock}" "${certs}"

  # CA + certificado TLS para 127.0.0.1 (simula TLS verify-full)
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 \
    -keyout "${certs}/ca.key" -out "${certs}/ca.crt" -subj "/CN=core-zero-12a-ca" >/dev/null 2>&1
  openssl req -newkey rsa:2048 -nodes \
    -keyout "${certs}/server.key" -out "${certs}/server.csr" -subj "/CN=127.0.0.1" >/dev/null 2>&1
  printf "subjectAltName=IP:127.0.0.1,DNS:localhost\n" > "${certs}/ext.cnf"
  openssl x509 -req -in "${certs}/server.csr" -CA "${certs}/ca.crt" -CAkey "${certs}/ca.key" -CAcreateserial \
    -out "${certs}/server.crt" -days 2 -extfile "${certs}/ext.cnf" >/dev/null 2>&1
  chmod 600 "${certs}/server.key"

  (cd "${ROOT_DIR}" && mise exec -- initdb -D "${pgdata}" -U postgres_boot --encoding=UTF8 --locale=C.UTF-8 --auth-local=trust --auth-host=scram-sha-256 >/dev/null)
  cat >> "${pgdata}/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = ${SIM_PORT}
unix_socket_directories = '${pgsock}'
password_encryption = 'scram-sha-256'
ssl = on
ssl_cert_file = '${certs}/server.crt'
ssl_key_file = '${certs}/server.key'
EOF
  printf "hostssl all all 127.0.0.1/32 scram-sha-256\n" > "${pgdata}/pg_hba.conf"
  printf "local all all trust\n" >> "${pgdata}/pg_hba.conf"
  (cd "${ROOT_DIR}" && mise exec -- pg_ctl -D "${pgdata}" -l "${TMP_DIR}/pg.log" -w start >/dev/null)

  local supa_pass mig_pass rt_pass aud_pass rec_pass anon_pass
  supa_pass="$(openssl rand -hex 20)"
  mig_pass="$(openssl rand -hex 20)"
  rt_pass="$(openssl rand -hex 20)"
  aud_pass="$(openssl rand -hex 20)"
  rec_pass="$(openssl rand -hex 20)"
  anon_pass="$(openssl rand -hex 20)"

  # Simula roles padrão do Supabase (postgres gerenciado NÃO é superuser)
  run_psql -h "${pgsock}" -p "${SIM_PORT}" -U postgres_boot -d postgres -v ON_ERROR_STOP=1 <<SQL >/dev/null
CREATE ROLE anon LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD '${anon_pass}';
CREATE ROLE authenticated LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD '${anon_pass}';
CREATE ROLE service_role NOLOGIN NOSUPERUSER BYPASSRLS;
CREATE ROLE supabase_pg_sim LOGIN NOSUPERUSER CREATEROLE CREATEDB BYPASSRLS PASSWORD '${supa_pass}';
ALTER SCHEMA public OWNER TO supabase_pg_sim;
ALTER DATABASE postgres OWNER TO supabase_pg_sim;
GRANT ALL ON SCHEMA public TO anon, authenticated;
SQL

  local supa_uri="postgres://supabase_pg_sim:${supa_pass}@127.0.0.1:${SIM_PORT}/postgres?sslmode=verify-full"
  local mig_uri="postgres://cz_fc_migrator:${mig_pass}@127.0.0.1:${SIM_PORT}/postgres?sslmode=verify-full"
  local rt_uri="postgres://cz_fc_runtime:${rt_pass}@127.0.0.1:${SIM_PORT}/postgres?sslmode=verify-full"
  local anon_uri="postgres://anon:${anon_pass}@127.0.0.1:${SIM_PORT}/postgres?sslmode=verify-full"
  local auth_uri="postgres://authenticated:${anon_pass}@127.0.0.1:${SIM_PORT}/postgres?sslmode=verify-full"

  # 1. Pre-provisionar roles usando role sem rolsuper
  PGSSLROOTCERT="${certs}/ca.crt" run_psql "${supa_uri}" -v ON_ERROR_STOP=1 \
    -v cz_migrator_pass="${mig_pass}" -v cz_runtime_pass="${rt_pass}" \
    -v cz_auditor_pass="${aud_pass}" -v cz_reconciler_pass="${rec_pass}" \
    -f "${ROOT_DIR}/scripts/supabase/preprovision-roles.sql" >/dev/null

  # 2. Aplicar todas as migrations (000001..000007) como cz_fc_migrator via TLS verify-full
  PGSSLROOTCERT="${certs}/ca.crt" run_psql "${mig_uri}" -v ON_ERROR_STOP=1 -c "CREATE TABLE IF NOT EXISTS public.schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now());" >/dev/null
  for f in $(ls -1 "${ROOT_DIR}"/migrations/*.up.sql | sort); do
    local base
    base="$(basename "$f")"
    PGSSLROOTCERT="${certs}/ca.crt" run_psql "${mig_uri}" -v ON_ERROR_STOP=1 -f "$f" >/dev/null
    PGSSLROOTCERT="${certs}/ca.crt" run_psql "${mig_uri}" -v ON_ERROR_STOP=1 -c "INSERT INTO public.schema_migrations (version) VALUES ('${base}') ON CONFLICT DO NOTHING;" >/dev/null
  done
  # Testar reversibilidade da 000007 (down -> up)
  PGSSLROOTCERT="${certs}/ca.crt" run_psql "${mig_uri}" -v ON_ERROR_STOP=1 -f "${ROOT_DIR}/migrations/000007_supabase_compatibility_hardening.down.sql" >/dev/null
  PGSSLROOTCERT="${certs}/ca.crt" run_psql "${mig_uri}" -v ON_ERROR_STOP=1 -f "${ROOT_DIR}/migrations/000007_supabase_compatibility_hardening.up.sql" >/dev/null

  # 3. Validar catálogo, RLS e roles via runtime + migrations via migrator
  check_tls_sql_assertions "${mig_uri}" "${rt_uri}" "${certs}/ca.crt"

  # 4. Validar bloqueio estrito de anon e authenticated (PostgREST)
  for ruri in "${anon_uri}" "${auth_uri}"; do
    if PGSSLROOTCERT="${certs}/ca.crt" run_psql "${ruri}" -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM public.wallets;" >/dev/null 2>&1; then
      echo "ERRO: role externa conseguiu acessar public.wallets" >&2
      exit 1
    fi
    if PGSSLROOTCERT="${certs}/ca.crt" run_psql "${ruri}" -v ON_ERROR_STOP=1 -c "SELECT fc_sec.current_actor_id();" >/dev/null 2>&1; then
      echo "ERRO: role externa conseguiu executar fc_sec" >&2
      exit 1
    fi
  done
  echo "postgrest_roles_blocked=PASS"

  # 5. Validar isolamento horizontal, ACID, imutabilidade do ledger e revogação via TLS
  PGSSLROOTCERT="${certs}/ca.crt" run_psql "${rt_uri}" -v ON_ERROR_STOP=1 -At <<'SQL'
BEGIN;
SELECT fc_sec.set_tx_context('service', 'sim-bootstrap');
INSERT INTO public.accounts (id, code, name, account_type) VALUES
  ('10000000-0000-4000-8000-000000000001', 'SIM_A', 'Player A', 'LIABILITY'),
  ('10000000-0000-4000-8000-000000000002', 'SIM_B', 'Player B', 'LIABILITY'),
  ('10000000-0000-4000-8000-000000000003', 'SIM_HOUSE', 'House', 'ASSET');
INSERT INTO public.wallets (id, account_id, owner_id, owner_type, available_balance) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'player-a', 'PLAYER', 1000),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'player-b', 'PLAYER', 1000),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'system:sim-house', 'SYSTEM', 0);
INSERT INTO public.ledger_transactions (id, transaction_type, reference_id, idempotency_key)
VALUES ('30000000-0000-4000-8000-000000000001', 'CREDIT_GRANT', 'sim-ref-1', 'sim-idem-1');
INSERT INTO public.ledger_entries (entry_uid, transaction_id, account_id, wallet_id, direction, amount, balance_after) VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'DEBIT', 1000, -1000),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'CREDIT', 1000, 1000);
INSERT INTO public.revoked_tokens (jti, subject, reason, revoked_by, expires_at)
VALUES ('jti-12a-sim', 'player-a', 'sim check', 'admin-sim', now() + interval '1 hour');
COMMIT;
SQL
  local rls_out
  rls_out="$(PGSSLROOTCERT="${certs}/ca.crt" run_psql "${rt_uri}" -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT 'no_ctx=' || count(*) FROM public.wallets;
BEGIN;
SELECT fc_sec.set_tx_context('player', 'player-a');
SELECT 'player_a_own=' || count(*) FROM public.wallets WHERE owner_id = 'player-a';
SELECT 'player_a_other=' || count(*) FROM public.wallets WHERE owner_id = 'player-b';
SELECT 'player_a_tx=' || count(*) FROM public.ledger_transactions;
COMMIT;
SQL
)"
  echo "${rls_out}"
  echo "${rls_out}" | grep -q '^no_ctx=0$'
  echo "${rls_out}" | grep -q '^player_a_own=1$'
  echo "${rls_out}" | grep -q '^player_a_other=0$'
  echo "${rls_out}" | grep -q '^player_a_tx=1$'

  if PGSSLROOTCERT="${certs}/ca.crt" run_psql "${rt_uri}" -v ON_ERROR_STOP=1 -c "BEGIN; SELECT fc_sec.set_tx_context('service','x'); DELETE FROM public.ledger_entries; COMMIT;" >/dev/null 2>&1; then
    echo "ERRO: DELETE em ledger_entries deveria ter falhado!" >&2
    exit 1
  fi
  echo "rls_acid_ledger_revocation=PASS"

  # 6. Testar binário real core-zero com TLS estrito + role guard + Free-tier pool
  local bin_path="${TMP_DIR}/core-zero-12a"
  (cd "${ROOT_DIR}" && mise exec -- go build -o "${bin_path}" ./cmd/core-zero)
  local api_key
  api_key="$(openssl rand -hex 16)"

  # Deve recusar role admin/privilegiada quando CORE_ZERO_REQUIRE_HARDENED_DB_ROLE=true
  if DATABASE_URL="${supa_uri}" DB_SSL_ROOT_CERT="${certs}/ca.crt" CORE_ZERO_REQUIRE_TLS="true" \
     CORE_ZERO_REQUIRE_HARDENED_DB_ROLE="true" CORE_ZERO_SKIP_MIGRATIONS="true" \
     CORE_ZERO_ADMIN_API_KEY="${api_key}" CORE_ZERO_CLIENT_API_KEY="${api_key}" \
     HTTP_ADDR="127.0.0.1:${SIM_HTTP_PORT}" "${bin_path}" >"${TMP_DIR}/bad.log" 2>&1; then
    echo "ERRO: binário aceitou role privilegiada!" >&2
    exit 1
  fi
  echo "binary_rejects_privileged_role=PASS"

  # Deve subir com cz_fc_runtime + TLS verify-full + pool Free-tier
  DATABASE_URL="${rt_uri}" DB_SSL_ROOT_CERT="${certs}/ca.crt" CORE_ZERO_REQUIRE_TLS="true" \
    CORE_ZERO_REQUIRE_HARDENED_DB_ROLE="true" CORE_ZERO_FORBID_POSTGRES_ROLE="true" \
    CORE_ZERO_SKIP_MIGRATIONS="true" DB_MAX_CONNS="8" DB_MIN_CONNS="1" \
    DB_STATEMENT_TIMEOUT_MS="15000" DB_LOCK_TIMEOUT_MS="5000" DB_IDLE_IN_TX_TIMEOUT_MS="15000" \
    DB_STARTUP_PING_RETRIES="2" CORE_ZERO_READYZ_TIMEOUT_MS="2500" \
    CORE_ZERO_ADMIN_API_KEY="${api_key}" CORE_ZERO_CLIENT_API_KEY="${api_key}" \
    HTTP_ADDR="127.0.0.1:${SIM_HTTP_PORT}" "${bin_path}" >"${TMP_DIR}/api.log" 2>&1 &
  echo $! > "${TMP_DIR}/api.pid"

  local ok=0
  for _ in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:${SIM_HTTP_PORT}/readyz" 2>/dev/null | grep -q '"status":"ready"'; then
      ok=1
      break
    fi
    sleep 0.2
  done
  if [[ "${ok}" -ne 1 ]]; then
    cat "${TMP_DIR}/api.log" >&2 || true
    echo "ERRO: API simulada não ficou ready via TLS" >&2
    exit 1
  fi
  echo "binary_tls_readyz=PASS ($(curl -fsS "http://127.0.0.1:${SIM_HTTP_PORT}/readyz"))"
  echo "SIMULATE_LOCAL=PASS"
}

mode_check_remote() {
  if [[ -z "${SUPABASE_CHECK_URL:-}" ]]; then
    echo "Defina SUPABASE_CHECK_URL com sslmode=verify-full (leitura apenas, sem expor no chat)." >&2
    exit 2
  fi
  PGCONNECT_TIMEOUT=10 run_psql "${SUPABASE_CHECK_URL}" -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT 'pg_version=' || current_setting('server_version');
SELECT 'db_bytes=' || pg_database_size(current_database()) || ' (free_limit_500mb=524288000)';
SELECT 'public_tables=' || count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r';
SELECT 'cz_fc_roles=' || count(*) FROM pg_roles WHERE rolname LIKE 'cz_fc_%';
SQL
}

case "${MODE}" in
  simulate-local) mode_simulate_local ;;
  check-remote) mode_check_remote ;;
  *) echo "Uso: $0 {simulate-local|check-remote}" >&2; exit 2 ;;
esac
