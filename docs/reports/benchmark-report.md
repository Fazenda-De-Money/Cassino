# Relatório de Benchmark (`k6`) — `CORE_ZERO`

**Data da medição:** 2026-12-03
**Ferramenta:** Grafana `k6` v2.4.0 (`mise exec k6@latest`)
**Artefatos brutos:** `reports/k6-summary.json`, `reports/k6-postload-invariants.json`, `reports/k6-progressive-report.json`

---

## 1. Comparativo da Reprodução Baseline (`15 VUs / 25s`, `local_unit_only`)

Execução via [`scripts/run-k6-benchmark.ts`](../../scripts/run-k6-benchmark.ts) + [`load/k6/core-zero-load.js`](../../load/k6/core-zero-load.js) reproduzindo exatamente o cenário da Missão 04 em `127.0.0.1:3091`:

| Métrica | Medição Anterior (Missão 04) | Reprodução Atual (Missão 06D) | Status |
| --- | --- | --- | --- |
| **Total de requisições HTTP (`http_reqs`)** | `16.976` (`675,67 req/s`) | **`17.206` (`684,17 req/s`)** | **PASS** |
| **Checks aprovados (`checks`)** | `13.584 / 13.584` (**100.00%**) | **`13.768 / 13.768` (100.00%)** | **PASS** |
| **Latência média (`avg`)** | `9,51 ms` | **`9,32 ms`** | **PASS** |
| **Latência mediana (`med`)** | `5,64 ms` | **`6,08 ms`** | **PASS** |
| **Latência `p95`** | `30,03 ms` | **`28,02 ms`** | **PASS** |
| **Taxa de falhas HTTP inesperadas** | `0,00%` | **`0,00%` (`0 / 17.206`)** | **PASS** |
| **Taxa de erros `5xx` (`server_5xx_rate`)** | `0,00%` | **`0,00%` (`0 / 15.485`)** | **PASS** |
| **Invariantes contábeis pós-carga** | `ok: true` (`5.090` txs, soma `0`) | **`ok: true` (`5.159` txs, soma `0`)** | **PASS** |

*Ajuste explícito em benchmark:* `RATE_LIMIT_MAX=50000`, `AUTH_RATE_LIMIT_MAX=50000`, `WEBHOOK_RATE_LIMIT_MAX=50000` (limites produtivos padrão do laboratório são `120`, `20` e `300` req/min).

---

## 2. Cargas Progressivas (`5 -> 15 -> 30 VUs` em `26s`, Missão 06D)

Script [`load/k6/core-zero-progressive.js`](../../load/k6/core-zero-progressive.js) orquestrado por [`scripts/run-k6-progressive.ts`](../../scripts/run-k6-progressive.ts).

> **Ressalva metodológica obrigatória:** O cenário `financial_core_mock` executou contra o servidor HTTP mock loopback em memória (`FinancialCoreMockServer`), sem Postgres/Redis reais nem benchmark simultâneo dos Terminais 1 e 2. Os resultados não devem ser extrapolados diretamente para o throughput do cluster PostgreSQL do Financial Core sem medição integrada autorizada.

| Dimensão Observada | `local_unit_only` (SQLite WAL) | `financial_core_mock` (Antes da Otimização) | `financial_core_mock` (Pós-Otimização) |
| --- | --- | --- | --- |
| **HTTP Requests (`http_reqs`)** | `14.962` (`573,55 req/s`) | `21.762` (`833,88 req/s`) | **`21.928` (`840,28 req/s`)** |
| **Checks aprovados** | `14.960 / 14.960` (`100%`) | `21.760 / 21.760` (`100%`) | **`21.926 / 21.926` (`100%`)** |
| **HTTP `p(95)` geral** | `33,19 ms` | `15,58 ms` | **`15,50 ms`** |
| **Latência do Webhook (`p95`)** | `26,85 ms` | `11,99 ms` | **`11,80 ms`** |
| **Criação de Intent (`p95`)** | `37,64 ms` | `17,48 ms` | **`17,36 ms`** |
| **Erros `5xx`** | `0,00%` | `0,00%` | **`0,00%`** |
| **Operações criadas (`payment_ops`)** | `7.480` | `10.880` | **`10.963`** |
| **Drenagem do Worker após `k6`** | **`1 ms`** (`7.480/7.480 DONE`) | `15.025 ms` (`2.999/10.880 DONE`) | `15.028 ms` (**`9.747/10.963 DONE`**) |
| **Fila pendente ao fim de 15s (`jobs_pending`)** | **`0`** | `7.881` | **`1.216`** (DLQ `0`) |
| **Tempo de Reconciliação pós-carga** | **`583 ms`** | `86.703 ms` (`86,7s`) | **`4.324 ms` (`4,32s` — 20x menor)** |
| **Divergências não explicadas** | `0` | `0` | **`0`** |
| **CPU do processo orquestrador (User/Sys)** | `129,5 ms / 27,9 ms` | — | `2.203,3 ms / 488,2 ms` |

---

## 3. Investigação dos 10 Pontos de Performance (Seção 16)

1. **Latência do webhook (`/api/v1/webhooks/:provider`):** persistência *inbox-first* respondeu `202 Accepted` com `p95 = 11,80 ms`–`26,85 ms` mesmo sob 30 VUs (`420 webhooks/s`).
2. **Tempo de processamento:** em `local_unit_only` é puramente síncrono no SQLite WAL (`0` fila acumulada ao fim do teste); em `financial_core`, cada confirmação exige chamadas HTTP `GET/POST /v1/wallets` + `POST /v1/grants` ao Financial Core.
3. **Contenção de banco:** em `local_unit_only`, as transações `BEGIN IMMEDIATE` no SQLite concorrendo com rounds + worker elevaram `http_req_duration p95` para `33,19 ms` vs `15,50 ms` quando a ingestão apenas gravava o *inbox*.
4. **Concorrência dos workers:** o worker padrão (`interval = 50ms`, `batch = 10` -> teto `200 jobs/s`) saturava abaixo dos `417 webhooks/s` do estágio `30 VUs`, deixando `7.881` jobs pendentes em 15s; ajustar o tick padrão em `src/webhooks/worker.ts` e `src/server.ts` para **`25ms / batch 50`** aumentou a vazão em 3,25x (`9.747` jobs drenados na mesma janela).
5. **Tamanho das filas e backpressure:** `getWebhookQueueStats()` monitora `pending`, `processing`, `retrying`, `expiredLeases` e `openDlq`; `webhook_jobs.next_run_at` e `RetryBudget` limitam explosão de retentativas sem derrubar ingestão (`0%` 5xx).
6. **Serialização:** `Zod` + `JSON.parse` + validação HMAC se mantiveram estáveis sem bloqueios relevantes de event loop.
7. **Consumo de CPU e Memória:** monitorado continuamente via `RuntimeMetricsTracker` (`/api/v1/admin/runtime-status`: `rssMb`, `heapUsedMb`, `httpP95Ms`, `webhookP95Ms`), sem vazamento de memória nem sockets presos após correção de `closeAllConnections()` no mock de teste.
8. **Tempo de reconciliação (otimização validada):** na primeira execução (`task-746`), `reconciliation-cross.ts` consultava `/v1/owners/{id}/wallet` e `/v1/wallets/{id}/entries` para cada operação sem cache, levando **`86.703 ms`** sobre 10.880 itens. A introdução de `ReconciliationRunCache` escopado por execução (`createReconciliationRunCache()`) reduziu o tempo para **`4.324 ms` (melhoria de 20x)** com `0` divergências não explicadas.
