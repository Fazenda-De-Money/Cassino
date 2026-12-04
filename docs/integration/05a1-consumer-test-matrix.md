# Matriz de Validação e Testes do Consumidor (Missão 05A.1)

> **Escopo:** 4 modelos congelados (`roulette_eu`, `slots_3x1`, `dice`, `coinflip`), 19 fixtures positivas (8 congeladas + 7 projetor + 4 consumer), 18 fixtures negativas (8 projetor + 10 consumer) e suíte offline em `consumer-lab/tests/`.

---

## 1. Cobertura dos 17 Cenários Obrigatórios (Seção 10)

| # | Cenário | Camada / Ferramenta | Arquivo / Fixture / Teste |
| --- | --- | --- | --- |
| 1 | Apresentação normal (`4` modelos) | `PresentationConsumer` + `ControlledClock` | `consumer-scenarios.test.ts` #1 + `demo-presentation.ts` |
| 2 | Reduced motion (`skip` / `instant_fade`) | `VisualOpDispatcher` + `EventBook` | `consumer-scenarios.test.ts` #2 + `slots-triple-seven-reduced-motion.fixture.json` |
| 3 | Replay (`replayable: true` vs `false`) | `PresentationConsumer.replay()` | `consumer-scenarios.test.ts` #3 + `dice-over4-non-replayable.fixture.json` |
| 4 | Cancelamento (pré e pós-revelação) | `PresentationConsumer.cancel()` / `AbortController` | `consumer-scenarios.test.ts` #4 + `property-and-race.test.ts` |
| 5 | Pausa e retomada | `ControlledClock` + `pause()`/`resume()` | `consumer-scenarios.test.ts` #5 |
| 6 | Interrupção (`snap_to_authoritative_final`) | `PresentationConsumer.interrupt()` | `consumer-scenarios.test.ts` #6 + `interrupted-roulette-finalized.fixture.json` |
| 7 | Falha de renderer / `webglcontextlost` | `ReferencePixiStubAdapter` -> `ReferenceDOMSVGAdapter` | `consumer-scenarios.test.ts` #7 (`usedFallback: true` e `ERROR`) |
| 8 | Operação duplicada | Camada B + `VisualOpDispatcher` | `01-duplicate-op.rejected.json` + `validation.test.ts` |
| 9 | Sequência incorreta (`seq` fora de `0..5`) | Camada B + `VisualOpDispatcher` | `02-bad-sequence.rejected.json` + `consumer-scenarios.test.ts` #9 |
| 10 | `EventBook` incompleto (`< 6` ops) | Camada A (AJV/`jsonschema`) + Camada B | `03-incomplete-eventbook.rejected.json` |
| 11 | Campos desconhecidos | Camada A (`additionalProperties: false`) | `04-unknown-field.rejected.json` |
| 12 | Versão incompatível | Camada A + Camada B (`INCOMPATIBLE_VERSION`) | `05-incompatible-version.rejected.json` |
| 13 | `spec_digest` incompatível | Camada B (`SPEC_DIGEST_MISMATCH`) | `06-digest-mismatch.rejected.json` |
| 14 | Resultado divergente (paytable/payload/summary) | Camada B (`OUTCOME_DIVERGENCE`) | `07-divergent-outcome.rejected.json` + PBT 1 |
| 15 | Limites numéricos (`MAX_SAFE_INTEGER` e `+1`) | `StrictJSONScanner` (`BigInt`) + AJV | `08-numeric-limit-overflow.rejected.json` + `validation.test.ts` |
| 16 | Desmontagem durante animação | `PresentationConsumer.unmount()` + recursos | `consumer-scenarios.test.ts` #8 + PBT 3 |
| 17 | Troca rápida entre modelos & corridas | `runGeneration++` + `Promise.all` | `consumer-scenarios.test.ts` #8 + `property-and-race.test.ts` |

## 2. Suítes e Comandos Reproduzíveis

1. **Typecheck estrito (`tsc 5.9.3`):** `tsc -p consumer-lab/tsconfig.json --typeRoots .../@types`
2. **Testes TS (unitários, cenários, PBT, corridas, Go/TS, Estúdio):** `node --test consumer-lab/tests/*.test.ts`
3. **Validação Python (`jsonschema 4.26.0` Draft 2020-12):** `uvx --offline --with jsonschema python3 scripts/t02/validate-consumer-contracts.py`
4. **Script unificado do laboratório:** `./scripts/t02/validate-consumer-lab.sh`
