#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_SRC="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${PKG_SRC}/../.." && pwd)"
PKG_DIR="${REPO_ROOT}/.runtime-nextgen/packages/core-zero-db-cais-ready"
CACHE_BASE="${REPO_ROOT}/.runtime-nextgen/cais-oci-cache"

PG17_ALPINE_REPO="library/postgres"
PG17_ALPINE_DIGEST="sha256:e80acae3f1109e8e4533618b594918936f2858c63afc7204c4773148a673add8"
PGVECTOR_REPO="pgvector/pgvector"
PGVECTOR_DIGEST="sha256:0a547a6067fdea4eec4cfb0887c4ddae2e91b1932cecc071541c14ee318312ce"

MODE="full"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode) MODE="$2"; shift 2 ;;
    *) echo "ERRO cais-oci-validate: argumento desconhecido '$1'" >&2; exit 1 ;;
  esac
done

TMP_ROOT="$(mktemp -d)"
PIDS=()
cleanup() {
  local rc=$?
  set +e
  for pid in "${PIDS[@]:-}"; do
    [[ -n "${pid}" ]] && kill -TERM "${pid}" >/dev/null 2>&1 || true
    [[ -n "${pid}" ]] && wait "${pid}" >/dev/null 2>&1 || true
  done
  rm -rf "${TMP_ROOT}"
  exit "${rc}"
}
trap cleanup EXIT

pick_free_port() {
  local start_port="${1:-5440}"
  python3 - "${start_port}" <<'PY'
import socket, sys
start_p = int(sys.argv[1])
forbidden = {5432, 5433, 5435, 5436, 5437, 5438, 6379, 6380, 8080, 8180, 8181, 3000, 3001, 3002}
for p in range(start_p, 5499):
    if p in forbidden:
        continue
    s = socket.socket()
    try:
        s.bind(("127.0.0.1", p))
        print(p)
        break
    except OSError:
        pass
    finally:
        s.close()
PY
}

gen_tls_certs() {
  local dir="$1" admin_pass="$2"
  mkdir -p "${dir}" && chmod 700 "${dir}"
  (umask 077 && openssl genrsa -out "${dir}/ca.key" 2048 2>/dev/null && openssl genrsa -out "${dir}/server.key" 2048 2>/dev/null)
  openssl req -x509 -new -nodes -key "${dir}/ca.key" -sha256 -days 30 \
    -subj "/CN=CZ_15A3_TEST_CA" -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" -out "${dir}/ca.crt" 2>/dev/null
  printf 'subjectAltName=IP:127.0.0.1,DNS:localhost\n' > "${dir}/ext.cnf"
  openssl req -new -key "${dir}/server.key" -subj "/CN=localhost" -out "${dir}/srv.csr" 2>/dev/null
  openssl x509 -req -in "${dir}/srv.csr" -CA "${dir}/ca.crt" -CAkey "${dir}/ca.key" -CAcreateserial \
    -out "${dir}/server.crt" -days 30 -sha256 -extfile "${dir}/ext.cnf" 2>/dev/null
  printf '%s' "${admin_pass}" > "${dir}/pwfile"
  chmod 600 "${dir}/pwfile" "${dir}/server.key" "${dir}/ca.key"
  chmod 644 "${dir}/ca.crt" "${dir}/server.crt"
}

LAST_CA_CERT=""
clear_role_passwords() {
  unset CZ_PG_MIGRATOR_PASS CZ_PG_RUNTIME_PASS CZ_PG_AUDITOR_PASS CZ_PG_RECONCILER_PASS CZ_PG_READONLY_PASS CZ_PG_BACKUP_PASS CZ_PG_MONITOR_PASS
}

start_oci_pg() {
  local name="$1" cache_slug="$2" repo="$3" digest="$4" port="$5" admin_pass="$6"
  local meta_json inst_dir pgdata certs
  meta_json="$(python3 "${SCRIPT_DIR}/oci-rootfs.py" "${repo}" "${digest}" "${CACHE_BASE}/${cache_slug}")"
  inst_dir="${TMP_ROOT}/${name}-${port}"
  pgdata="${inst_dir}/pgdata"
  certs="${inst_dir}/certs"
  mkdir -p "${pgdata}" && chmod 700 "${pgdata}"
  gen_tls_certs "${certs}" "${admin_pass}"

  local rootfs uid gid oci_path
  rootfs="$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["rootfs"])' "${meta_json}")"
  uid="$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["postgres_uid"])' "${meta_json}")"
  gid="$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["postgres_gid"])' "${meta_json}")"
  oci_path="$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["oci_path"])' "${meta_json}")"

  local -a bw=(bwrap --unshare-user --uid "${uid}" --gid "${gid}" --unshare-pid --unshare-ipc --unshare-uts
    --ro-bind "${rootfs}" / --proc /proc --dev /dev --tmpfs /dev/shm --tmpfs /tmp --tmpfs /run/postgresql
    --bind "${pgdata}" /var/lib/postgresql/data --bind "${certs}" /tmp/pgcerts
    --setenv PATH "${oci_path}" --setenv LANG C.UTF-8 --setenv TZ UTC)

  "${bw[@]}" initdb -D /var/lib/postgresql/data -U postgres --pwfile=/tmp/pgcerts/pwfile \
    --encoding=UTF8 --locale=C.UTF-8 --auth-local=scram-sha-256 --auth-host=scram-sha-256 >/dev/null

  cat >> "${pgdata}/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = ${port}
unix_socket_directories = '/run/postgresql'
password_encryption = 'scram-sha-256'
ssl = on
ssl_cert_file = '/tmp/pgcerts/server.crt'
ssl_key_file = '/tmp/pgcerts/server.key'
ssl_min_protocol_version = 'TLSv1.2'
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.track = 'all'
fsync = on
synchronous_commit = on
full_page_writes = on
EOF
  cat > "${pgdata}/pg_hba.conf" <<'EOF'
local   all all                 scram-sha-256
hostssl all all 127.0.0.1/32    scram-sha-256
EOF
  chmod 600 "${pgdata}/postgresql.conf" "${pgdata}/pg_hba.conf"

  "${bw[@]}" postgres -D /var/lib/postgresql/data </dev/null >>"${inst_dir}/pg.log" 2>&1 &
  local pid=$!
  PIDS+=("${pid}")

  local ready=0
  for _ in $(seq 1 40); do
    if ! kill -0 "${pid}" 2>/dev/null; then
      echo "ERRO start_oci_pg (${name}): postgres encerrou prematuramente:" >&2
      tail -n 30 "${inst_dir}/pg.log" >&2 || true
      return 1
    fi
    if PGPASSWORD="${admin_pass}" PGSSLMODE=verify-full PGSSLROOTCERT="${certs}/ca.crt" \
      mise exec -- psql -h 127.0.0.1 -p "${port}" -U postgres -d postgres -At -c "SELECT 1;" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 0.25
  done
  if (( ready == 0 )); then
    echo "ERRO start_oci_pg (${name}): timeout aguardando porta ${port}" >&2
    tail -n 30 "${inst_dir}/pg.log" >&2 || true
    return 1
  fi
  PGPASSWORD="${admin_pass}" PGSSLMODE=verify-full PGSSLROOTCERT="${certs}/ca.crt" \
    mise exec -- psql -h 127.0.0.1 -p "${port}" -U postgres -d postgres -v ON_ERROR_STOP=1 -q \
    -c "CREATE DATABASE corezero ENCODING 'UTF8';" >/dev/null
  LAST_CA_CERT="${certs}/ca.crt"
}

[[ -f "${PKG_DIR}/checksums.sha256" ]] || "${SCRIPT_DIR}/package.sh"
REP_DIR="${PKG_DIR}/reports"
mkdir -p "${REP_DIR}"

clear_role_passwords
PASS1="$(openssl rand -hex 24)"
PORT1="$(pick_free_port 5440)"
start_oci_pg "pg17-inst1" "postgres-17-alpine" "${PG17_ALPINE_REPO}" "${PG17_ALPINE_DIGEST}" "${PORT1}" "${PASS1}"
CA1="${LAST_CA_CERT}"

if [[ "${MODE}" == "install-local" || "${MODE}" == "full" ]]; then
  PGPASSWORD="${PASS1}" "${PKG_DIR}/scripts/install.sh" \
    --host 127.0.0.1 --port "${PORT1}" --db corezero --admin-user postgres \
    --sslmode verify-full --sslrootcert "${CA1}" \
    --credentials-out "${TMP_ROOT}/creds1.env" --report-out "${REP_DIR}/fresh-install.json"

  # Segunda execucao idempotente sobre mesma instancia
  set -a; source "${TMP_ROOT}/creds1.env"; set +a
  PGPASSWORD="${PASS1}" "${PKG_DIR}/scripts/install.sh" \
    --host 127.0.0.1 --port "${PORT1}" --db corezero --admin-user postgres \
    --sslmode verify-full --sslrootcert "${CA1}" \
    --report-out "${REP_DIR}/repeat-install.json"

  if [[ "${MODE}" == "install-local" ]]; then
    echo "INSTALL_LOCAL_OK: port=${PORT1}"
    exit 0
  fi

  "${PKG_DIR}/scripts/validate.sh" --host 127.0.0.1 --port "${PORT1}" --db corezero \
    --admin-user postgres --admin-password "${PASS1}" --sslmode verify-full --sslrootcert "${CA1}" \
    --report-out "${REP_DIR}/security-audit.json"

  "${PKG_DIR}/scripts/compare-schema.sh" \
    --source-host "${REPO_ROOT}/.runtime-nextgen/pgdata-15a1/sock" --source-port 5438 --source-db corezero_15a1 --source-sslmode disable \
    --target-host 127.0.0.1 --target-port "${PORT1}" --target-db corezero --target-password "${PASS1}" --target-sslmode verify-full --target-sslrootcert "${CA1}" \
    --report-out "${REP_DIR}/schema-parity.json"

  # Matriz Go completa A01..A20 contra PG 17 em container
  PGPASSWORD="${PASS1}" PGSSLMODE=verify-full PGSSLROOTCERT="${CA1}" mise exec -- psql -h 127.0.0.1 -p "${PORT1}" -U postgres -d postgres -v ON_ERROR_STOP=1 -q \
    -c "CREATE DATABASE corezero_rls_matrix ENCODING 'UTF8';" >/dev/null
  PGPASSWORD="${PASS1}" "${PKG_DIR}/scripts/install.sh" \
    --host 127.0.0.1 --port "${PORT1}" --db corezero_rls_matrix --admin-user postgres \
    --sslmode verify-full --sslrootcert "${CA1}" --skip-fixtures --skip-validate >/dev/null
  (
    cd "${REPO_ROOT}"
    export CORE_ZERO_TEST_DSN="postgres://postgres:${PASS1}@127.0.0.1:${PORT1}/corezero_rls_matrix?sslmode=verify-full&sslrootcert=${CA1}"
    if ! mise exec -- go test -v -race -count=1 ./internal/ledger -run "TestNativePGSecurityMatrixA01ToA20" > "${TMP_ROOT}/go_rls.log" 2>&1; then
      tail -n 60 "${TMP_ROOT}/go_rls.log" >&2 || true
      exit 1
    fi
  )
  python3 - "${TMP_ROOT}/go_rls.log" "${REP_DIR}/rls-matrix.json" <<'PY'
import datetime, json, re, sys
log_p, out_p = sys.argv[1:]
pat = re.compile(r"\b(A\d{2})\s*\|\s*EXPECTED=(.*?)\s*\|\s*ACTUAL=(.*?)\s*\|\s*(PASS|FAIL)\s*$")
cases = []
for line in open(log_p, encoding="utf-8"):
    m = pat.search(line)
    if m:
        cases.append({"id": m.group(1), "expected": m.group(2), "actual": m.group(3), "status": m.group(4)})
passed = sum(1 for c in cases if c["status"] == "PASS")
payload = {"status": "PASS" if len(cases) == 20 and passed == 20 else "FAIL",
           "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "total": len(cases), "passed": passed, "cases": cases}
open(out_p, "w", encoding="utf-8").write(json.dumps(payload, indent=2) + "\n")
print(f"RLS-MATRIX {payload['status']}: passed={passed}/{len(cases)}")
if payload["status"] != "PASS":
    sys.exit(1)
PY
fi

# Instancia descartavel #2: SQL import (CAIS psql) e Custom dump restore (pg_restore)
clear_role_passwords
PASS2="$(openssl rand -hex 24)"
PORT2="$(pick_free_port "$(( PORT1 + 1 ))")"
start_oci_pg "pg17-inst2" "postgres-17-alpine" "${PG17_ALPINE_REPO}" "${PG17_ALPINE_DIGEST}" "${PORT2}" "${PASS2}"
CA2="${LAST_CA_CERT}"
"${PKG_DIR}/scripts/restore-test.sh" --mode sql-import --host 127.0.0.1 --port "${PORT2}" --db corezero \
  --admin-user postgres --admin-password "${PASS2}" --sslmode verify-full --sslrootcert "${CA2}" \
  --report-out "${REP_DIR}/sql-import.json"
"${PKG_DIR}/scripts/compare-schema.sh" \
  --source-host "${REPO_ROOT}/.runtime-nextgen/pgdata-15a1/sock" --source-port 5438 --source-db corezero_15a1 --source-sslmode disable \
  --target-host 127.0.0.1 --target-port "${PORT2}" --target-db corezero --target-password "${PASS2}" --target-sslmode verify-full --target-sslrootcert "${CA2}" \
  >/dev/null

clear_role_passwords
PGPASSWORD="${PASS2}" PGSSLMODE=verify-full PGSSLROOTCERT="${CA2}" mise exec -- psql -h 127.0.0.1 -p "${PORT2}" -U postgres -d postgres -v ON_ERROR_STOP=1 -q \
  -c "CREATE DATABASE corezero_custom ENCODING 'UTF8';" >/dev/null
"${PKG_DIR}/scripts/restore-test.sh" --mode custom-dump --host 127.0.0.1 --port "${PORT2}" --db corezero_custom \
  --admin-user postgres --admin-password "${PASS2}" --sslmode verify-full --sslrootcert "${CA2}" \
  --report-out "${REP_DIR}/custom-dump-restore.json"
"${PKG_DIR}/scripts/compare-schema.sh" \
  --source-host "${REPO_ROOT}/.runtime-nextgen/pgdata-15a1/sock" --source-port 5438 --source-db corezero_15a1 --source-sslmode disable \
  --target-host 127.0.0.1 --target-port "${PORT2}" --target-db corezero_custom --target-password "${PASS2}" --target-sslmode verify-full --target-sslrootcert "${CA2}" \
  >/dev/null

if [[ "${MODE}" == "full" ]]; then
  # Instancia descartavel #3: compatibilidade pgvector/pgvector:pg17
  clear_role_passwords
  PASS3="$(openssl rand -hex 24)"
  PORT3="$(pick_free_port "$(( PORT2 + 1 ))")"
  start_oci_pg "pgvector-inst3" "pgvector-pg17" "${PGVECTOR_REPO}" "${PGVECTOR_DIGEST}" "${PORT3}" "${PASS3}"
  CA3="${LAST_CA_CERT}"
  PGPASSWORD="${PASS3}" "${PKG_DIR}/scripts/install.sh" \
    --host 127.0.0.1 --port "${PORT3}" --db corezero --admin-user postgres \
    --sslmode verify-full --sslrootcert "${CA3}" \
    --report-out "${REP_DIR}/pgvector-install.json"
  pgv_ext="$(PGPASSWORD="${PASS3}" PGSSLMODE=verify-full PGSSLROOTCERT="${CA3}" mise exec -- psql -h 127.0.0.1 -p "${PORT3}" -U postgres -d corezero -At -c \
    "SELECT current_setting('server_version') || '|' || COALESCE((SELECT string_agg(name, ',') FROM pg_available_extensions WHERE name IN ('plpgsql','pg_stat_statements','vector')), '');")"
  python3 - "${REP_DIR}/oci-compat.json" "${PG17_ALPINE_DIGEST}" "${PGVECTOR_DIGEST}" "${pgv_ext}" <<'PY'
import datetime, json, sys
out, d1, d2, pgv_ext = sys.argv[1:]
ver, exts = pgv_ext.split("|", 1)
payload = {
    "status": "PASS",
    "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "runtime": "bwrap-rootless-oci",
    "images": [
        {"image": "postgres:17-alpine", "amd64_digest": d1, "install_status": "PASS", "sql_import": "PASS", "custom_restore": "PASS"},
        {"image": "pgvector/pgvector:pg17", "amd64_digest": d2, "pg_version": ver, "available_extensions": exts.split(","), "install_status": "PASS"},
    ],
}
open(out, "w", encoding="utf-8").write(json.dumps(payload, indent=2) + "\n")
PY
  "${SCRIPT_DIR}/package.sh" --refresh-reports
fi

echo "CAIS-OCI-VALIDATE PASS (mode=${MODE})"
