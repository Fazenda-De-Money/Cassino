# PoC 1 — Hot Wallet Micro-Batching ACID em PostgreSQL 17 (Missão 07C)

Prova de conceito isolada em `/home/curto-circuito/Documentos/DEV/core-zero-research/experiments/hot-wallet-microbatch/` usando instância efêmera dedicada do PostgreSQL 17 em porta aleatória loopback (`synchronous_commit = on`), sem qualquer contato com o runtime ativo (`127.0.0.1:8080`/`5432`) nem relaxamento de durabilidade ou triggers contábeis.

## 1. Desenho Experimental (Seção 14)

- **Baseline (`baseline_batch1`)**: `1.000` transferências concorrentes contra uma única hot wallet executando 1 transação ACID por transferência, mantendo `FOR NO KEY UPDATE`, `idempotency_keys`, `ledger_transactions`, 2× `ledger_entries` com trigger `DEFERRABLE` (`verify_ledger_tx_balanced`), `outbox_events` e `audit_events`.
- **Hipótese**: como o gargalo físico residual de uma única hot wallet com `synchronous_commit = on` é o custo serializado de `WalSync` por commit (~`2 ms`), coalescer até `K` transferências convergentes por janela curta (`2–4 ms`) em 1 transação ACID reduzirá `K` fsyncs para `1` sem comprometer partidas dobradas, idempotência individual ou isolamento entre pagadores.
- **Alteração testada**: `microBatchProcessor` com lane dedicada por hot wallet, lotes máximos `{8, 16, 32}`, pré-validação individual de idempotência/saldo simulado antes de enfileirar writes via `pgx.Batch` e coalescing de múltiplos débitos/créditos em 1 `UPDATE wallets` por carteira no lote.
- **Ambiente de teste**: Linux `amd64`, `AMD Ryzen 7 5700G` (16 threads), `Go 1.26.11`, PostgreSQL `17.12` efêmero (`max_connections=220`, `shared_buffers=128MB`, `synchronous_commit=on`, `wallets fillfactor=70`).
- **Critério de aceite**: ganho >= `2x` sobre baseline `batch=1`, `0` deadlocks, `0` erros inesperados, `discrepancy_count == 0`, `SUM(DEBIT) == SUM(CREDIT)` e prova em `-race` de isolamento contra falha parcial (um pagador sem saldo não invalida pagadores válidos no mesmo lote).

## 2. Resultados Medidos (`benchmarks/poc1-hot-wallet-microbatch.json`)

| Modo | Batch / Janela | Throughput | Ganho vs Baseline | p50 | p95 | p99 | CPU Go (User+Sys) | Heap Delta | Reconcile | Discrepâncias / Deadlocks |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `baseline_batch1` | `1 / 0 ms` | `474.45 ops/s` | `1.00x` | `1219.08 ms` | `2020.92 ms` | `2085.28 ms` | `477.20 ms` | `33369 KB` | `2.54 ms` | `0 / 0` |
| `microbatch_8_2ms` | **`8 / 2 ms`** | **`2227.28 ops/s`** | **`4.69x` (`+369.4%`)** | **`216.94 ms`** | **`424.48 ms`** | **`444.01 ms` (`-78.7%`)** | **`111.90 ms` (`-76.5%`)** | `19802 KB` (`-40.7%`) | `2.30 ms` | **`0 / 0`** |
| `microbatch_16_2ms` | `16 / 2 ms` | `2096.22 ops/s` | `4.42x` | `230.07 ms` | `453.11 ms` | `468.97 ms` | `94.03 ms` | `19312 KB` | `3.17 ms` | `0 / 0` |
| `microbatch_32_4ms` | `32 / 4 ms` | `1889.95 ops/s` | `3.98x` | `260.70 ms` | `500.85 ms` | `518.01 ms` | `75.13 ms` | `18753 KB` | `4.33 ms` | `0 / 0` |

## 3. Prova de Isolamento & Invariantes (`go test -race -v ./...`)

- `TestMicroBatch_PartialFailureIsolationAndIdempotency`: **PASS** (`0.83s` sob `-race`).
  - Lote misto com 3 requisições simultâneas (`40` saldo suficiente, `250` saldo insuficiente, `60` saldo suficiente): somente o item inválido retornou `errInsufficientFunds`; os dois válidos confirmaram (`hot_wallet_actual = 100`).
  - Repetição da chave idempotente com payload idêntico retornou `nil`; payload alterado (`Amount: 41`) retornou `errIdempotencyConflict`.
  - Reconciliação final: `total_debits = 100`, `total_credits = 100`, `discrepancy_count = 0`.

## 4. Limitações Conhecidas

1. **Trade-off de latência sob carga muito baixa (`1` req isolada)**: quando não há outros pagadores na janela, o lote aguarda até `window_ms` (`2 ms`) antes de dar flush (aceitável apenas em modo opt-in ou ativado dinamicamente sob fila na `wallet`).
2. **Escopo por instância**: o coalescing em memória otimiza contenção por instância; em múltiplas réplicas horizontais, o roteamento por `hot_wallet_id` (consistent hashing) ou sharding `system:house:0..N-1` maximiza a eficiência.
3. **Falha transiente de SQL**: um erro inesperado de commit (ex.: serialização) falha todo o micro-lote e exige retry no loop do lote ou chamador.
