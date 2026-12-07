#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../common.sh
source "${SCRIPT_DIR}/../common.sh"

UNIT_DIR="${XDG_CONFIG_HOME:-${HOME}/.config}/systemd/user"
UNITS=(
  "core-zero-pg-15a1.service"
  "core-zero-pg-15a1-backup.service"
  "core-zero-pg-15a1-backup.timer"
  "core-zero-pg-15a1-audit.service"
  "core-zero-pg-15a1-audit.timer"
)
PROTECTED_UNITS=("keyhybrid.service" "core-zero-hardened-8180.service")

usage() {
  cat <<EOF
Uso: $0 {--dry-run|--apply|--remove|--status}
Gerencia exclusivamente as unidades systemd --user da instância PG 15A.1 (${UNITS[*]}).
Nunca modifica: ${PROTECTED_UNITS[*]}.
EOF
}

resolve_port() {
  if [[ -f "${INSTANCE_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "${INSTANCE_FILE}"
    set +a
  fi
  printf '%s\n' "${CZ_15A1_PGPORT:-5438}"
}

render_unit() {
  local unit_name="$1"
  local tmpl="${SCRIPT_DIR}/${unit_name}.tmpl"
  if [[ ! -f "${tmpl}" ]]; then
    echo "ERRO: template ausente ${tmpl}" >&2
    exit 1
  fi
  sed \
    -e "s|__T1_ROOT__|${T1_ROOT}|g" \
    -e "s|__PG15_DIR__|${PG15_DIR}|g" \
    "${tmpl}"
}

check_protected_untouched() {
  local u p
  for u in "${UNITS[@]}"; do
    for p in "${PROTECTED_UNITS[@]}"; do
      if [[ "${u}" == "${p}" ]]; then
        echo "ERRO de segurança: tentativa de tocar unidade protegida ${p}." >&2
        exit 1
      fi
    done
  done
}

check_process_and_port_duplication() {
  local mode="$1"
  local port
  port="$(resolve_port)"

  local unit_active="inactive"
  local unit_main_pid="0"
  if command -v systemctl >/dev/null 2>&1; then
    unit_active="$(systemctl --user is-active core-zero-pg-15a1.service 2>/dev/null || true)"
    unit_main_pid="$(systemctl --user show -p MainPID --value core-zero-pg-15a1.service 2>/dev/null || echo 0)"
  fi

  local postmaster_pid="0"
  if [[ -f "${PGDATA}/postmaster.pid" ]]; then
    postmaster_pid="$(head -n 1 "${PGDATA}/postmaster.pid" | tr -d '[:space:]')"
    [[ "${postmaster_pid}" =~ ^[0-9]+$ ]] || postmaster_pid="0"
  fi

  local pg_pids
  pg_pids="$(pgrep -f "postgres.*${PGDATA}" 2>/dev/null || true)"
  local port_busy=0
  if is_port_in_use "${port}"; then
    port_busy=1
  fi

  echo "Diagnóstico porta/processo: port=${port} port_busy=${port_busy} unit_active=${unit_active} unit_main_pid=${unit_main_pid} postmaster_pid=${postmaster_pid}"

  if [[ "${mode}" == "apply" ]]; then
    if [[ "${unit_active}" != "active" ]]; then
      if [[ "${postmaster_pid}" != "0" ]] && kill -0 "${postmaster_pid}" 2>/dev/null; then
        echo "ERRO: PostgreSQL 15A.1 já está em execução fora do systemd (PID ${postmaster_pid}). Pare com ./scripts/db/stop.sh antes de --apply." >&2
        exit 1
      fi
      if [[ -n "${pg_pids}" ]]; then
        echo "ERRO: processo postgres duplicado detectado para ${PGDATA} (PIDs: ${pg_pids//$'\n'/ })." >&2
        exit 1
      fi
      if (( port_busy == 1 )); then
        echo "ERRO: porta ${port} já está em uso antes de ativar core-zero-pg-15a1.service." >&2
        exit 1
      fi
    fi
  fi
}

cmd_dry_run() {
  check_protected_untouched
  check_process_and_port_duplication "dry-run"
  local tmp_dir
  tmp_dir="$(mktemp -d)"

  local u
  for u in "${UNITS[@]}"; do
    echo "=== [DRY-RUN] ${UNIT_DIR}/${u} ==="
    render_unit "${u}" | tee "${tmp_dir}/${u}"
    echo ""
  done

  if command -v systemd-analyze >/dev/null 2>&1; then
    for u in "${UNITS[@]}"; do
      systemd-analyze --user verify "${tmp_dir}/${u}" 2>/dev/null || true
    done
  fi
  rm -rf "${tmp_dir}"
  echo "DRY-RUN OK (${#UNITS[@]} unidades renderizadas; nenhuma alteração aplicada)."
}

cmd_apply() {
  check_protected_untouched
  check_process_and_port_duplication "apply"

  mkdir -p "${UNIT_DIR}"
  local u
  for u in "${UNITS[@]}"; do
    render_unit "${u}" > "${UNIT_DIR}/${u}"
    chmod 644 "${UNIT_DIR}/${u}"
  done

  systemctl --user daemon-reload
  systemctl --user enable --now core-zero-pg-15a1.service
  systemctl --user enable --now core-zero-pg-15a1-backup.timer
  systemctl --user enable --now core-zero-pg-15a1-audit.timer
  echo "APPLY OK: unidades 15A.1 instaladas e ativadas em ${UNIT_DIR}."
}

cmd_remove() {
  check_protected_untouched

  systemctl --user disable --now \
    core-zero-pg-15a1-audit.timer \
    core-zero-pg-15a1-backup.timer \
    core-zero-pg-15a1-audit.service \
    core-zero-pg-15a1-backup.service \
    core-zero-pg-15a1.service 2>/dev/null || true

  local u
  for u in "${UNITS[@]}"; do
    rm -f "${UNIT_DIR}/${u}"
  done

  systemctl --user daemon-reload
  systemctl --user reset-failed "${UNITS[@]}" 2>/dev/null || true
  echo "REMOVE OK: apenas unidades core-zero-pg-15a1* removidas."
}

cmd_status() {
  check_protected_untouched
  check_process_and_port_duplication "status"
  local u installed active enabled
  for u in "${UNITS[@]}"; do
    installed="no"
    [[ -f "${UNIT_DIR}/${u}" ]] && installed="yes"
    enabled="$(systemctl --user is-enabled "${u}" 2>/dev/null || true)"
    enabled="${enabled%%$'\n'*}"
    [[ -n "${enabled}" ]] || enabled="disabled"
    active="$(systemctl --user is-active "${u}" 2>/dev/null || true)"
    active="${active%%$'\n'*}"
    [[ -n "${active}" ]] || active="inactive"
    printf '%-36s installed=%-3s enabled=%-10s active=%s\n' "${u}" "${installed}" "${enabled}" "${active}"
  done
}

main() {
  if [[ $# -ne 1 ]]; then
    usage >&2
    exit 2
  fi

  case "$1" in
    --dry-run) cmd_dry_run ;;
    --apply) cmd_apply ;;
    --remove) cmd_remove ;;
    --status) cmd_status ;;
    -h|--help) usage ;;
    *)
      usage >&2
      exit 2
      ;;
  esac
}

main "$@"
