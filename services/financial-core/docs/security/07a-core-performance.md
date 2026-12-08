# Estudo de Performance, Profiling e Otimizações (`CORE_ZERO` — Missão `07A`)

- **Worktree:** `core-zero-t01-nextgen` (`feat/t01-pr-045` -> `PR-T01-046`)
- **Hardware & Engine:** Linux `x86_64`, `16` CPUs, `Go 1.26.11`, `PostgreSQL 17.12`, `synchronous_commit = on`, `pgxpool MaxConns = 64`.
- **Invariantes preservados:** `FORCE ROW LEVEL SECURITY` nas `10` tabelas (`40` policies), `aud` única, scopes, revogação PG fail-closed (`503`), idempotência, `guard_wallet_identity()`, `0` superuser/`BYPASSRLS`.

## 1. Metodologia Reproduzível (`cmd/hardenedbench` + `scripts/nextgen/bench-hardened.sh`)

- **Comando:** `./scripts/nextgen/bench-hardened.sh .runtime-nextgen/benchmarks/<arquivo>.json`
- **Dataset sintético:** `64` carteiras player (`1_000_000 FCRED` cada), `500` registros em `revoked_tokens` (metade ativa, metade expirada), `500` transferências iniciais + `100` reservas, seguido de `ANALYZE`.
- **Execução controlada:** warm-up descartado (`20–40` ops) + **`3` repetições independentes** no mesmo PostgreSQL 17 com os 3 perfis lado a lado (`baseline_api_key`, `baseline_player_jwt`, `hardened_player_jwt`), coletando `p50`, `p95`, `p99`, vazão (mediana e média), CPU user/sys, heap/RSS, `pg_locks`, `deadlocks` e `pgxpool.Stat()`.
- **Referências consultadas (`core-zero-research/upstream/`):** `pgx` (`batch.go`: redução de RTT via `SendBatch`), `tigerbeetle` (`docs/ARCHITECTURE.md`: amortização de fsync/transações), `blnk` (`SKIP LOCKED`, pooling), `formance/ledger`, `toxiproxy` e `k6`. *Nota: o repositório fonte do `postgres` não estava clonado localmente; o comportamento do planejador foi inspecionado diretamente no PG 17.12 via `EXPLAIN (ANALYZE, BUFFERS)`.*

## 2. Diagnóstico dos Gargalos na Base `06A` (`07a-before.json`)

1. **Transação extra pré-voo (`426 µs` mediano):** `Transfer` e `Reserve` executavam `GetWalletForActor` em transação separada antes da transação ACID principal, elevando `pgxpool_acquire_delta` para `3x` no perfil endurecido (`687` vs `231` no `seq_c1`).
2. **Revogação sem pipeline (`143 µs` mediano, `199 µs` `p95`):** `PGRevocationStore.IsRevoked` realizava 4 round-trips sequenciais (`BeginTx`, `set_tx_context`, `SELECT EXISTS`, `Commit`).
3. **Inserção sequencial Outbox + Audit:** 2 execuções sequenciais em cada transação de escrita.
4. **`EXPLAIN (ANALYZE, BUFFERS)` — Inlining bloqueado em RLS:** as wrappers `fc_sec.current_actor_role()`/`id()` possuíam `SET search_path = ''`, bloqueando inline no PG 17 e gerando `9–15` avaliações `InitPlan` não-inlineáveis por consulta (`0.035–0.087 ms` cada; `ledger_tx_player` `1.242 ms`, `ledger_entries_player` `2.290 ms`, `wallet_select_player` `0.311 ms`).

## 3. Otimizações Aplicadas (`PR-T01-046`)

1. **Pipeline de Revogação em 1 RTT (`c0de926`, `internal/auth/revocation.go`):** `IsRevoked` envia `BEGIN READ ONLY` + `set_tx_context` + `SELECT EXISTS` + `COMMIT` via único `conn.SendBatch`, com rollback/fechamento seguro de conexão em caso de falha e retorno fail-closed `ErrRevocationUnavailable`.
2. **Eliminação da Transação Extra + Batch Outbox/Audit (`e50f214`, `internal/ledger/service.go`, `tx.go`, `internal/db/hardened_batch.go`):** cache limitado em memória apenas do vínculo imutável `walletID -> ownerID` (garantido no banco por `guard_wallet_identity()` e `REVOKE UPDATE (owner_id)`), preCheck síncrono dentro da mesma transação ACID antes de `TryInsertIdempotencyKey` em cache miss, checagem redundante de ownership na linha travada `FOR NO KEY UPDATE` e `InsertOutboxAndAuditBatch` em 1 RTT.
3. **Expressões RLS Inlineáveis + Índice (`60eb2b1`, `migrations/000006`):** `CREATE INDEX idx_wallet_reservations_dest` + `ALTER POLICY` nas `40` policies usando diretamente as built-ins C `(SELECT pg_catalog.current_setting('app.actor_role', true))` e `(SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), ''))` mantendo semântica fail-closed idêntica (`NULL` -> falso).

## 4. Comparativo Verificado: Antes (`07a-before.json`) × Depois (`07a-after.json`)

### 4.1 Decomposição por Estágio

| Estágio Medido | Antes (`07a-before`) | Depois (`07a-after`) | Ganho |
| --- | ---: | ---: | ---: |
| `Verifier.Verify` (`p50`) | `5,861 ns` | `5,851 ns` | estável (`~6 µs`) |
| `PGRevocationStore.IsRevoked` (`p50` / `p95`) | `143 µs` / `199 µs` | `64 µs` / `90 µs` | **`-55.2%`** / `-54.8%` |
| `fc_sec.set_tx_context` (`p50`) | `39 µs` | `40 µs` | estável |
| `GetWalletForActor` (`p50`) | `426 µs` | `195 µs` | **`-54.2%`** (eliminado no hit de `Transfer`/`Reserve`) |
| `Service.Transfer` direto (`p50`) | `3.492 ms` | `2.008 ms` | **`-42.5%`** |

### 4.2 Cenários HTTP (`hardened_player_jwt` Antes × Depois × Baselines)

| Cenário (`3` reps) | Hardened Antes (`p50`/`p95`/`p99` \| `ops/s`) | Hardened Depois (`p50`/`p95`/`p99` \| `ops/s`) | Baseline API Key Depois (`p50` \| `ops/s`) | Ganho Hardened |
| --- | --- | --- | --- | --- |
| `seq_c1` (`N=200`, `C=1`) | `4.517` / `6.030` / `12.114 ms` \| `210.7 ops/s` | **`2.247` / `2.954` / `4.869 ms` \| `418.1 ops/s`** | `1.908 ms` \| `511.9 ops/s` | **`-50.3%` `p50` \| `+98.4%` vazão** |
| `multi_c8` (`N=320`, `C=8`) | `9.290` / `15.518` / `19.654 ms` \| `814.7 ops/s` | **`3.357` / `4.445` / `4.670 ms` \| `2259.7 ops/s`** | `2.967 ms` \| `2448.0 ops/s` | **`-63.9%` `p50` \| `+177.4%` vazão** |
| `hot_c16` (`N=200`, `C=16`) | `50.928` / `65.896` / `76.342 ms` \| `299.3 ops/s` | **`34.369` / `56.136` / `63.516 ms` \| `421.2 ops/s`** | `30.253 ms` \| `529.3 ops/s` | **`-32.5%` `p50` \| `+40.7%` vazão** |
| `reads_c8` (`N=320`, `C=8`) | `1.029` / `1.344` / `1.546 ms` \| `7554.0 ops/s` | **`0.555` / `0.976` / `1.240 ms` \| `13153.4 ops/s`** | `0.416 ms` \| `16810.9 ops/s` | **`-46.1%` `p50` \| `+74.1%` vazão** |

- **Recursos & Locks (`multi_c8` Hardened Depois):** CPU user `190.4 ms`, sys `89.8 ms`, Heap `5.84 MB`, RSS `39.12 MB`, `pgxpool_acquire` caiu de `982` -> `650` (e `seq_c1` `687` -> `433`), `waiting_locks = 0`, `deadlocks_delta = 0`. Reconciliação final: `PASSED` (`67` carteiras, `7394` txs, `0` discrepâncias).

### 4.3 `EXPLAIN (ANALYZE, BUFFERS)` sob `cz_fc_runtime` (`FORCE RLS`)

| Consulta | Execução Antes (`ms`) | Execução Depois (`ms`) | Ganho / Plano Observado |
| --- | ---: | ---: | --- |
| `revoked_tokens_lookup` | `0.049` | **`0.014`** | `3.5x` (`Index Scan revoked_tokens_pkey`) |
| `wallet_select_player` | `0.311` | **`0.102`** | `3.0x` (`InitPlan` inline caiu para `0.000-0.001 ms`) |
| `lock_wallets_service` | `0.165` | **`0.045`** | `3.7x` (`LockRows` abaixo de `0.052 ms` do baseline) |
| `ledger_entries_player` | `2.290` | **`1.072`** | `2.1x` (`Bitmap Index Scan` + `Index Only Scan`) |
| `ledger_tx_player` | `1.242` | **`0.073`** | `17.0x` (`Index Scan ledger_transactions_pkey`) |
| `wallet_reservation_player` | `0.357` | **`0.027`** | `13.2x` (`Index Scan wallet_reservations_pkey`) |

## 5. Limitações Metodológicas

1. Benchmark executado em loopback (`127.0.0.1`) no mesmo host da instância PostgreSQL 17, sem jitter/latência WAN ou múltiplas réplicas.
2. Dataset sintético (`64` carteiras, `500` tokens revogados) com buffer pool aquecido em memória (`shared hit` integral). Em produção multi-nó, o lookup `IsRevoked` terá latência adicional de RTT de rede entre aplicação e PostgreSQL; o ganho de `pgx.Batch` (4 RTTs -> 1 RTT) torna-se ainda mais relevante com latência de rede real.
3. Os `12,185` linhas Go e `hot_c16` continuam naturalmente limitados pela serialização física na mesma linha de carteira (`FOR NO KEY UPDATE` + `synchronous_commit=on`), conforme esperado para consistência estrita sem batching opt-in ativo.
