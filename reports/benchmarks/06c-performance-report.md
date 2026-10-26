# Relatório de Performance e Memória — Missão 06C (Terminal 2)

Ambiente local: Linux `amd64`, CPU `AMD Ryzen 7 5700G with Radeon Graphics`, Go toolchain via `mise`.

## 1. Comparativo Antes vs Depois (`BenchmarkEngine_PlayRound_*`, `-benchmem`)

| Benchmark | Antes (`ns/op`) | Depois (`ns/op`) | Delta Tempo | Antes (`B/op`) | Depois (`B/op`) | Delta Bytes | Antes (`allocs/op`) | Depois (`allocs/op`) | Delta Allocs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `BenchmarkEngine_PlayRound_InMemory-16` | 59216 | 37411 | -36.8% | 28891 | 19054 | -34.0% | 331 | 98 | -70.4% |
| `BenchmarkEngine_PlayRound_WAL-16` | 119585 | 91525 | -23.5% | 41399 | 19533 | -52.8% | 367 | 110 | -70.0% |
| `BenchmarkEngine_PlayRound_Parallel-16` | 39825 | 35099 | -11.9% | 28139 | 19483 | -30.8% | 291 | 105 | -63.9% |
| `BenchmarkEngine_PlayRound_DurableWAL-16` | N/A | 5454535 | baseline fsync | N/A | 19150 | baseline fsync | N/A | 120 | baseline fsync |

### Otimizações aplicadas
1. **`internal/audit/logger.go`:** substituição do `json.Unmarshal` recursivo em `Append` pelo scanner streaming zero-alloc `jsonHasForbiddenSeedKey` (mantendo fallback `json.Unmarshal` apenas para chaves com escape `\`), além de `sync.Pool` de `*bytes.Buffer` em `computeEntryHash` e escrita JSONL em disco.
2. **`internal/rng/provider.go`:** `HMACStream.refillBlock` usando buffer de stack `[256]byte` + `strconv.AppendUint` e `mac.Sum(sumBuf[:0])`, além de pré-alocação `draws` com capacidade `3`.
3. **`internal/engine/engine.go` & `round.go`:** structs tipados para payloads de auditoria (removendo `map[string]any` no hot path), hash FNV-1a inline zero-alloc em `lockRound`, e `walBufPool` (`sync.Pool`) em `RoundStore.Save` com checksum em buffer de stack.

## 2. Análise de Durabilidade (`InMemory` vs `WAL Buffered` vs `DurableWAL`)

- **In-Memory (`37.4 µs/op`):** sem persistência em disco; útil apenas para testes/simulações.
- **WAL Buffered (`91.5 µs/op`):** adiciona gravação JSONL checksumed em página de kernel sem `fsync` explícito por operação.
- **DurableWAL (`5.45 ms/op`, ~183 RPS sequencial em SSD local):** executa 4 `fsync` obrigatórios por rodada (`nonce WAL` + `CREATED` + `RESERVED` + `OUTCOME_GENERATED`/`SETTLED`) garantindo sobrevivência imediata a crash pós-sorteio, com apenas `120 allocs/op` (`19.1 KB/op`).

## 3. Achados de `pprof` (após otimizações)

Perfis coletados com `-cpuprofile`, `-memprofile`, `-mutexprofile` e `-blockprofile`:

- **CPU (`7620ms` amostras totais):** `encoding/json.structEncoder.encode` (`31.76%` cum), `encoding/json.appendCompact` (`11.68%` flat), `runtime.tryDeferToSpanScan` (`6.30%`), `crypto/internal/fips140/sha256.blockSHANI` (`4.86%`).
- **Memória (`alloc_space` / `alloc_objects`):** `encoding/json.Marshal` (`27.20%` bytes), `audit.(*Logger).Append` (`15.12%`), `RoundRecord.Clone` (`14.00%` / `15.56%` objetos), `ledger.(*Ledger).postLocked` (`12.58%`).
- **Mutex & Block (`22.20s` delay total de mutex em paralelo):** `audit.(*Logger).Append` concentra `82.46%` da contenção sob carga concorrente (cadeia hash-chain estritamente sequencial é gargalo esperado por design para garantir monotonicidade do `seq` e `prev_hash`).

## 4. Integração Distribuída Real (Financial Core + PG17 + `k6`)

### 4.1 Teste de Integração Ao Vivo (`TestIntegration_LiveFinancialCoreAndPG17`, 50 rodadas sequenciais via HTTP + WAL fsync + PG17 `synchronous_commit=on`)
- **p50:** `13.381932 ms`
- **p95:** `18.233302 ms`
- **p99:** `27.329325 ms`
- **Throughput:** `69.77 RPS`
- **Reconciliação PG17 pós-execução (`POST /v1/reconciliations`):** `status="PASSED"`, `discrepancy_count=0`.

### 4.2 Teste de Carga Local `k6` (`load/game-engine-smoke.js` contra `game-engine-server` `127.0.0.1:8081` + `core-zero-financial-core` + PG17)
- **Cenário:** `5 VUs`, `8s`, `fsync=on` em todos os WALs e `synchronous_commit=on` no PG17.
- **Iterações (rodadas end-to-end):** `993` completas (`123.63 iter/s`).
- **Requisições HTTP:** `1013` (`126.12 req/s`), `http_req_failed=0.00%` (`0/1013`), `checks=100.00%` (`2006/2006`).
- **Latência HTTP (`http_req_duration`):** `min=195.82µs`, `avg=19.28ms`, `med=17.8ms`, `p(90)=24.58ms`, `p(95)=30.71ms`, `p(99)=65.83ms`, `max=83.68ms`.
- **Reconciliação contábil PG17 pós-carga:** `status="PASSED"`, `wallets_checked=4`, `transactions_checked=1514`, `reservations_checked=993`, `total_debits=10201220`, `total_credits=10201220`, `discrepancy_count=0` (`4ms`).
