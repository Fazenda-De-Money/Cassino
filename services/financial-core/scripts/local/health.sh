#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"

mise exec -- pg_isready -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" >/dev/null
sync_commit="$(mise exec -- psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE" -Atc "SHOW synchronous_commit;")"
if [[ "$sync_commit" != "on" ]]; then
  echo "ERRO: synchronous_commit='${sync_commit}' (esperado 'on')" >&2
  exit 1
fi

redis_pong="$(mise exec -- redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping)"
if [[ "$redis_pong" != "PONG" ]]; then
  echo "ERRO: redis-cli ping='${redis_pong}'" >&2
  exit 1
fi

healthz="$(curl -fsS "http://${HTTP_ADDR}/healthz")"
readyz="$(curl -fsS "http://${HTTP_ADDR}/readyz")"
echo "postgres=up (synchronous_commit=${sync_commit})"
echo "redis=${redis_pong}"
echo "healthz=${healthz}"
echo "readyz=${readyz}"
