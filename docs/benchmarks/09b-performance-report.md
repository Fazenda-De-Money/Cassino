# Relatório de Performance e Análise `pprof` — Motor Experimental (Missão 09B)

- **Ambiente de medição:** Linux `amd64`, `AMD Ryzen 7 5700G with Radeon Graphics` (16 threads), Go `1.26.11`, comando idêntico pré e pós-otimização:
  `mise exec -- go test -run=^$ -bench='BenchmarkEngine_PlayRound_(InMemory|WAL|Parallel)$' -benchmem -count=5 ./internal/engine`
- **Política preservada:** Nenhuma otimização relaxou CSPRNG (`crypto/rand` + `HMAC-SHA256`), parity bits de `SpecDigest`/`ParamsDigest`/`OutcomeIntegrityHash`, proteção anti-vazamento em `audit.Logger`, double-entry no `ledger.Ledger` ou durabilidade WAL.

## 1. Comparação Mediana Antes vs Depois (`-count=5`)

| Benchmark | Baseline (`da8c975..`) | Otimizado (`394b672`) | Variação |
| --- | --- | --- | --- |
| `PlayRound_InMemory` | `38.160 ns/op` · `19.239 B/op` · `98 allocs/op` | `22.821 ns/op` · `11.351 B/op` · `54 allocs/op` | **-40,2% latência · -41,0% bytes · -44,9% allocs** |
| `PlayRound_WAL` | `91.652 ns/op` · `19.584 B/op` · `110 allocs/op` | `77.277 ns/op` · `12.293 B/op` · `66 allocs/op` | **-15,7% latência · -37,2% bytes · -40,0% allocs** |
| `PlayRound_Parallel` | `31.448 ns/op` · `18.771 B/op` · `105 allocs/op` | `15.436 ns/op` · `11.385 B/op` · `54 allocs/op` | **-50,9% latência · -39,3% bytes · -48,6% allocs** |

*(Referência histórica 06C: `37.411 ns/op`, `98 allocs/op` em memória; integração HTTP Financial Core p95 = `18,23 ms`.)*

## 2. Otimizações Aplicadas e Evidências de Paridade

1. **`RoundStore` e digests canônicos (`internal/engine/round.go`):** codificadores JSON canônicos diretos via `sync.Pool` em `ComputeParamsDigest` e `ComputeOutcomeIntegrityHash` (fallback automático para `encoding/json` fora de ASCII), validados **bit-a-bit** por `TestDigestParityBitForBitWithJSONMarshal`; `RoundStore.Save` reutiliza subestruturas imutáveis já isoladas (`BetParams`, `Outcome`) e atualiza `*prev` in-place nas transições mantendo `Clone()` completo para leitores externos.
2. **Auditoria WORM (`internal/audit/logger.go`, `internal/engine/engine.go`):** `computeEntryHash` direto sem alocar `json.NewEncoder` e fast-path `json.RawMessage` em `Append` (preservando `jsonHasForbiddenSeedKey`).
3. **Stream HMAC e Slots (`internal/rng/provider.go`, `internal/model/slots.go`):** `serverSeed [32]byte`, `drawsBuf [4]DrawRecord`, `msgBuf [256]byte` e `sumBuf [32]byte` inline em `HMACStream`, `macPool` por `seedPair`, e remoção de slice temporário em `evaluateSlotSymbols`.
4. **Ledger em memória (`internal/ledger/ledger.go`):** hashes de payload tipados com pool, staging em stack `[4]` em `postLocked` e cache interno de nomes `avail`/`reserved` por jogador.

## 3. Análise Honesta frente às Metas Experimentais e `pprof`

- **Metas propostas:** `< 15.000 ns/op` e `< 30 allocs/op` em memória (single-thread).
- **Resultado atingido:** `Parallel` alcançou `15.436 ns/op` (mínima `14.933 ns/op`); single-thread `InMemory` reduziu para `22.821 ns/op` e `54 allocs/op` (WAL `-40%` de allocs).
- **Por que parar em `54 allocs/op` (`pprof` pós-otimização):**
  - `19,04%` (`~10 allocs`): `time.Time.Format(RFC3339Nano)` por transição de estado (`PlayRound`), evento de auditoria e lançamento contábil.
  - `4` eventos na hash-chain WORM em memória + `4` strings `EntryHash` + `2` entradas `JournalEntry` + strings `Outcome.Symbols` / `Draws`.
  - Reduzir abaixo de `30 allocs/op` exigiria omitir timestamps auditáveis por fase ou fundir eventos da hash-chain WORM, violando a regra de não comprometer rastreabilidade, contratos ou integridade.
