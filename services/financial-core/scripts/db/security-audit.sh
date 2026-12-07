#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./common.sh
source "${SCRIPT_DIR}/common.sh"

SQL_FILE="${SCRIPT_DIR}/security-audit.sql"
REPORT_FILE=""
TMP_SQL_OUT=""
TMP_V11_FILE=""

cleanup() {
  rm -f "${TMP_SQL_OUT:-}" "${TMP_V11_FILE:-}"
}
trap cleanup EXIT

check_v11_cluster_auth_and_tls() {
  local hba_file="${PGDATA}/pg_hba.conf"
  local conf_file="${PGDATA}/postgresql.conf"
  local issues=""
  local tcp_lines_count=0
  local runtime_ssl runtime_enc tls_probe=""

  if [[ ! -r "${hba_file}" ]]; then
    issues+="pg_hba.conf ausente ou ilegível (${hba_file})"$'\n'
  else
    local hba_analysis
    hba_analysis="$(awk '
      {
        sub(/#.*/, "", $0)
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", $0)
        if ($0 == "") next
        conn = tolower($1)
        if (conn == "host" || conn == "hostssl" || conn == "hostnossl") {
          tcp++
          method = tolower($NF)
          if (method == "trust") printf "hba_tcp_trust:%s\n", $0
          if (conn == "hostnossl") printf "hba_hostnossl:%s\n", $0
        } else if (conn == "local" && tolower($NF) == "trust") {
          printf "hba_local_trust:%s\n", $0
        }
      }
      END { printf "tcp_count=%d\n", tcp }
    ' "${hba_file}")"

    while IFS= read -r line; do
      if [[ "${line}" == tcp_count=* ]]; then
        tcp_lines_count="${line#tcp_count=}"
      elif [[ -n "${line}" ]]; then
        issues+="${line}"$'\n'
      fi
    done <<< "${hba_analysis}"

    (( tcp_lines_count == 0 )) && issues+="hba_no_tcp_rule:nenhuma regra host/hostssl encontrada"$'\n'
  fi

  if [[ ! -r "${conf_file}" ]]; then
    issues+="postgresql.conf ausente ou ilegível (${conf_file})"$'\n'
  else
    local conf_ssl conf_enc
    conf_ssl="$(awk '
      { sub(/#.*/, ""); if ($0 ~ /^[[:space:]]*ssl[[:space:]]*=/) { v=$0; sub(/^[^=]*=[[:space:]]*/, "", v); gsub(/[\x27"[:space:]]/, "", v); last=tolower(v) } }
      END { print last }
    ' "${conf_file}")"
    conf_enc="$(awk '
      { sub(/#.*/, ""); if ($0 ~ /^[[:space:]]*password_encryption[[:space:]]*=/) { v=$0; sub(/^[^=]*=[[:space:]]*/, "", v); gsub(/[\x27"[:space:]]/, "", v); last=tolower(v) } }
      END { print last }
    ' "${conf_file}")"

    [[ "${conf_ssl}" != "on" ]] && issues+="postgresql.conf:ssl='${conf_ssl}' (esperado 'on')"$'\n'
    [[ "${conf_enc}" != "scram-sha-256" ]] && issues+="postgresql.conf:password_encryption='${conf_enc}' (esperado 'scram-sha-256')"$'\n'
  fi

  runtime_ssl="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "SELECT current_setting('ssl');")"
  runtime_enc="$(psql_local_admin "${CZ_15A1_PGDB}" -At -c "SELECT current_setting('password_encryption');")"
  [[ "${runtime_ssl}" != "on" ]] && issues+="runtime:ssl='${runtime_ssl}' (esperado 'on')"$'\n'
  [[ "${runtime_enc}" != "scram-sha-256" ]] && issues+="runtime:password_encryption='${runtime_enc}' (esperado 'scram-sha-256')"$'\n'

  if [[ -n "${CZ_PG_MONITOR_PASS:-}" && -s "${CERTS}/ca.crt" ]]; then
    if ! tls_probe="$(psql_tls_role "cz_fc_monitor" "${CZ_PG_MONITOR_PASS}" "${CZ_15A1_PGDB}" -At -c \
      "SELECT current_user || '|' || ssl::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();" 2>/dev/null)"; then
      issues+="tls_probe_cz_fc_monitor=falhou"$'\n'
    elif [[ "${tls_probe}" != "cz_fc_monitor|true" ]]; then
      issues+="tls_probe_cz_fc_monitor='${tls_probe}' (esperado 'cz_fc_monitor|true')"$'\n'
    fi
  else
    issues+="tls_probe_precondition=CA ou credencial cz_fc_monitor ausente"$'\n'
  fi

  if [[ -z "${issues}" ]]; then
    printf 'V11|PASS|Zero trust em pg_hba.conf (%d regra(s) TCP), ssl=on, password_encryption=scram-sha-256, probe TLS=%s.\n' \
      "${tcp_lines_count}" "${tls_probe}" > "${TMP_V11_FILE}"
  else
    while IFS= read -r line; do
      [[ -n "${line}" ]] && printf 'V11|FAIL|%s\n' "${line}"
    done <<< "${issues}" > "${TMP_V11_FILE}"
  fi
}

render_reports() {
  REPORT_FILE="${REPORTS}/security-audit.json"
  python3 - "${TMP_SQL_OUT}" "${TMP_V11_FILE}" "${REPORT_FILE}" \
    "${CZ_15A1_PGHOST}" "${CZ_15A1_PGPORT}" "${CZ_15A1_PGDB}" <<'PY'
import datetime
import json
import os
import sys

sql_path, v11_path, out_path, host, port, db = sys.argv[1:7]

TITLES = {
    "V01": "Privilégios das roles cz_fc_*",
    "V02": "Memberships transitivas",
    "V03": "RLS + FORCE RLS",
    "V04": "Policies mínimas e sem permissividade",
    "V05": "Ownership seguro (cz_fc_owner)",
    "V06": "SECURITY DEFINER e search_path",
    "V07": "Bloqueio de PUBLIC em schemas/objetos",
    "V08": "ALTER DEFAULT PRIVILEGES",
    "V09": "Views, Matviews e Foreign Tables",
    "V10": "Privilégios perigosos em roles operacionais",
    "V11": "pg_hba.conf, postgresql.conf e TLS verify-full",
}

buckets = {vid: {"pass_msgs": [], "fail_msgs": [], "info_msgs": []} for vid in TITLES}

for path in (sql_path, v11_path):
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            line = raw.rstrip("\r\n")
            if not line.strip():
                continue
            parts = line.split("|", 2)
            if len(parts) != 3 or parts[0] not in buckets:
                raise SystemExit(f"ERRO security-audit: linha inválida no output SQL: {line}")
            vid, status, detail = parts
            if status == "PASS":
                buckets[vid]["pass_msgs"].append(detail)
            elif status == "FAIL":
                buckets[vid]["fail_msgs"].append(detail)
            elif status == "INFO":
                buckets[vid]["info_msgs"].append(detail)
            else:
                raise SystemExit(f"ERRO security-audit: status desconhecido '{status}' em {vid}")

checks = []
passed = 0
failed = 0

for vid, title in TITLES.items():
    data = buckets[vid]
    if data["fail_msgs"]:
        status = "FAIL"
        severity = "CRITICAL"
        summary = f"{len(data['fail_msgs'])} inconformidade(s) detectada(s)."
        details = data["fail_msgs"]
        failed += 1
        print(f"[FAIL/CRITICAL] {vid} ({title}): {summary}")
        for d in details:
            print(f"  - {d}")
    elif data["pass_msgs"]:
        status = "PASS"
        severity = "INFO"
        summary = data["pass_msgs"][0]
        details = data["info_msgs"]
        passed += 1
        print(f"[PASS] {vid} ({title}): {summary}")
    else:
        status = "FAIL"
        severity = "CRITICAL"
        summary = "Vetor não retornou resultado."
        details = ["output_ausente"]
        failed += 1
        print(f"[FAIL/CRITICAL] {vid} ({title}): {summary}")

    checks.append({
        "id": vid,
        "title": title,
        "status": status,
        "severity": severity,
        "summary": summary,
        "details": details,
    })

total = len(checks)
report = {
    "generated_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "cluster": {
        "instance": "15A.1",
        "host": host,
        "port": int(port),
        "database": db,
    },
    "summary": {
        "total": total,
        "passed": passed,
        "failed": failed,
        "overall_status": "PASS" if failed == 0 else "FAIL",
    },
    "checks": checks,
}

tmp_out = out_path + ".tmp"
with open(tmp_out, "w", encoding="utf-8") as fh:
    json.dump(report, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
os.chmod(tmp_out, 0o600)
os.replace(tmp_out, out_path)

print(f"=== RESUMO: TOTAL={total} | PASS={passed} | FAIL={failed} | REPORT={out_path} ===")
sys.exit(0 if failed == 0 else 1)
PY
}

main() {
  ensure_dirs
  if [[ ! -f "${SQL_FILE}" ]]; then
    echo "ERRO security-audit: ${SQL_FILE} ausente." >&2
    exit 1
  fi
  if [[ ! -f "${INSTANCE_FILE}" ]]; then
    echo "ERRO security-audit: ${INSTANCE_FILE} ausente; inicie a instância 15A.1 antes da auditoria." >&2
    exit 1
  fi
  if [[ ! -f "${SECRETS_FILE}" ]]; then
    echo "ERRO security-audit: ${SECRETS_FILE} ausente; inicie a instância 15A.1 antes da auditoria." >&2
    exit 1
  fi
  if [[ ! -f "${PGDATA}/PG_VERSION" ]]; then
    echo "ERRO security-audit: ${PGDATA}/PG_VERSION ausente; cluster 15A.1 não inicializado." >&2
    exit 1
  fi

  load_instance
  ensure_secrets

  if ! is_pg_running; then
    echo "ERRO security-audit: instância 15A.1 não está ativa em ${CZ_15A1_PGHOST}:${CZ_15A1_PGPORT}." >&2
    exit 1
  fi

  TMP_SQL_OUT="$(mktemp "${REPORTS}/.security-audit-sql.XXXXXX")"
  TMP_V11_FILE="$(mktemp "${REPORTS}/.security-audit-v11.XXXXXX")"
  chmod 600 "${TMP_SQL_OUT}" "${TMP_V11_FILE}"

  printf '=== CORE_ZERO 15A.1 Security Audit (%s:%s/%s) ===\n' \
    "${CZ_15A1_PGHOST}" "${CZ_15A1_PGPORT}" "${CZ_15A1_PGDB}"

  psql_local_admin "${CZ_15A1_PGDB}" -At -f "${SQL_FILE}" > "${TMP_SQL_OUT}"
  check_v11_cluster_auth_and_tls
  render_reports
}

main "$@"
