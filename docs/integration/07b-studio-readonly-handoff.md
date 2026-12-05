# 07B — Handoff Somente-Leitura do Simulation Studio (`:8181`) e Laboratório (`T3`)

- **Missão:** `CORE_ZERO — MISSION 07B` (Terminal 2)
- **PRs vinculados:** `PR-T02-065` (`8b09489`, `bed18c7`), `PR-T02-066` (`105593c`), `PR-T02-067` (`80fb866`, `3d0c105`)
- **Cliente de referência no SDK:** `createStudioReadOnlyClient`, `evaluateVerificationEvidence`, `parseSimulationReportReadOnly` (`@core-zero/consumer-lab`)

## 1. Taxonomia Obrigatória de Proveniência (`X-Core-Zero-Data-Source`)

Toda resposta do `sim-report-server` (`127.0.0.1:8181`) declara explicitamente a origem dos dados no cabeçalho HTTP `X-Core-Zero-Data-Source` e, fora dos schemas `additionalProperties: false`, no campo JSON `data_source`:

| Rótulo | Quando é emitido | Regra para UI (`T3` / `T4`) |
| --- | --- | --- |
| **`LIVE_READ_ONLY`** | Respostas vivas de `:8181`: `/healthz`, `/readyz`, `/v1/models`, `/v1/models/{id}/distribution`, `/v1/simulations` (com relatórios disponíveis), `/v1/verify` | Pode exibir badge de leitura ao vivo; dados continuam **experimentais** (`FCRED`, zero apostas) |
| **`SYNTHETIC_FIXTURE`** | Replay estático de fixtures autorizadas (`/v1/fixtures`, `/v1/fixtures/{fixture_id}`) ou fallback offline documentado (`09B` / `contracts/fixtures/`) | Proibido exibir como medição viva ou rodada em tempo real |
| **`UNAVAILABLE`** | `:8181` inacessível em loopback ou `/v1/simulations` sem experimentos disponíveis | Fail-closed (`VerificationStatus.UNAVAILABLE`, `canShowVerifiedBadge = false`) |

## 2. Contrato de Endpoints para o Simulation Studio (`T3`)

CORS permitido em loopback apenas para `127.0.0.1:3000`, `localhost:3000`, `127.0.0.1:3002`, `localhost:3002`, `127.0.0.1:3302` e `player.localhost:3302`.

| Endpoint | Conteúdo Entregue | Observações de Contrato |
| --- | --- | --- |
| `GET /v1/models` | Catálogo público (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`), `SpecDigest`, `ParamSchema`, `RenderHints` | Schema estrito `additionalProperties: false`; proveniência em `X-Core-Zero-Data-Source: LIVE_READ_ONLY` |
| `GET /v1/models/{model_id}` | Detalhes matemáticos de um modelo | Suporta `?version=v1.0.0` |
| `GET /v1/models/{model_id}/distribution` | `declared_distribution`, **`possible_outcomes`**, `modes`, **`paytable_cdf`** (`cumulative_prob` obrigatório em `[0,1]`), `statistical_disclaimer` | Alinhado a `ModelDistributionResponseSchema` em `t02-contracts.ts` do `T3` |
| `GET /v1/simulations` | Lista experimentos com `experiment_id`, `generated_at_utc`, `total_samples_processed`, `results_count`, **`models`** | Emite `UNAVAILABLE` quando zero experimentos existirem |
| `GET /v1/simulations/{experiment_id}` | Relatório estatístico JSON (`run_metadata` + `results` com quantis, CDF empírica, tail risk e qui-quadrado) | Anti-traversal estrito via `os.OpenRoot` e `validSafeExperimentID` |
| `GET /v1/simulations/{experiment_id}/export?format=json\|csv\|jsonl` | Exportação reproduzível | JSON / CSV / JSONL sanitizados |
| `GET /v1/fixtures` · `GET /v1/fixtures/{fixture_id}` | Catálogo e replay read-only de `15` fixtures autorizadas (`8` frozen `03B.2` + `7` projector `05A`) + `sha256` | Sempre rotulado `SYNTHETIC_FIXTURE` |
| `POST /v1/verify` | Verificação pós-rotação (`seed_commitment_match`, `model_digest_match`, `draws_match`, `outcome_match`, `payout_match`) | Schema `additionalProperties: false`; disclaimer em `X-Core-Zero-Hash-Disclaimer` |

## 3. Fronteiras Invioláveis: Hash, Estatística e RNG

- **Integridade de hash e replay (`HASH_INTEGRITY_DISCLAIMER`):** confirmam apenas correspondência determinística dos bytes e campos registrados; **não certificam** imparcialidade matemática nem segurança criptográfica do RNG.
- **Simulações Monte Carlo (`STATISTICAL_CONVERGENCE_DISCLAIMER`):** utilizam Python `PCG64` determinístico offline para auditoria de convergência e detectam desvios grosseiros, mas **não substituem** o runtime `crypto/rand` do servidor nem equivalem a certificação formal de RNG.
- **Proibição de exposição de segredos:** `:8181` não acessa `.wal`, `seeds.wal.jsonl`, chaves JWT nem endpoints financeiros (`os.OpenRoot` sem symlinks).

## 4. Laboratório Isolado de Integração (`consumer-lab/examples/integration-lab.ts`)

Executa validação offline/live sem criar endpoints de aposta ou liquidação:
- **Offline (`SYNTHETIC_FIXTURE`):** `node consumer-lab/examples/integration-lab.ts`
- **Conectado ao SimService (`LIVE_READ_ONLY` + simulação de falha `UNAVAILABLE`):** `SIM_REPORT_URL=http://127.0.0.1:8181 node consumer-lab/examples/integration-lab.ts`
