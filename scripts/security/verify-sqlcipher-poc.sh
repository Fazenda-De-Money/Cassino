#!/usr/bin/env bash
set -euo pipefail

SQLCIPHER_BIN="${SQLCIPHER_BIN:-/tmp/sqlcipher-poc-build/sqlite3}"
if [ ! -x "$SQLCIPHER_BIN" ]; then
  echo "SQLCIPHER_BIN não encontrado em $SQLCIPHER_BIN" >&2
  exit 1
fi

WORK_DIR=$(mktemp -d /tmp/sqlcipher-poc-run.XXXXXX)
trap 'rm -rf "$WORK_DIR"' EXIT

K1="lab_poc_k1_$(openssl rand -hex 16)"
K2="lab_poc_k2_$(openssl rand -hex 16)"
WRONG="lab_poc_wrong_$(openssl rand -hex 16)"
SENTINEL="SENSITIVE_SYNTHETIC_TOKEN_XYZ"
DB="$WORK_DIR/main.db"

sqlc() {
  local db="$1" key="$2" sql="$3"
  "$SQLCIPHER_BIN" -batch -list "$db" "PRAGMA key = '$key';" "$sql"
}

echo "=== 1-3. Criação cifrada, escrita e leitura ==="
sqlc "$DB" "$K1" "CREATE TABLE t_pam(id TEXT PRIMARY KEY, payload TEXT); INSERT INTO t_pam VALUES('u1','$SENTINEL'),('u2','ROW_ALPHA');" >/dev/null
HEADER_HEX=$(head -c 16 "$DB" | od -An -tx1 | tr -d ' \n')
[ "${HEADER_HEX:0:12}" != "53514c697465" ] || { echo "ERRO: cabeçalho SQLite em claro"; exit 1; }
! grep -aq "$SENTINEL" "$DB" || { echo "ERRO: texto claro encontrado no arquivo DB"; exit 1; }
CNT1=$(sqlc "$DB" "$K1" "SELECT COUNT(*) FROM t_pam;" | tail -n1)
echo "CREATE_READ_OK count=$CNT1"

echo "=== 4. Migração SQLite plaintext -> SQLCipher ==="
PLAIN="$WORK_DIR/plain.db"
MIG="$WORK_DIR/migrated.db"
"$SQLCIPHER_BIN" -batch -list "$PLAIN" "CREATE TABLE t_mig(id TEXT PRIMARY KEY, val TEXT); INSERT INTO t_mig VALUES('m1','MIG_ROW_1'),('m2','$SENTINEL');" >/dev/null
"$SQLCIPHER_BIN" -batch -list "$PLAIN" "ATTACH DATABASE '$MIG' AS enc KEY '$K1'; SELECT sqlcipher_export('enc'); DETACH DATABASE enc;" >/dev/null
! grep -aq "$SENTINEL" "$MIG" || { echo "ERRO: migração deixou texto claro"; exit 1; }
MIG_HASH=$(sqlc "$MIG" "$K1" "SELECT id||':'||val FROM t_mig ORDER BY id;" | tail -n +2 | sha256sum | awk '{print $1}')
echo "MIGRATE_OK hash=$MIG_HASH"

echo "=== 5 & 11prep. Modo WAL cifrado ativo e snapshot pré-crash ==="
CRASH_DB="$WORK_DIR/crash.db"
FIFO="$WORK_DIR/wal.fifo"
mkfifo "$FIFO"
"$SQLCIPHER_BIN" -batch -list "$DB" < "$FIFO" >/dev/null 2>&1 &
WPID=$!
exec 3>"$FIFO"
printf "PRAGMA key = '%s';\nPRAGMA journal_mode = WAL;\nPRAGMA wal_autocheckpoint = 0;\nINSERT INTO t_pam VALUES('u3','WAL_ROW_%s');\n" "$K1" "$SENTINEL" >&3
for _ in $(seq 1 20); do [ -s "${DB}-wal" ] && break; sleep 0.1; done
[ -s "${DB}-wal" ] || { echo "ERRO: WAL ativo não gerado"; exec 3>&-; exit 1; }
! grep -aq "$SENTINEL" "${DB}-wal" || { echo "ERRO: texto claro no WAL"; exec 3>&-; exit 1; }
cp "$DB" "$CRASH_DB"
cp "${DB}-wal" "${CRASH_DB}-wal"
[ -f "${DB}-shm" ] && cp "${DB}-shm" "${CRASH_DB}-shm" || true
exec 3>&-
wait "$WPID" || true
echo "WAL_ENCRYPTED_OK wal_bytes=$(stat -c %s "${CRASH_DB}-wal")"

echo "=== 6-7. Backup cifrado via sqlcipher_export (umask 077) e Restore ==="
BK="$WORK_DIR/backup.db"
(umask 077 && sqlc "$DB" "$K1" "ATTACH DATABASE '$BK' AS bkp KEY '$K1'; SELECT sqlcipher_export('bkp'); DETACH DATABASE bkp;" >/dev/null)
PERM=$(stat -c %a "$BK")
[ "$PERM" = "600" ] || { echo "ERRO: permissão backup=$PERM (esperado 600)"; exit 1; }
RS="$WORK_DIR/restored.db"
cp "$BK" "$RS"
ORIG_HASH=$(sqlc "$DB" "$K1" "SELECT id||':'||payload FROM t_pam ORDER BY id;" | tail -n +2 | sha256sum | awk '{print $1}')
REST_HASH=$(sqlc "$RS" "$K1" "SELECT id||':'||payload FROM t_pam ORDER BY id;" | tail -n +2 | sha256sum | awk '{print $1}')
[ "$ORIG_HASH" = "$REST_HASH" ] || { echo "ERRO: hash restore divergiu"; exit 1; }
echo "BACKUP_RESTORE_OK mode=$PERM hash=$REST_HASH"

echo "=== 8-10. Rotação PRAGMA rekey, chave incorreta e chave ausente ==="
sqlc "$RS" "$K1" "PRAGMA rekey = '$K2';" >/dev/null
if sqlc "$RS" "$K1" "SELECT COUNT(*) FROM t_pam;" >/dev/null 2>&1; then
  echo "ERRO: chave antiga aceita após rekey"; exit 1
fi
if sqlc "$RS" "$WRONG" "SELECT COUNT(*) FROM t_pam;" >/dev/null 2>&1; then
  echo "ERRO: chave incorreta aceita"; exit 1
fi
if "$SQLCIPHER_BIN" -batch -list "$RS" "SELECT COUNT(*) FROM t_pam;" >/dev/null 2>&1; then
  echo "ERRO: abertura sem chave aceita"; exit 1
fi
REKEY_HASH=$(sqlc "$RS" "$K2" "SELECT id||':'||payload FROM t_pam ORDER BY id;" | tail -n +2 | sha256sum | awk '{print $1}')
[ "$REKEY_HASH" = "$ORIG_HASH" ] || { echo "ERRO: hash após rekey divergiu"; exit 1; }
echo "REKEY_AND_NEGATIVE_CHECKS_OK"

echo "=== 11. Recuperação após WAL não checkpointado ==="
INT_CHECK=$(sqlc "$CRASH_DB" "$K1" "PRAGMA integrity_check;" | tail -n1)
REC_CNT=$(sqlc "$CRASH_DB" "$K1" "SELECT COUNT(*) FROM t_pam;" | tail -n1)
[ "$INT_CHECK" = "ok" ] && [ "$REC_CNT" = "3" ] || { echo "ERRO recovery: integrity=$INT_CHECK count=$REC_CNT"; exit 1; }
echo "CRASH_RECOVERY_OK integrity=$INT_CHECK rows=$REC_CNT"
echo "SQLCIPHER_POC_ALL_11_SCENARIOS_PASSED"
