# Investigação Técnica 06A — Profiling de Hot Wallet e Gargalos (`CORE_ZERO`)

**Diretório:** `/home/curto-circuito/Documentos/DEV/core-zero-financial-core`
**Base analisada:** commit `c798462` (`feat/mission-01-financial-core`)
**Executor:** [`cmd/profile/main.go`](../../cmd/profile/main.go) contra PostgreSQL 17.12 (`synchronous_commit = on`) e Redis 8.12.0.

---

## 1. Verificação das Referências Técnicas

| Referência | Estado | Relevância e Decisão para o `CORE_ZERO` |
|---|---|---|
| `github.com/tigerbeetle/tigerbeetle` | Verificada | Explica a física de *hot accounts*: serializar em memória antes do I/O evita contenção caótica de threads/locks. Aplicável no Go via coordenador por carteira em memória mantendo PostgreSQL como fonte de verdade. |
| `github.com/jackc/pgx` | Verificada | Em uso (`v5.13.0`). O `heap.pprof` mostrou `37,13%` do espaço em uso no `stmtcache.NewLRUCache` por conexão (`MaxConns=160`) e `13,44%` de CPU acumulada em `ExtendedQueryBuilder.Build` devido ao número de round-trips por transação. |
| `github.com/jackc/pgxpool` | **HTTP 404** (absorvido em `jackc/pgx/v5/pgxpool`) | O subpacote vive dentro de `github.com/jackc/pgx/v5/pgxpool`. `MaxConnLifetime`, `MaxConnIdleTime` e `HealthCheckPeriod` devem ser explicitados para evitar conexões ociosas/presas sob burst. |
| `github.com/uber-go/automaxprocs` | Verificada | Go `1.26.11` já é nativamente *cgroup-aware* para `GOMAXPROCS` em containers Linux; em host Ryzen 7 5700G (`16` threads), o perfil de CPU não mostrou saturação de schedulers Go (CPU busy em hot wallet foi `16,37%`), portanto não é necessário adicionar dependência extra. |
| `github.com/valyala/fasthttp` | Verificada | **Descartada a troca:** o gargalo medido não está no parser HTTP (`net/http`), mas sim na contenção de fila de locks no PostgreSQL (`~350 ops/s` hot vs `~3.250 ops/s` multi). Trocar `net/http` por `fasthttp` quebraria interfaces padrão e OTel sem ganho no caminho crítico. |
| `github.com/grafana/k6` | Verificada (instalado via `mise` v2.4.0) | Utilizada para validar o fluxo HTTP completo sob carga em `127.0.0.1:8080`. |

---

## 2. Dados Reais do Baseline de Profiling

Execução real de `1000_concurrent_hot_wallet` vs `1000_concurrent_multi_wallet` via `cmd/profile`:
- **`hot_1000`:** `3.507,13 ms` (**`285,13 ops/s`**)
- **`multi_1000`:** `307,51 ms` (**`3.251,91 ops/s`**) — **11,4× mais rápido** que hot wallet.

### 2.1 Go `pprof` (CPU, Mutex, Block, Heap)
1. **Block profile (`1535,53 s` acumulados):** **`99,13%` (`1522,13 s`)** em `runtime.selectgo` <- `semaphore.(*Weighted).Acquire` <- `puddle/v2.(*Pool).Acquire` <- `pgxpool.(*Pool).BeginTx`. Centenas de goroutines abrem transação antes de coordenar acesso à carteira quente, prendendo conexões do pool enquanto aguardam locks no PostgreSQL.
2. **Mutex profile (`8325,67 ms` acumulados):** **`94,73%` (`7887,06 ms`)** dentro de `pgxpool.(*Pool).Acquire` (`puddle/v2`).
3. **Heap profile (`21.224,92 kB` em uso):** `37,13%` (`7.881,42 kB`) em `pgx/v5/internal/stmtcache.NewLRUCache` e `24,20%` (`5.135,51 kB`) em `runtime.mallocgc`.

### 2.2 PostgreSQL `pg_stat_activity`, `pg_locks` e Metadados
1. **Wait events (`pg_stat_activity`) na hot wallet:**
   - `Lock | tuple`: **1.511 amostras**
   - `Lock | transactionid`: **1.040 amostras**
   - `IO | WalSync`: **13 amostras** (durabilidade síncrona `synchronous_commit = on` preservada)
   - `CPU | running`: **18 amostras**
2. **Locks não concedidos (`pg_locks`, `granted = false`):**
   - `tuple | AccessExclusiveLock`: **1.730 amostras**
   - `transactionid | ShareLock`: **861 amostras**
3. **Índices duplicados encontrados em `wallets`:**
   - `idx_wallets_owner` é duplicata exata de `wallets_owner_currency_uniq`.
   - `idx_wallets_account_id` é duplicata exata de `wallets_account_id_key`.
4. **Triggers redundantes em `ledger_entries` (`3` triggers):**
   - `trg_ledger_tx_balanced_on_entry` dispara a função `verify_ledger_transaction_balanced()` em cada linha inserida em `ledger_entries`, duplicando o trabalho já garantido no `COMMIT` pelo `trg_ledger_tx_balanced_on_tx`.
5. **Round-trips SQL dentro do lock de linha:**
   - `postDoubleEntry` executa ~10 round-trips sequenciais (`TryInsertIdempotencyKey`, `LockWalletsByIDs FOR UPDATE`, `2× UpdateWalletBalances`, `InsertLedgerTransaction`, `2× InsertLedgerEntry`, `InsertOutboxEvent`, `InsertAuditEvent`, `CompleteIdempotencyKey`) enquanto mantém a linha de `wallets` bloqueada.

---

## 3. Plano de Melhorias Derivado das Evidências

1. **PR-T01-002 (Go):** Coordenador de locks ordenado em memória por `wallet_id` (reduz espera no `pgxpool` e fila de `pg_locks` sem abrir mão de `FOR NO KEY UPDATE` no Postgres), cache do ID imutável de `system:mint`, eliminação de marshaling JSON redundante e remoção de chamada Redis descartada em `GetWallet`.
2. **PR-T01-003 (PostgreSQL):** Remoção dos 2 índices duplicados em `wallets`, `fillfactor = 70` para *HOT updates*, remoção do trigger duplicado `trg_ledger_tx_balanced_on_entry` mantendo `trg_ledger_tx_balanced_on_tx`, `FOR NO KEY UPDATE`, e batching SQL via `unnest` (`UpdateWalletsBalancesBatch`, `InsertLedgerEntriesBatch`) + queries `:exec`.
