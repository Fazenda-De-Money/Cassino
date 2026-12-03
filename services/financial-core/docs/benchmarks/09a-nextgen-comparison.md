# Benchmark Comparativo — CORE_ZERO NextGen (`09A + 09A.1`)

Todas as medições foram executadas localmente nesta estação Linux (`AMD Ryzen 7 5700G` — 16 threads, `13764 MB` RAM, Go `1.26.11`, PostgreSQL `17.12` com **`synchronous_commit = on`**, `pool_max_conns = 160` no `cmd/bench` e `cmd/batchbench`, Redis `8.12.0`).

## 1. Matriz Paramétrica de Microbatching (`cmd/batchbench`)

Arquivo fonte de evidência: `.runtime-nextgen/batch-matrix.json` (configuração ótima encontrada: `batch_size = 64`, `window_us = 2000` (`2 ms`), `synchronous_commit = on`).

| Varredura | Parâmetros (`batch` / `window` / `conc`) | Ops/s | p50 (ms) | p95 (ms) | p99 (ms) | Erros / Deadlocks |
| --- | --- | --- | --- | --- | --- | --- |
| `batch_size` | `1` / `2ms` / `500` | `647.93` | `721.51` | `805.90` | `807.93` | `0` / `0` |
| `batch_size` | `2` / `2ms` / `500` | `1089.16` | `446.02` | `458.51` | `461.94` | `0` / `0` |
| `batch_size` | `4` / `2ms` / `500` | `1560.18` | `305.37` | `329.13` | `330.68` | `0` / `0` |
| `batch_size` | `8` / `2ms` / `500` | `2121.62` | `219.23` | `249.56` | `250.14` | `0` / `0` |
| `batch_size` | `16` / `2ms` / `500` | `2660.26` | `183.72` | `190.78` | `191.36` | `0` / `0` |
| `batch_size` | `32` / `2ms` / `500` | `2740.01` | `170.82` | `196.56` | `198.44` | `0` / `0` |
| `batch_size` | `64` / `2ms` / `500` | `3102.62` | `142.44` | `165.49` | `165.93` | `0` / `0` |
| `window_us` | `64` / `0.5ms` / `500` | `2948.41` | `158.15` | `179.69` | `179.96` | `0` / `0` |
| `window_us` | `64` / `1ms` / `500` | `3136.55` | `142.66` | `163.69` | `163.98` | `0` / `0` |
| `window_us` (`ótimo`) | `64` / `2ms` / `500` | **`3185.21`** | `138.93` | `160.28` | **`160.67`** | `0` / `0` |
| `window_us` | `64` / `5ms` / `500` | `2920.25` | `159.06` | `181.63` | `182.76` | `0` / `0` |
| `window_us` | `64` / `10ms` / `500` | `3021.14` | `142.78` | `163.76` | `166.57` | `0` / `0` |
| Concorrência `10` | `baseline` (`batch=1`) vs `batch=64, 2ms` | `551.20` vs `1425.32` | `17.24` vs `6.85` | — | `41.95` vs `8.67` | `0` / `0` |
| Concorrência `100` | `baseline` vs `batch=64, 2ms` | `513.87` vs `2835.28` | `185.76` vs `23.58` | — | `209.47` vs `44.59` | `0` / `0` |
| Concorrência `1000` | `baseline` vs `batch=64, 2ms` | `539.87` vs **`3005.71`** | `1818.62` vs `323.66` | — | `1903.14` vs **`349.90`** | `0` / `0` |

Reconciliação pós-matriz: `PASSED` (`wallets_checked = 5`, `transactions_checked = 19802`, `total_debits = 200019800 == total_credits`, `discrepancy_count = 0`).

## 2. Comparação `cmd/bench` — Modo Padrão vs `HotLaneBatcher` (`batch=64, window=2ms`)

| Cenário (`cmd/bench`) | Padrão `ops/s` (p99 ms) | NextGen `HotLaneBatcher` `ops/s` (p99 ms) | Ganho Throughput | Redução p99 |
| --- | --- | --- | --- | --- |
| `100_concurrent_multi_wallet` | `1685.57` (`58.16 ms`) | **`2326.06`** (`42.90 ms`) | `1.38x` | `-26.2%` |
| `100_concurrent_hot_wallet` | `537.04` (`184.33 ms`) | **`2949.75`** (`33.79 ms`) | **`5.49x`** | **`-81.7%`** |
| `500_concurrent_multi_wallet` | `2163.30` (`219.87 ms`) | **`7872.09`** (`62.34 ms`) | **`3.64x`** | **`-71.6%`** |
| `500_concurrent_hot_wallet` | `525.78` (`939.81 ms`) | **`2684.23`** (`184.65 ms`) | **`5.11x`** | **`-80.4%`** |
| `1000_concurrent_multi_wallet` | `3185.84` (`294.09 ms`) | **`12580.17`** (`77.66 ms`) | **`3.95x`** | **`-73.6%`** |
| `1000_concurrent_hot_wallet` | `516.71` (`1912.55 ms`) | **`2873.39`** (`344.78 ms`) | **`5.56x`** | **`-82.0%`** |
| `10000_accumulated_mixed` | `888.74` (`783.00 ms`) | `835.21` (`283.34 ms`) | `0.94x` (misto inclui reservas/estornos) | **`-63.8%`** |

Ambas as execuções encerraram com `RunReconciliation`: `status = PASSED`, `wallets_checked = 181`, `transactions_checked = 13378`, `reservations_checked = 3000`, `total_debits = 3700057200 == total_credits`, `discrepancy_count = 0`, `deadlocks_delta = 0`.

## 3. Microbenchmark de Ordenação de Locks (`BenchmarkSortedUniqueUUIDs`)

Substituição de bubble sort $O(N^2)$ com alocação de strings em `internal/ledger/service.go` por `slices.SortFunc(bytes.Compare)` + `slices.Compact` (`internal/ledger/sort_bench_test.go`):

- `n=2`: `29.11 ns/op`, `32 B/op`, `1 allocs/op`
- `n=16`: `394.0 ns/op`, `256 B/op`, `1 allocs/op`
- `n=64`: `2531 ns/op`, `1024 B/op`, `1 allocs/op`
- `n=256`: `13930 ns/op`, `4096 B/op`, `1 allocs/op`

## 4. Teste de Carga HTTP Live em Instância Isolada (`http://127.0.0.1:8180`)

Execução com `CORE_ZERO_HOT_BATCH_ENABLED=true CORE_ZERO_HOT_BATCH_MAX_SIZE=64`, Postgres 17 em `:5433` (`corezero_nextgen`, `synchronous_commit=on`) e Redis 8 em `:6380`, executando `scripts/bench/k6-wallet-load.js` (`20 VUs`, `10.1s`):

- Total de requisições: `17521` (`1734.71 req/s`)
- `checks_succeeded`: `100.00%` (`17484 / 17484`), `http_req_failed`: `0.00%` (`0 / 17521`)
- Latência HTTP: `avg = 11.31 ms`, `med = 10.44 ms`, `p90 = 17.49 ms`, `p95 = 20.41 ms`, `max = 80.81 ms`
- Reconciliação imediata pós-`k6`: `status = PASSED`, `wallets_checked = 28`, `transactions_checked = 16031`, `reservations_checked = 1465`, `total_debits = 1200137955 == total_credits`, `discrepancy_count = 0`, `duration_ms = 30`.
