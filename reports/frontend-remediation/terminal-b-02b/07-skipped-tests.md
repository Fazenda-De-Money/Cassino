# 07 — Análise dos 3 Testes Skipped do Backoffice

Arquivo: `apps/backoffice/tests/integration/financial-core-live.test.ts` (suíte Vitest do Backoffice reportou `12 passed (12)` arquivos, `55 passed | 3 skipped (58)`).

## Condição de Guard Observada no Código (`lines 24-28, 73-88`)

Os 3 casos dentro de `describe("Live Integration & HS256 AuthZ vs Financial Core (127.0.0.1:8080)")` dependem simultaneamente de:
1. Variável de ambiente `FINANCIAL_CORE_TOKEN_SECRET` configurada;
2. Resposta HTTP 2xx em `GET http://127.0.0.1:8080/readyz` (Go Financial Core ativo acoplado ao PostgreSQL 17 e Redis);
3. Sem `RUN_LIVE_FC_TESTS=1`, o `beforeAll` deixa `canRun = false` e cada `it()` chama `ctx.skip()`.

## Inventário dos 3 Casos Ignorados

| # | Linha | Nome do Teste | Dependência / Serviço Necessário | Motivo Real do Skip | Risco Não Coberto na Branch B |
|---|---|---|---|---|---|
| 1 | `160` | `reads real FCRED wallet balance, reserved amount, paginated entries and rejects BOLA/X-Actor-ID spoofing` | Backoffice PAM + Financial Core Go (`:8080`) + Postgres 17 + Redis | Sem `FINANCIAL_CORE_TOKEN_SECRET` e `:8080/readyz` desligado no ambiente isolado do Terminal B | Contrato ponta-a-ponta vivo PAM -> FC para leitura FCRED e rejeição real BOLA/spoofing `x-actor-id` |
| 2 | `184` | `verifies real Go Financial Core enforcement on BOLA, expired/tampered JWTs and admin-only routes` | Binário Go Financial Core (`:8080`) | Idem | Validação ao vivo no Go HTTP handler de assinaturas HS256 adulteradas, `alg=none`, `iss` inválido e `exp` expirado |
| 3 | `224` | `enforces admin vs support vs player RBAC and validates live dashboard, wallets, tx, reservation and reconciliation` | Backoffice PAM + Financial Core Go (`:8080`) + Postgres 17 | Idem | Fluxo administrativo vivo de dashboard, owner wallet, ledger entries, reservations e reconciliation |

## Critério para `INTEGRATION-01` (Terminal C)

Na branch integrada com a stack completa loopback (`Postgres 17 + Redis + Financial Core + Backoffice`), executar com `RUN_LIVE_FC_TESTS=1 FINANCIAL_CORE_TOKEN_SECRET=... FINANCIAL_CORE_BASE_URL=... npx vitest run tests/integration/financial-core-live.test.ts` sem alterar nenhum teste.
