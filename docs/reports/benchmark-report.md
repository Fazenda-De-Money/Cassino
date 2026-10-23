# Relatório de Benchmark (`k6`) — `CORE_ZERO`

**Data da medição:** 2026-12-03
**Ferramenta:** Grafana `k6` v2.4.0 (`mise exec k6@latest`)
**Alvo:** `dist/server.js` escutando em `127.0.0.1:3091` com SQLite WAL local temporário
**Script:** [`load/k6/core-zero-load.js`](../../load/k6/core-zero-load.js) executada por [`scripts/run-k6-benchmark.ts`](../../scripts/run-k6-benchmark.ts)
**Artefatos brutos:** [`reports/k6-summary.json`](../../reports/k6-summary.json) e [`reports/k6-postload-invariants.json`](../../reports/k6-postload-invariants.json)

---

## 1. Cenário e Configuração Executada

- **Perfil de carga:** `ramping-vus` de `2` até `15` VUs em `25s` (`5s` ramp-up `-> 10`, `15s` `-> 15`, `5s` ramp-down `-> 0`).
- **Operações exercitadas por iteração:**
  1. `GET /health`
  2. `POST /api/v1/auth/register` e `POST /api/v1/auth/login` (no `setup()`)
  3. `POST /api/v1/payments/intents` (`webhook_test`, `1000 FCT`)
  4. `POST /api/v1/webhooks/webhook_test` assinado via HMAC-SHA256 (`202 Accepted`)
  5. Reenvio duplicado idempotente do mesmo webhook (`200 duplicate_ignored`)
  6. Envio de webhook com assinatura inválida (`401` esperado via `http.expectedStatuses(401)`)
  7. `GET /api/v1/ledger/balance`, ciclo `reserve -> execute -> settle` (quando saldo >= 500) e `GET /api/v1/ledger/history`
- **Ajuste explícito de rate-limit para benchmark de vazão:** `RATE_LIMIT_MAX=50000`, `AUTH_RATE_LIMIT_MAX=50000`, `WEBHOOK_RATE_LIMIT_MAX=50000` (em uso normal padrão, os limites são `120`, `20` e `300` req/min).

---

## 2. Métricas Coletadas

| Métrica | Valor Medido | Threshold Configurado | Status |
| --- | --- | --- | --- |
| **Total de requisições HTTP (`http_reqs`)** | `16.976` (`675.67 req/s`) | — | OK |
| **Iterações completas** | `1.698` (`67.58 it/s`) | — | OK |
| **Checks aprovados (`checks`)** | `13.584 / 13.584` (**100.00%**) | `rate > 0.99` | **PASS** |
| **Latência média (`avg`)** | `9.51 ms` | — | OK |
| **Latência mediana (`med`)** | `5.64 ms` | — | OK |
| **Latência p90** | `23.51 ms` | — | OK |
| **Latência p95** | `30.03 ms` | `p(95) < 250 ms` | **PASS** |
| **Latência máxima (`max`)** | `138.18 ms` | — | OK |
| **Taxa de falhas HTTP inesperadas (`http_req_failed`)** | `0.00%` (`0 / 16.976`) | — | **PASS** |
| **Taxa de erros 5xx (`server_5xx_rate`)** | `0.00%` (`0 / 15.278`) | `rate == 0` | **PASS** |
| **Webhooks duplicados ignorados** | `1.698` | — | OK |
| **Webhooks inválidos rejeitados (`401`)** | `1.698` | — | OK |

---

## 3. Verificação Contábil Pós-Carga (`k6-postload-invariants.json`)

Após o encerramento do servidor e drenagem da fila do `WebhookWorker`, `verifyLedgerInvariants()` validou o banco SQLite gerado sob carga concorrente:

- `ok`: **`true`**
- `globalEntriesSum`: **`0`**
- `accountsChecked`: **`4`**
- `transactionsChecked`: **`5.090`**
- `payment_ops`: **`1.698`**
- `webhook_events`: **`1.698`**
- `game_rounds`: **`1.696`**
- `risk_events`: **`3.396`** (1.698 duplicatas + 1.698 assinaturas inválidas)

---

## 4. Gargalos e Observações Técnicas

1. **Descoberta durante o primeiro benchmark (`AUD-015`):** A primeira execução do `k6` falhou em `checks` (`64.15%`) porque `WEBHOOK_RATE_LIMIT_MAX` estava fixo em `300/min` no código da rota. A correção parametrizou o limite via `AppConfig` e segregou buckets entre tráfego assinado e não-assinado.
2. **Contenção de escrita em SQLite:** Mesmo com `PRAGMA journal_mode = WAL` e `busy_timeout = 5000`, escritas altamente concorrentes (`BEGIN IMMEDIATE`) serializam no arquivo único. Para cargas sustentadas acima da capacidade single-node de SQLite, seria necessária migração para PostgreSQL com particionamento/conexão pool (fora do escopo simulado atual).
