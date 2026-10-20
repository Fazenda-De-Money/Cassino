# Relatório de Integração 06B — Back-Office & Financial Core

Data: 2026-12-03
Terminal: Terminal 3 (`CORE_ZERO — MISSION 06B`, escopo local-only)
Worktree: `/home/curto-circuito/Documentos/DEV/core-zero-t03-backoffice`

## 1. Arquitetura BFF Implementada

A integração entre `apps/backoffice` (Next.js 16 App Router) e o serviço Financial Core (`/home/curto-circuito/Documentos/DEV/core-zero-financial-core`, Go HTTP API) foi construída integralmente no lado servidor:

- `src/lib/financial-core/config.ts` (`import "server-only"`): leitura de `FINANCIAL_CORE_BASE_URL`, `FINANCIAL_CORE_CLIENT_API_KEY`, `FINANCIAL_CORE_ADMIN_API_KEY`, timeout e retries, com proteção anti-SSRF restrita a loopback (`127.0.0.1`, `localhost`, `::1`).
- `src/lib/financial-core/contracts.ts`: schemas Zod alinhados simultaneamente ao OpenAPI 3.1.0 (`api/openapi.yaml`) e aos DTOs Go reais (`internal/ledger/types.go` / `internal/api/server.go`).
- `src/lib/financial-core/client.ts` (`import "server-only"`): cliente HTTP com `AbortSignal.timeout`, retry exponencial curto **apenas** para `GET`, propagação sanitizada de `X-Actor-ID` e separação de credenciais (`client` vs `admin`).
- `src/lib/financial-core/bff-service.ts` (`import "server-only"`): agregador híbrido para dashboard, carteiras (concorrência limitada = 4 com fail-fast offline), extrato do jogador, reconciliação e trilhas `ADMIN_FINANCIAL_CORE_QUERY`.

## 2. Rotas Integradas

### Novas rotas administrativas (leitura BFF)
- `GET /api/v1/admin/services/health` (`admin:dashboard:read`)
- `GET /api/v1/admin/financial/owners/[ownerId]/wallet` (`admin:wallets:read`)
- `GET /api/v1/admin/financial/wallets/[walletId]/entries` (`admin:transactions:read`)
- `GET /api/v1/admin/financial/transactions/[id]` (`admin:transactions:read`)
- `GET /api/v1/admin/financial/reservations/[id]` (`admin:transactions:read`)

### Rotas existentes enriquecidas sem quebra de compatibilidade
- `GET /api/v1/pam/wallet` e `GET /api/v1/pam/transactions` (derivam `owner_id` exclusivamente de `actor.id` após guard 6-point + verificação `resourceOwnerId`).
- `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/wallets`, `GET /api/v1/admin/reconciliation`.

## 3. Divergências OpenAPI vs Go Tratadas

1. `GET /v1/owners/{owner_id}/wallet`: `api/openapi.yaml` não especifica role requerida, mas `internal/api/server.go` exige `requireRole("client", "admin")`.
2. `GET /v1/reconciliations`: `openapi.yaml` omite schema de resposta; `server.go` retorna `{ "items": ReconciliationReport[] }`.
3. `EntryHistoryPage.items`: `openapi.yaml` declara `type: object` genérico; `types.go` (`WalletHistoryItem`) envia `id`, `entry_uid`, `transaction_id`, `transaction_type`, `reference_id`, `description`, `direction`, `amount`, `currency`, `balance_after`, `created_at`.
4. `ReconciliationReport`: `types.go` inclui `discrepancies`, `started_at` e `finished_at`.

## 4. Separação Real vs Simulado vs Indisponível

- Dados locais em SQLite sempre carregam `SIMULATED_PAM_LOCAL`.
- Dados do Financial Core em operação carregam `LIVE_FINANCIAL_CORE`.
- Serviço offline, sem credencial ou em erro retorna `DISCONNECTED`, `MISCONFIGURED` ou `UNAVAILABLE` via `DataSourceBadge` + `AlertBanner` — **nunca** fabricando saldo `0 FCRED` artificial.

## 5. Escopo de Validação

- Como `127.0.0.1:8080` permaneceu offline durante a janela de execução no host local, a conformidade completa de contrato foi validada contra `MOCK_FINANCIAL_CORE_OPENAPI_SERVER` (`tests/unit/financial-core-contracts.test.ts` + `tests/integration/financial-core-integration.test.ts`), e o comportamento `DISCONNECTED`/`MISCONFIGURED` real foi validado ao vivo em `http://127.0.0.1:3000` e no E2E Playwright.
