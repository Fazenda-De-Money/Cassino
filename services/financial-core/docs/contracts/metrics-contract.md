# Contrato de Métricas e Observabilidade (`CORE_ZERO` NextGen)

Todas as métricas são expostas em `GET /metrics` (autenticação `RoleAdmin`) via OpenTelemetry + Prometheus exporter e obedecem estritamente às regras de **baixa cardinalidade** (proibidos rótulos com `wallet_id`, `owner_id`, `actor_id`, `reference_id`, `idempotency_key` ou credenciais).

## Catálogo de Métricas Exportadas

| Nome Prometheus / OTel | Tipo | Atributos Permitidos | Significado Operacional |
| --- | --- | --- | --- |
| `corezero_operation_duration_ms` | Histogram (`ms`) | `operation`, `result` (`success` \| `error`) | Latência ponta a ponta por operação do ledger/API. |
| `corezero_operations_total` | Counter | `operation` | Tráfego total processado por operação. |
| `corezero_errors_total` | Counter | `operation`, `error_type` | Contagem de erros por categoria de domínio. |
| `corezero_db_pool_used_pct` | Observable Gauge (`%`) | `resource="pgxpool"` | Saturação de conexões adquiridas no pool PostgreSQL. |
| `corezero_hot_batch_size` | Histogram | — | Tamanho efetivo dos micro-lotes executados pelo `HotLaneBatcher`. |
| `corezero_hot_batch_wait_ms` | Histogram (`ms`) | — | Tempo de espera na fila somado à execução ACID do lote. |
| `corezero_hot_batch_tx_total` | Counter | `result` (`ok` \| `error`) | Quantidade de transferências individuais resolvidas dentro de lotes. |
| `corezero_hot_batch_rejected_total` | Counter | `reason` (`queue_full` \| `closing` \| `max_lanes_fallback`) | Rejeições por backpressure ou desvios de fallback do batcher. |
| `corezero_outbox_dispatch_total` | Counter | `outcome` (`published` \| `retry` \| `dead_letter` \| `fenced`) | Resultado dos despachos do `OutboxRelay` em 3 etapas. |
| `corezero_outbox_backlog` | Observable Gauge | `status` | Quantidade mais recente de eventos outbox por estado. |
| `corezero_reconciliation_discrepancies_total` | Counter | — | Discrepâncias detectadas pela reconciliação (`esperado = 0`). |
| `corezero_idempotency_pruned_total` | Counter | — | Chaves expiradas removidas de `idempotency_keys` pelo worker de retenção. |

## Verificação Automatizada

- Teste de contrato em `internal/telemetry/metrics_contract_test.go` (`TestMetricsContract_PrometheusExportAndLowCardinality`) valida presença de todas as famílias esperadas e ausência de atributos de alta cardinalidade ou segredos.
