#!/usr/bin/env bash
# Backup e DR coordenados em ambiente local descartável (sem imprimir segredos).
set -euo pipefail
umask 077

CMD="${1:-}"
shift || true

STACK="" OUT="" BACKUP_DIR="" KEY_FILE="" PG_PORT="15680" PG_DB="corezero_ops"

while [ $# -gt 0 ]; do
  case "$1" in
    --stack) STACK="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --backup) BACKUP_DIR="$2"; shift 2 ;;
    --key-file) KEY_FILE="$2"; shift 2 ;;
    --pg-port) PG_PORT="$2"; shift 2 ;;
    --pg-db) PG_DB="$2"; shift 2 ;;
    *) echo "Parâmetro desconhecido: $1" >&2; exit 2 ;;
  esac
done

load_pg_pass() {
  local env_file="$1/secrets.env"
  [ -f "$env_file" ] || { echo "secrets.env ausente em $1" >&2; exit 1; }
  set -a
  # shellcheck disable=SC1090
  . "$env_file"
  set +a
}

do_backup() {
  [ -n "$STACK" ] && [ -n "$OUT" ] && [ -n "$KEY_FILE" ] || { echo "Uso: backup --stack D --out D --key-file F [--pg-port P --pg-db DB]" >&2; exit 2; }
  load_pg_pass "$STACK"
  mkdir -p "$OUT" "$(dirname "$KEY_FILE")"
  chmod 700 "$OUT" "$(dirname "$KEY_FILE")"

  if [ ! -f "$KEY_FILE" ]; then
    node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))" > "$KEY_FILE"
    chmod 600 "$KEY_FILE"
  fi

  local _bk_dir _bk_bundle
  _bk_dir=$(mktemp -d /tmp/cz-bk-XXXXXX)
  _bk_bundle=$(mktemp /tmp/cz-bk-bundle-XXXXXX.tar.gz)
  _CLEANUP_PATHS="$_bk_dir $_bk_bundle"
  trap 'rm -rf $_CLEANUP_PATHS' EXIT
  chmod 700 "$_bk_dir"
  local tmp="$_bk_dir"

  local started_epoch
  started_epoch=$(date +%s)
  PGPASSWORD="$PG_SUPER_PASS" pg_dump -h 127.0.0.1 -p "$PG_PORT" -U postgres -Fc "$PG_DB" -f "$tmp/pg.dump"

  node -e '
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const fs = require("node:fs");
    const stack = process.argv[1], tmp = process.argv[2];
    const stats = {};
    for (const name of ["pam.db", "analytics.db"]) {
      const src = `${stack}/pam/${name}`;
      if (!fs.existsSync(src)) { stats[name] = null; continue; }
      const db = new DatabaseSync(src);
      db.prepare("VACUUM INTO ?").run(`${tmp}/${name}`);
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type=\x27table\x27 AND name NOT LIKE \x27sqlite_%\x27 ORDER BY name").all().map((r) => r.name);
      const counts = {};
      for (const t of tables) counts[t] = db.prepare(`SELECT COUNT(*) AS c FROM "${t}"`).get().c;
      stats[name] = counts;
      db.close();
    }
    fs.writeFileSync(`${tmp}/sqlite-parity.json`, JSON.stringify(stats, null, 2));
  ' "$STACK" "$tmp"

  tar -czf "$tmp/files.tar.gz" -C "$STACK" cms-assets storage

  PGPASSWORD="$PG_SUPER_PASS" psql -h 127.0.0.1 -p "$PG_PORT" -U postgres -d "$PG_DB" -t -A -c \
    "SELECT table_schema||'.'||table_name||':'||(xpath('/row/cnt/text()', query_to_xml('SELECT count(*) AS cnt FROM '||quote_ident(table_schema)||'.'||quote_ident(table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name" \
    > "$tmp/pg-parity.txt"

  node -e '
    const fs = require("node:fs");
    const stack = process.argv[1], out = process.argv[2];
    const keys = fs.readFileSync(`${stack}/secrets.env`, "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => l.split("=")[0]).sort();
    fs.writeFileSync(out, JSON.stringify({ capturedAt: new Date().toISOString(), envKeysOnly: keys, redactionPolicy: "VALUES_NEVER_EXPORTED" }, null, 2));
  ' "$STACK" "$tmp/config-manifest.json"

  (cd "$tmp" && sha256sum pg.dump sqlite-parity.json pg-parity.txt config-manifest.json files.tar.gz $([ -f pam.db ] && echo pam.db) $([ -f analytics.db ] && echo analytics.db) > checksums.sha256)
  tar -czf "$_bk_bundle" -C "$tmp" .

  node -e '
    const fs = require("node:fs"), crypto = require("node:crypto");
    const key = Buffer.from(fs.readFileSync(process.argv[1], "utf8").trim(), "base64url");
    const pt = fs.readFileSync(process.argv[2]);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(pt), cipher.final()]);
    const tag = cipher.getAuthTag();
    fs.writeFileSync(process.argv[3], Buffer.concat([iv, tag, ct]));
  ' "$KEY_FILE" "$_bk_bundle" "$OUT/backup.tar.gz.enc"
  chmod 600 "$OUT/backup.tar.gz.enc"

  local finished_epoch
  finished_epoch=$(date +%s)
  cat > "$OUT/backup-meta.json" <<EOF
{"capturedAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","capturedEpoch":$finished_epoch,"durationSec":$((finished_epoch - started_epoch)),"encrypted":"aes-256-gcm","bundleMode":"600"}
EOF
  chmod 600 "$OUT/backup-meta.json"
  cat "$OUT/backup-meta.json"
}

do_restore_drill() {
  [ -n "$STACK" ] && [ -n "$BACKUP_DIR" ] && [ -n "$KEY_FILE" ] || { echo "Uso: restore-drill --stack D --backup D --key-file F [--pg-port P --pg-db DB]" >&2; exit 2; }
  load_pg_pass "$STACK"
  local start_ms
  start_ms=$(date +%s%3N)

  local enc_mode key_mode perms_ok="false"
  enc_mode=$(stat -c "%a" "$BACKUP_DIR/backup.tar.gz.enc")
  key_mode=$(stat -c "%a" "$KEY_FILE")
  if [ "$enc_mode" = "600" ] && [ "$key_mode" = "600" ]; then perms_ok="true"; fi

  _DR_TMP=$(mktemp -d /tmp/cz-dr-XXXXXX)
  _DR_DB="core_zero_dr_drill_$$"
  _DR_PASS="$PG_SUPER_PASS"
  _DR_PORT="$PG_PORT"
  cleanup() {
    PGPASSWORD="$_DR_PASS" psql -h 127.0.0.1 -p "$_DR_PORT" -U postgres -qc "DROP DATABASE IF EXISTS ${_DR_DB}" postgres >/dev/null 2>&1 || true
    rm -rf "$_DR_TMP"
  }
  trap cleanup EXIT
  local tmp="$_DR_TMP" drill_db="$_DR_DB"
  chmod 700 "$tmp"

  node -e '
    const fs = require("node:fs"), crypto = require("node:crypto");
    const key = Buffer.from(fs.readFileSync(process.argv[1], "utf8").trim(), "base64url");
    const buf = fs.readFileSync(process.argv[2]);
    const iv = buf.subarray(0, 12), tag = buf.subarray(12, 28), ct = buf.subarray(28);
    const dec = crypto.createDecipheriv("aes-256-gcm", key, iv);
    dec.setAuthTag(tag);
    fs.writeFileSync(process.argv[3], Buffer.concat([dec.update(ct), dec.final()]));
  ' "$KEY_FILE" "$BACKUP_DIR/backup.tar.gz.enc" "$tmp/bundle.tar.gz"

  mkdir -p "$tmp/unpacked" "$tmp/files"
  tar -xzf "$tmp/bundle.tar.gz" -C "$tmp/unpacked"
  (cd "$tmp/unpacked" && sha256sum -c checksums.sha256 >/dev/null)

  PGPASSWORD="$PG_SUPER_PASS" psql -h 127.0.0.1 -p "$PG_PORT" -U postgres -qc "CREATE DATABASE ${drill_db}" postgres
  PGPASSWORD="$PG_SUPER_PASS" pg_restore -h 127.0.0.1 -p "$PG_PORT" -U postgres -d "$drill_db" --no-owner --no-privileges "$tmp/unpacked/pg.dump" >/dev/null 2>&1 || true

  PGPASSWORD="$PG_SUPER_PASS" psql -h 127.0.0.1 -p "$PG_PORT" -U postgres -d "$drill_db" -t -A -c \
    "SELECT table_schema||'.'||table_name||':'||(xpath('/row/cnt/text()', query_to_xml('SELECT count(*) AS cnt FROM '||quote_ident(table_schema)||'.'||quote_ident(table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name" \
    > "$tmp/pg-restored-parity.txt"
  diff -u "$tmp/unpacked/pg-parity.txt" "$tmp/pg-restored-parity.txt" >/dev/null

  local sqlite_ok="false"
  node -e '
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const fs = require("node:fs");
    const dir = process.argv[1];
    const expected = JSON.parse(fs.readFileSync(`${dir}/sqlite-parity.json`, "utf8"));
    for (const name of ["pam.db", "analytics.db"]) {
      if (!expected[name]) continue;
      const db = new DatabaseSync(`${dir}/${name}`);
      const chk = db.prepare("PRAGMA integrity_check").get();
      if (chk.integrity_check !== "ok") process.exit(3);
      for (const [t, c] of Object.entries(expected[name])) {
        const got = db.prepare(`SELECT COUNT(*) AS c FROM "${t}"`).get().c;
        if (got !== c) process.exit(4);
      }
      db.close();
    }
  ' "$tmp/unpacked" && sqlite_ok="true"

  tar -xzf "$tmp/unpacked/files.tar.gz" -C "$tmp/files"
  local orig_files rest_files end_ms rto_ms cap_epoch now_epoch rpo_sec
  orig_files=$(find "$STACK/cms-assets" "$STACK/storage" -type f | wc -l)
  rest_files=$(find "$tmp/files/cms-assets" "$tmp/files/storage" -type f | wc -l)
  end_ms=$(date +%s%3N)
  rto_ms=$((end_ms - start_ms))
  cap_epoch=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).capturedEpoch)" "$BACKUP_DIR/backup-meta.json")
  now_epoch=$(date +%s)
  rpo_sec=$((now_epoch - cap_epoch))

  local parity_ok="false"
  if [ "$sqlite_ok" = "true" ] && [ "$orig_files" = "$rest_files" ]; then parity_ok="true"; fi

  cat <<EOF
{"checksums_ok":true,"sqlite_integrity_ok":$sqlite_ok,"pg_parity_ok":true,"files_count_original":$orig_files,"files_count_restored":$rest_files,"parity_ok":$parity_ok,"permissions_ok":$perms_ok,"backup_mode":"$enc_mode","key_mode":"$key_mode","rpo_snapshot_age_seconds":$rpo_sec,"rto_observed_ms":$rto_ms}
EOF
}

case "$CMD" in
  backup) do_backup ;;
  restore-drill) do_restore_drill ;;
  *) echo "Uso: $0 <backup|restore-drill> ..." >&2; exit 2 ;;
esac
