# Relatório de Testes Financeiros Efetivos vs. Simulados (`CORE_ZERO` — Missão 08B)

## 1. Separação Explícita de Modos de Execução

| Modo | Identificador QA | Alvo Real | Uso Autorizado |
| --- | --- | --- | --- |
| **Mock HTTP Loopback** | `isolated_mock` / `financial_core_mock` | `FinancialCoreMockServer` em memória | Testes unitários, E2E herméticos, smoke, contratos, DLQ e benchmark `k6` progressivo |
| **Probe Loopback Read-Only** | `live_read_only` | `GET 127.0.0.1:8080/readyz` e `127.0.0.1:8082/ready` | Monitoramento contínuo (`cp status`, `cp health`, `cp doctor`) |
| **Integração Efetiva `FCRED`** | `live_financial_core` | Financial Core real em `127.0.0.1:8080` + PostgreSQL/Redis locais (`Terminal 1`) | Suíte dedicada `LIVE_FINANCIAL_CORE_TESTS=1` com titulares efêmeros isolados |

> O benchmark otimizado da Missão 06D (`840,28 req/s`, `p95 = 15,50ms`) utilizou `financial_core_mock` e **não** é equiparado a benchmark ou escrita em carga contra o PostgreSQL do Terminal 1.

---

## 2. Execução Efetiva Verificada (`tests/system/live-financial-core.test.ts`)

- **Comando:** `LIVE_FINANCIAL_CORE_TESTS=1 npx vitest run tests/system/live-financial-core.test.ts` (com credenciais loopback carregadas de `core-zero-financial-core/scripts/local/env.sh` via subshell sem impressão em log).
- **Resultado:** **`1` arquivo / `1` teste aprovado (`89ms`)** contra Financial Core ativo em `127.0.0.1:8080` (`ledgerMode = "financial_core"`).
- **Cenários comprovados com moedas estritamente fictícias (`FCRED`):**
  1. Provisionamento de carteira isolada para `playerA` e emissão de `intent` fictício (`webhook_test`, `1200`).
  2. Verificação de transação real via `GET /v1/transactions/{id}` e saldo em `GET /v1/owners/{ownerId}/wallet` (`1200 FCRED`).
  3. Idempotência de webhook duplicado (`200 duplicate_ignored`), preservando liquidação única.
  4. Estorno real via `POST /v1/transactions/{id}/reverse` a partir de webhook `payment.reversed`, retornando saldo de `playerA` para `0`.
  5. Recuperação de falha transiente via DLQ (`webhook_dlq -> replayDlqItem`), seguida de estorno compensatório para saldo final `0`.
  6. Reconciliação cross-service via `POST /api/v1/admin/reconciliation/run` (`financialCoreChecked >= 2`, `unexplainedDivergences === 0`).
  7. Isolamento entre usuários (`playerB` bloqueado com `403` no intent de `playerA`, sem criação de carteira para `playerB`).
- **Execução padrão offline (`pnpm test` sem `LIVE_FINANCIAL_CORE_TESTS=1`):** suíte permanece explicitamente marcada como `skipped` (`1 skipped`) para não depender de estado externo nem gerar ruído no banco ativo do Terminal 1.
