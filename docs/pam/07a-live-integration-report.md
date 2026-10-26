# Relatório de Integração ao Vivo 07A — PAM, Back-Office & Financial Core

Data: 2026-12-03
Terminal: Terminal 3 (`CORE_ZERO — MISSION 07A`, `LOCAL_ONLY = TRUE`)
Worktree: `/home/curto-circuito/Documentos/DEV/core-zero-t03-backoffice`

## 1. Análise de Compatibilidade HS256 (Terminal 3 ↔ Terminal 1)

Inspeção cruzada de `core-zero-financial-core/internal/auth/token.go`, `internal/api/server.go` e `docs/contracts/integration-contract.md` vs `apps/backoffice/src/lib/financial-core/*`:

- **Problema identificado na Missão 06B:** O adaptador enviava `X-API-Key` + `X-Actor-ID` sanitizado e esperava erros aninhados `{ error: { code, message } }`. A Missão 06A do Terminal 1 passou a exigir JWT `HS256` estrito em `Authorization: Bearer`, ignorando `X-Actor-ID` integralmente e retornando erros planos `{ code, error }`.
- **Solução implementada (`PR-T03-009` e `PR-T03-010`):**
  - `src/lib/financial-core/token.ts` (`import "server-only"`): emite JWT `HS256` (`alg=HS256`, `iss=core-zero-pam`, `aud=core-zero-financial-core`, `sub` validado `/^[a-zA-Z0-9._:-]{1,64}$/`, `role` em `player|service|admin`, `iat`/`exp` 60s, `jti`, `scopes`).
  - `src/lib/financial-core/client.ts`: cabeçalho `X-Actor-ID` **removido completamente**. Chamadas `player` exigem `FINANCIAL_CORE_TOKEN_SECRET` (nunca escalam para API key). Chamadas `admin` usam HS256 preferencialmente com fallback opcional para `FINANCIAL_CORE_ADMIN_API_KEY`.
  - `src/lib/financial-core/bff-service.ts`: trata `404` em conta online sem carteira no Core como `status: "CONNECTED"`, `dataOrigin: "LIVE_FINANCIAL_CORE"`, `wallet: null`, `walletProvisioned: false` (sem falso `0 FCRED`).

## 2. Endpoints Efetivamente Validados Contra `http://127.0.0.1:8080`

Validação em tempo real via `financial-core-live.test.ts` (2 usuários sintéticos isolados + `system:house`) e via servidor `http://127.0.0.1:3000`:

- `GET /healthz`, `GET /readyz` (`postgres=up`, `redis=up`)
- `GET /v1/owners/{owner_id}/wallet?currency=FCRED` (saldos disponíveis, reservados e posted)
- `GET /v1/wallets/{wallet_id}/entries` (histórico paginado por cursor)
- `GET /v1/transactions/{transaction_id}`, `GET /v1/reservations/{reservation_id}`, `GET /v1/reconciliations`
- BFF locais: `/api/v1/pam/wallet`, `/api/v1/pam/transactions`, `/api/v1/admin/dashboard`, `/api/v1/admin/services/health`, `/api/v1/admin/wallets`, `/api/v1/admin/reconciliation`, `/api/v1/admin/financial/*`.

## 3. Reais vs Mocks & Dependências entre Terminais

- **Testes reais contra `:8080`:** `financial-core-live.test.ts` (`3/3`), Playwright E2E (`2/2` com `:8080` ativo), e validação HTTP ao vivo `:3000 -> :8080`.
- **Mocks explícitos mantidos para falhas injetadas:** `MOCK_FINANCIAL_CORE_OPENAPI_SERVER` (`financial-core-contracts.test.ts` `4/4`, `financial-core-integration.test.ts` `8/8` para `unavailable_503`, `redis_degraded`, `timeout`, `invalid_json`, retry GET).
- **Dependências de outros terminais:** Terminal 2 (Game Engine `:8081`) e Terminal 4 (Payment Simulator `:8082`) exibidos no painel **Status dos Serviços Locais** como `NOT_CONFIGURED` enquanto `GAME_ENGINE_BASE_URL` / `PAYMENT_SIMULATOR_BASE_URL` não forem configuradas.
