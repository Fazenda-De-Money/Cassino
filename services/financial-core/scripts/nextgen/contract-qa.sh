#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

export CORE_ZERO_PORT="${CORE_ZERO_PORT:-8182}"
export PGPORT="${PGPORT:-5434}"
export REDIS_PORT="${REDIS_PORT:-6381}"
export PGDATABASE="${PGDATABASE:-corezero_contract_qa}"
export RUNTIME_DIR="${ROOT_DIR}/.runtime-nextgen/contract-qa"

# Garante que nunca usa as portas do ambiente estável (8080/5432/6379).
if [[ "$CORE_ZERO_PORT" == "8080" || "$PGPORT" == "5432" || "$REDIS_PORT" == "6379" ]]; then
  echo "ERRO: contract-qa não pode usar portas estáveis (8080/5432/6379)." >&2
  exit 1
fi

cleanup() {
  "${ROOT_DIR}/scripts/nextgen/stop.sh" >/dev/null 2>&1 || true
  rm -rf "$RUNTIME_DIR"
}
trap cleanup EXIT

rm -rf "$RUNTIME_DIR"
"${ROOT_DIR}/scripts/nextgen/start.sh"

source "${ROOT_DIR}/scripts/nextgen/env.sh"

# Regressões direcionadas de contrato (M8BVAf / surrogate / auth em /owners/{owner_id}/wallet).
st101_code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "http://${HTTP_ADDR}/v1/wallets" \
  -H 'Content-Type: application/json' -H "X-API-Key: ${CORE_ZERO_ADMIN_API_KEY}" -H 'Idempotency-Key: qa-st101' \
  --data-raw '{"owner_id":"qa-nul","metadata":{"k":"a\u0000b"}}')"
[[ "$st101_code" == "400" ]] || { echo "ERRO ST101: esperado 400, obtido ${st101_code}" >&2; exit 1; }

st103_code="$(curl -s -o /dev/null -w '%{http_code}' "http://${HTTP_ADDR}/v1/owners/qa-unauth/wallet")"
[[ "$st103_code" == "401" ]] || { echo "ERRO ST103: esperado 401 sem auth, obtido ${st103_code}" >&2; exit 1; }

uvx schemathesis run "http://${HTTP_ADDR}/openapi.yaml" \
  --checks not_a_server_error,status_code_conformance,content_type_conformance,response_schema_conformance,negative_data_rejection \
  --header "X-API-Key: ${CORE_ZERO_ADMIN_API_KEY}" \
  --max-examples 15 \
  --seed 42
