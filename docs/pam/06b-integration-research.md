# Investigação Técnica 06B — Integração BFF Back-Office & Financial Core

Data: 2026-12-03
Escopo: `apps/backoffice` (Next.js 16 App Router + TypeScript + SQLite PAM) integrando com `core-zero-financial-core` (Go HTTP API, `/home/curto-circuito/Documentos/DEV/core-zero-financial-core`).

## 1. Backend for Frontend (BFF) & Isolamento de Credenciais
- **Referências:** Next.js App Router (`vercel/next.js`), OWASP ASVS (V2/V4/V14).
- **Decisão:** Todo tráfego HTTP para `http://127.0.0.1:8080` sai exclusivamente de Route Handlers em `src/app/api/v1/**` e módulos server-side protegidos por `import "server-only"`. Componentes React Client (`"use client"`) jamais conhecem `FINANCIAL_CORE_BASE_URL` ou API keys (`FINANCIAL_CORE_CLIENT_API_KEY`, `FINANCIAL_CORE_ADMIN_API_KEY`).
- **Prevenção de vazamento:** Regra Semgrep customizada (`pam-forbid-next-public-secrets`) bloqueia qualquer referência `NEXT_PUBLIC_*` com credenciais ou configuração do Financial Core.

## 2. Adaptadores Server-Side, Timeout & Retry Seguro
- **Anti-SSRF:** `config.ts` valida a URL base permitindo apenas `http:` / `https:` em hosts loopback explícitos (`127.0.0.1`, `localhost`, `::1`), impedindo redirecionamento acidental para rede externa ou metadata endpoints.
- **Resiliência:** Requisições usam `AbortSignal.timeout(timeoutMs)` (padrão `2500ms`, clamped `[250ms..15000ms]`). Retries exponenciais curtos com jitter ocorrem **apenas** em chamadas idempotentes `GET` quando há falha transitória (`502/503/504/429` ou timeout), nunca duplicando mutações (`POST`/`PATCH`/`DELETE`).

## 3. Autorização Contextual (Session-Aware + BOLA/IDOR)
- Toda rota do BFF executa `authorizeRequest()` (verificação de JWT assinado, sessão ativa em SQLite, estado do usuário, permissão RBAC, CSRF em mutações e MFA step-up quando aplicável).
- **BOLA/IDOR em carteiras:** Rotas `/api/v1/pam/wallet` e `/api/v1/pam/transactions` derivam `owner_id` **exclusivamente** de `actor.userId` autenticado, ignorando qualquer `owner_id` ou `wallet_id` passado pelo cliente e validando consistência `wallet.owner_id === actor.userId` antes de retornar entradas.
- **Atribuição no Financial Core:** Chamadas administrativas propagam `X-Actor-ID` sanitizado com o identificador do operador autenticado e usam `FINANCIAL_CORE_ADMIN_API_KEY` apenas para leituras/operações autorizadas no RBAC do PAM; consultas de jogador usam `FINANCIAL_CORE_CLIENT_API_KEY`.

## 4. Validação de Contrato (Zod) & Divergências OpenAPI vs Go
Durante a inspeção cruzada entre `core-zero-financial-core/api/openapi.yaml` e `internal/api/server.go` / `internal/ledger/types.go`, foram identificadas divergências concretas tratadas via schemas Zod estritos em `src/lib/financial-core/contracts.ts`:
1. `GET /v1/owners/{owner_id}/wallet`: a spec não detalha qual role aceita, mas `server.go` exige `requireRole("client", "admin")`.
2. `GET /v1/reconciliations`: `openapi.yaml` omite response schema, enquanto `server.go` retorna `{ "items": ReconciliationReport[] }`.
3. `EntryHistoryPage.items`: `openapi.yaml` declara objeto genérico, mas `types.go` (`WalletHistoryItem`) envia `id`, `entry_uid`, `transaction_id`, `transaction_type`, `reference_id`, `description`, `direction`, `amount`, `currency`, `balance_after`, `created_at`.
4. `ReconciliationReport`: `types.go` inclui `discrepancies`, `started_at` e `finished_at` não detalhados no schema OpenAPI.

## 5. Separação Estrita de Origem de Dados & UI Resiliente
- **Proibido falso verde / zero artificial:** Nenhuma métrica ou saldo usa fallback silencioso para `0` quando o Financial Core está offline (`DISCONNECTED`), indisponível (`UNAVAILABLE`) ou com erro de contrato.
- Cada payload expõe metadados explícitos de origem (`LIVE_FINANCIAL_CORE`, `SIMULATED_PAM_LOCAL`, `UNAVAILABLE`, `DISCONNECTED`, `MISCONFIGURED`) e os painéis utilizam `DataSourceBadge`, `ErrorBoundary` React + `error.tsx` App Router e tabelas com `caption`, `aria-busy` e `aria-live="polite"`.

## 6. Performance de Dashboard & Contract Testing
- **Performance:** O `/backoffice` consome um único endpoint agregador `GET /api/v1/admin/dashboard`, que dispara `probeLocalServicesHealth` e consultas locais sem waterfall no browser. Listagem híbrida de carteiras usa concorrência limitada (`concurrency = 4`).
- **Contract Testing:** Para validar cenários onde `:8080` não está ativo ou apresenta falhas, utilizamos servidor HTTP local explícito (`MOCK_FINANCIAL_CORE_OPENAPI_SERVER`) capaz de simular `healthy`, `redis_degraded`, `unavailable_503`, `timeout`, `invalid_json`, `inconsistent_schema` e `flaky_once_503`, mantendo o servidor real e o modo offline igualmente testados.
