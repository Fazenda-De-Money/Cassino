# Comparativo de Performance — Hot Wallet (`CORE_ZERO` Missão 06A)

Relatório comparativo entre o estado base (`feat/mission-01-financial-core` @ `c798462`) e a implementação otimizada do Terminal 1 (`feat/t01-pr-007-tests-benchmarks-audit`), mantendo todas as invariantes contábeis, ACID, idempotência, `synchronous_commit = on`, locks `FOR NO KEY UPDATE` no PostgreSQL e triggers/constraints integrais.

## 1. Ambiente e Hardware Medidos

- **CPU**: AMD Ryzen 7 5700G with Radeon Graphics (16 threads)
- **Memória RAM total**: 13.764 MB
- **OS / Arch**: `linux/amd64`
- **Go**: `go1.26.11`
- **Banco de Dados (fonte de verdade)**: PostgreSQL `17.12` (`synchronous_commit = on`, `pool_max_conns = 160` no benchmark / `64` em produção local)
- **Cache não financeiro**: Redis `8.12.0` (`127.0.0.1:6379`)
- **Carga HTTP**: Grafana `k6 v2.4.0`

## 2. Causas-Raiz Identificadas no Profiling Baseline

O diagnóstico via `cmd/profile` (`cpu.pprof`, `block.pprof`, `mutex.pprof`, `pg_stat_activity`, `pg_locks` e `EXPLAIN ANALYZE`) revelou quatro gargalos principais no cenário `1000_concurrent_hot_wallet`:

1. **Estouro de fila no `pgxpool` antes da contenda de banco**: 1.000 goroutines adquiriam conexões/transações concorrentes simultaneamente antes de aguardar o lock na linha da hot wallet, gerando `1526.44 s` (`99.41%`) do tempo de bloqueio (`block.pprof`) e `7887.06 ms` (`94.73%`) de atraso em mutex (`mutex.pprof`) em `pgxpool.(*Pool).Acquire`, além de `1730` locks `tuple AccessExclusiveLock` não concedidos e `861` `transactionid ShareLock` não concedidos no PostgreSQL.
2. **Índices redundantes e ausência de HOT updates em `wallets`**: a tabela possuía 5 índices (incluindo `idx_wallets_owner` duplicando `wallets_owner_currency_uniq` e `idx_wallets_account_id` duplicando `wallets_account_id_key`) sem reserva de espaço (`fillfactor`), impedindo atualizações Heap-Only Tuple eficientes.
3. **Trigger duplicado em `ledger_entries`**: existiam 3 triggers; `trg_ledger_tx_balanced_on_entry` reavaliava o somatório a cada linha inserida quando `trg_ledger_tx_balanced_on_tx` (`DEFERRABLE INITIALLY DEFERRED`) e `trg_ledger_entries_same_xact` já asseguram integridade transacional e imutabilidade.
4. **Round-trips SQL e serialização redundante dentro da janela crítica de lock**: `UpdateWalletBalances` e `InsertLedgerEntry` rodavam sequencialmente para múltiplas pernas, além de marshal JSON repetido e lookup descartado no Redis em `GetWallet`.

## 3. Otimizações Implementadas

- **Coordenador em memória ordenado por UUID (`PR-T01-002`)**: `walletLockCoordinator` serializa apenas pares conflitantes em ordem lexicográfica antes de `withTx` (respeitando `ctx.Done()`), liberando o `pgxpool` para carteiras não conflitantes sem remover `FOR NO KEY UPDATE` no banco.
- **Redução de alocação e cache local do Mint (`PR-T01-002`)**: cache em memória de `system:mint` por moeda, reutilização de JSON bytes já serializados e remoção de round-trip Redis descartado.
- **Tuning PostgreSQL + `sqlc` Pipeline (`PR-T01-003`)**: migration `000002` (remoção dos 2 índices duplicados em `wallets`, `fillfactor = 70` e remoção do trigger redundante por entry), `FOR NO KEY UPDATE OF w`, batches pipelined (`UpdateWalletBalancesBatch`, `InsertLedgerEntryBatch`) e queries `:exec` para idempotência/outbox/audit.

## 4. Comparativo Benchmark (`cmd/bench` — Antes vs Depois)

| Cenário | Baseline Throughput | Depois Throughput | Ganho | Baseline p99 | Depois p99 | Delta p99 |
|---|---:|---:|---:|---:|---:|---:|
| `100_concurrent_multi_wallet` | `439.76 ops/s` | `1691.06 ops/s` | `+284.5%` | `220.61 ms` | `57.30 ms` | `-74.0%` |
| `100_concurrent_hot_wallet` | `333.24 ops/s` | `582.64 ops/s` | `+74.8%` | `296.29 ms` | `169.31 ms` | `-42.9%` |
| `500_concurrent_multi_wallet` | `2070.93 ops/s` | `3039.69 ops/s` | `+46.8%` | `225.48 ms` | `152.39 ms` | `-32.4%` |
| `500_concurrent_hot_wallet` | `348.01 ops/s` | `526.36 ops/s` | `+51.2%` | `1422.89 ms` | `938.96 ms` | `-34.0%` |
| `1000_concurrent_multi_wallet` | `3150.06 ops/s` | `3880.65 ops/s` | `+23.2%` | `285.01 ms` | `242.28 ms` | `-15.0%` |
| `1000_concurrent_hot_wallet` | `364.74 ops/s` | `554.17 ops/s` | `+51.9%` | `2714.29 ms` | `1784.46 ms` | `-34.3%` |
| `10000_accumulated_mixed` | `769.90 ops/s` | `859.37 ops/s` | `+11.6%` | `1156.47 ms` | `819.70 ms` | `-29.1%` |

- **Erros inesperados e deadlocks**: `0` em todos os cenários (antes e depois).
- **Reconciliação pós-benchmark**: `PASSED`, `wallets_checked = 181`, `transactions_checked = 13378`, `reservations_checked = 3000`, `total_debits = 3700057200`, `total_credits = 3700057200`, `discrepancy_count = 0`, duração **`28 ms`** (vs `34 ms` no baseline).

## 5. Comparativo Profiling (`cmd/profile` & `pprof`)

| Indicador | Baseline (`baseline/summary.json`) | Depois (`after/summary.json`) | Observação |
|---|---:|---:|---|
| `hot_1000` throughput | `285.13 ops/s` (`3507.13 ms`) | `538.04 ops/s` (`1858.60 ms`) | `+88.7%` no harness de profiling |
| `mutex.pprof` total delay | `8325.67 ms` | `338.38 ms` | `-95.9%` de contenção em mutex Go |
| `block.pprof` total delay | `1535.53 s` | `1082.39 s` | Saiu de `pgxpool.Acquire` para fila ordenada em canal |
| `Lock/tuple` waits (PG) | `1511` amostras | `0` amostras | Apenas `CPU` + `IO/WalSync` (`16` amostras) |
| `Lock/transactionid` waits | `1040` amostras | `0` amostras | Locks não concedidos caíram de `2591` para `0` |
| `wallets` HOT updates | N/A | `2068 / 2068` (`100%`) | `fillfactor = 70` + `3` índices únicos apenas |
| `EXPLAIN ANALYZE` (`lock_wallets` / `list_entries` / `reconcile`) | — | `0.044 ms` / `0.338 ms` / `1.209 ms` | Sem spill em disco (`shared hit` exclusivo) |

Com `synchronous_commit = on` preservado em NVMe/disco local, cada transação em uma única hot wallet precisa serializar o `WalSync` do commit; com redução de 1 índice/trigger e pipeline SQL, o throughput de escrita serializada atingiu o teto físico de ~554 ops/s (~1.8 ms/commit) sem degradação sob 1.000 concorrentes.

## 6. Teste de Carga HTTP Local (`k6` contra `http://127.0.0.1:8080`)

Script: `scripts/bench/k6-wallet-load.js` (20 VUs concorrentes em 3 cenários durante 10s: `multi_wallet_transfers`, `hot_wallet_contention`, `two_phase_bet_cycle`).

- **Requisições HTTP totais**: `9594` (`949.39 req/s`)
- **Operações de ledger concluídas (`ledger_http_ops`)**: `9557` (`945.73 ops/s`)
- **Taxa de sucesso (`checks` + HTTP)**: `100.00%` (`9557 / 9557` checks OK, `0` falhas em `9594` reqs)
- **Latência HTTP**: `avg = 20.78 ms`, `med = 19.36 ms`, `p(90) = 46.55 ms`, `p(95) = 56.35 ms`, `max = 206.6 ms`
- **Reconciliação ao vivo após carga `k6`**: `PASSED`, `wallets_checked = 28`, `transactions_checked = 8447`, `reservations_checked = 1122`, `total_debits = 1200078680`, `total_credits = 1200078680`, `discrepancy_count = 0`, `duration_ms = 17`.
