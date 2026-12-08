# Relatório de Benchmark 01 — Financial Core (`CORE_ZERO`)

**Data de execução (UTC):** `2026-12-03T19:45:36Z`  
**Executor:** [`cmd/bench/main.go`](../../cmd/bench/main.go)

---

## 1. Hardware e Condições de Execução

| Parâmetro | Valor medido |
|---|---|
| **CPU** | AMD Ryzen 7 5700G with Radeon Graphics (`16` vCPUs / threads, `amd64`) |
| **Memória RAM total** | `13.764 MB` |
| **Sistema Operacional** | `linux/amd64` |
| **Go** | `go1.26.11` |
| **PostgreSQL** | `PostgreSQL 17.12` (`conda-forge`, binários reais via `mise`) |
| **Modo de ambiente** | `local_mise_pg17_redis8` |
| **`synchronous_commit`** | `on` (durabilidade WAL síncrona preservada) |
| **Pool `pgxpool` MaxConns** | `160` (`max_connections = 250` no PostgreSQL) |

> **Nota de transparência:** Todos os números abaixo foram medidos diretamente em execução real contra PostgreSQL 17.12 com `synchronous_commit = on`. Nenhum resultado foi extrapolado ou estimado.

---

## 2. Resultados por Cenário

| Cenário | Ops | Concorrência | Duração (ms) | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) | Erros | Pico Locks | Pico Waiting Locks | Deadlocks |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `100_concurrent_multi_wallet` | 100 | 100 | 227,40 | 439,76 | 100,93 | 197,25 | 220,61 | 0,00% | 1.550 | 83 | 0 |
| `100_concurrent_hot_wallet` | 100 | 100 | 300,08 | 333,24 | 153,43 | 286,01 | 296,29 | 0,00% | 1.457 | 89 | 0 |
| `500_concurrent_multi_wallet` | 500 | 500 | 241,44 | 2.070,93 | 130,58 | 209,85 | 225,48 | 0,00% | 2.603 | 146 | 0 |
| `500_concurrent_hot_wallet` | 500 | 500 | 1.436,74 | 348,01 | 764,49 | 1.374,99 | 1.422,89 | 0,00% | 2.185 | 158 | 0 |
| `1000_concurrent_multi_wallet` | 1.000 | 1.000 | 317,45 | 3.150,06 | 134,42 | 248,33 | 285,01 | 0,00% | 2.254 | 136 | 0 |
| `1000_concurrent_hot_wallet` | 1.000 | 1.000 | 2.741,65 | 364,74 | 1.417,70 | 2.622,83 | 2.714,29 | 0,00% | 2.071 | 158 | 0 |
| `10000_accumulated_mixed` | 10.000 | 64 | 12.988,63 | 769,90 | 19,28 | 233,23 | 1.156,47 | 0,00% | 1.023 | 63 | 0 |

### 2.1 Consumo de CPU e Memória do Processo Go

| Cenário | Go CPU User (ms) | Go CPU Sys (ms) | CPU Busy Host (%) | Heap Alloc (MB) | RSS Processo Go (MB) |
|---|---:|---:|---:|---:|---:|
| `100_concurrent_multi_wallet` | 104,17 | 79,86 | 36,13% | 16,12 | 41,71 |
| `100_concurrent_hot_wallet` | 61,16 | 39,77 | 15,96% | 16,94 | 45,74 |
| `500_concurrent_multi_wallet` | 307,60 | 212,26 | 71,54% | 25,56 | 63,34 |
| `500_concurrent_hot_wallet` | 298,00 | 166,57 | 15,90% | 26,01 | 67,83 |
| `1000_concurrent_multi_wallet` | 627,15 | 315,24 | 74,18% | 18,55 | 65,95 |
| `1000_concurrent_hot_wallet` | 578,92 | 332,53 | 16,37% | 27,71 | 71,14 |
| `10000_accumulated_mixed` | 6.097,19 | 3.486,77 | 19,18% | 20,66 | 69,14 |

> Nota: Em `10000_accumulated_mixed`, 40% das operações de negócio executam 2 transações ACID sequenciais (reserva+captura, reserva+liberação, transferência+estorno), totalizando ~14.000 transações de ledger no período de `12,99 s` (~1.078 tx/s com `synchronous_commit = on`).

---

## 3. Reconciliação Contábil Pós-10.000 Operações

| Métrica | Valor |
|---|---|
| **Status** | `PASSED` |
| **Carteiras verificadas** | `181` |
| **Transações verificadas** | `13.378` |
| **Reservas verificadas** | `3.000` |
| **Total de débitos** | `3.700.057.200` |
| **Total de créditos** | `3.700.057.200` |
| **Divergências** | `0` |
| **Tempo de reconciliação** | `34 ms` |

---

## 4. Análise Técnica dos Resultados

1. **Escala Multi-Wallet vs Saturação Hot-Wallet:**
   - Em carteiras distribuídas (`multi_wallet`), o throughput escalou de `439,76 ops/s` (100 concorrentes) para **`3.150,06 ops/s`** (1.000 concorrentes), mantendo p99 em `285,01 ms` e **0 deadlocks** graças à ordenação determinística de locks por UUID.
   - Em *hot wallet* única (todas as goroutines disputando a mesma linha `wallets`), o throughput saturou entre **`333,24` e `364,74 ops/s`**, com latência p99 crescendo linearmente conforme o tamanho da fila (`296,29 ms` -> `1.422,89 ms` -> `2.714,29 ms`).
2. **Zero Deadlocks e Zero Perda de Integridade:** Em todos os 7 cenários (incluindo contenção extrema de 1.000 goroutines simultâneas na mesma carteira), `pg_stat_database.deadlocks` teve delta **`0`**, taxa de erro **`0,00%`** e a reconciliação final fechou com **`0` divergências em `34 ms`**.
3. **Implicação Arquitetural (ADR-0001):** O PostgreSQL 17 atende com folga cargas de múltiplos milhares de ops/s distribuídas entre carteiras de jogadores. O ponto de inflexão documentado para eventual adoção do **TigerBeetle** ocorre quando uma única *hot account* (ex.: `system:house`) precisar sustentar > 350 escritas/s com p99 < 100 ms.
