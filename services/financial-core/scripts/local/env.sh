#!/usr/bin/env bash
set -euo pipefail

CORE_ZERO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export CORE_ZERO_ROOT

export CORE_ZERO_HOST="${CORE_ZERO_HOST:-127.0.0.1}"
export CORE_ZERO_PORT="${CORE_ZERO_PORT:-8080}"
export HTTP_ADDR="${CORE_ZERO_HOST}:${CORE_ZERO_PORT}"

export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGUSER="${PGUSER:-postgres}"
export PGDATABASE="${PGDATABASE:-corezero}"

export REDIS_HOST="${REDIS_HOST:-127.0.0.1}"
export REDIS_PORT="${REDIS_PORT:-6379}"

export RUNTIME_DIR="${CORE_ZERO_ROOT}/.runtime"
export PGDATA="${RUNTIME_DIR}/pgdata"
export REDIS_DIR="${RUNTIME_DIR}/redis"
export LOG_DIR="${RUNTIME_DIR}/logs"
export PID_DIR="${RUNTIME_DIR}/pids"
export BIN_PATH="${CORE_ZERO_ROOT}/bin/core-zero"

export DATABASE_URL="${DATABASE_URL:-postgres://${PGUSER}@${PGHOST}:${PGPORT}/${PGDATABASE}?sslmode=disable}"
export REDIS_ADDR="${REDIS_ADDR:-${REDIS_HOST}:${REDIS_PORT}}"

# Credenciais sintéticas restritas a localhost para integração local dos Terminais 2 e 3.
export CORE_ZERO_CLIENT_API_KEY="${CORE_ZERO_CLIENT_API_KEY:-core-zero-local-client-key}"
export CORE_ZERO_ADMIN_API_KEY="${CORE_ZERO_ADMIN_API_KEY:-core-zero-local-admin-key}"
export CORE_ZERO_TOKEN_SECRET="${CORE_ZERO_TOKEN_SECRET:-core-zero-local-dev-hs256-secret-32b}"
export CORE_ZERO_TOKEN_ISSUER="${CORE_ZERO_TOKEN_ISSUER:-core-zero-pam}"
export CORE_ZERO_TOKEN_AUDIENCE="${CORE_ZERO_TOKEN_AUDIENCE:-core-zero-financial-core}"

pid_alive() {
  local pidfile="$1"
  if [[ -f "$pidfile" ]]; then
    local pid
    pid="$(head -n 1 "$pidfile" | tr -d '[:space:]')"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

port_in_use() {
  local port="$1"
  ss -ltnH "sport = :${port}" 2>/dev/null | grep -q .
}
