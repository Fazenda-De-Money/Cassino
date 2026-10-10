# Índice de Future Pull Requests — Terminal 1 (`CORE_ZERO` Missões 06A, 07C, 09A/09A.1 & Invs. 01C/02A/03A/03A.1/03A.2)

Cadeia sequencial preparada exclusivamente em repositórios Git locais (`/home/curto-circuito/Documentos/DEV/core-zero-financial-core` e worktree isolada `/home/curto-circuito/Documentos/DEV/core-zero-t01-nextgen`), sem `git push`, sem criação remota de PRs e sem reescrita ou squash de histórico.

| Ordem | ID | Branch | Base | Status | Escopo Principal |
|---:|---|---|---|---|---|
| 1 | [PR-T01-001](./PR-T01-001.md) | `feat/t01-pr-001-policy-and-profiling` | `feat/mission-01-financial-core` (`c798462`) | `LOCAL_READY` | `AGENTS.md`, `cmd/profile`, análise baseline (`06a-hot-wallet-profiling.md`) |
| 2 | [PR-T01-002](./PR-T01-002.md) | `feat/t01-pr-002-hot-wallet-concurrency` | `feat/t01-pr-001-policy-and-profiling` | `LOCAL_READY` | `walletLockCoordinator` ordenado por UUID, cache Mint, redução de marshal/Redis |
| 3 | [PR-T01-003](./PR-T01-003.md) | `feat/t01-pr-003-postgres-optimization` | `feat/t01-pr-002-hot-wallet-concurrency` | `LOCAL_READY` | Migration `000002`, `FOR NO KEY UPDATE OF w`, batches `sqlc`, `pgxpool` tuning |
| 4 | [PR-T01-004](./PR-T01-004.md) | `feat/t01-pr-004-financial-authorization` | `feat/t01-pr-003-postgres-optimization` | `LOCAL_READY` | Verificador JWT HS256 PAM, BOLA/IDOR, guarda anti-replay, OpenAPI |
| 5 | [PR-T01-005](./PR-T01-005.md) | `feat/t01-pr-005-local-runtime-scripts` | `feat/t01-pr-004-financial-authorization` | `LOCAL_READY` | Bind loopback `127.0.0.1:8080`, `PPROF_ADDR`, `mise k6`, `scripts/local/*` |
| 6 | [PR-T01-006](./PR-T01-006.md) | `feat/t01-pr-006-integration-contracts` | `feat/t01-pr-005-local-runtime-scripts` | `LOCAL_READY` | Contrato PAM/Game Engine (`FCRED`), fixtures sintéticas, script `k6` |
| 7 | [PR-T01-007](./PR-T01-007.md) | `feat/t01-pr-007-tests-benchmarks-audit` | `feat/t01-pr-006-integration-contracts` | `LOCAL_READY` | Testes auth/BOLA/lockcoord, comparativo benchmark, auditoria, manifestos |
| 8 | [PR-T01-008](./PR-T01-008.md) | `feat/t01-pr-008-research-inventory-and-licenses` | `feat/t01-pr-007-tests-benchmarks-audit` (`e336f41`) | `LOCAL_READY` | Inventário de 35 repos únicos e auditoria real de `LICENSE`/`NOTICE` |
| 9 | [PR-T01-009](./PR-T01-009.md) | `feat/t01-pr-009-competitive-architecture-analysis` | `feat/t01-pr-008-research-inventory-and-licenses` | `LOCAL_READY` | Análise de código Grupos A–F e matriz competitiva `P0..P5` |
| 10 | [PR-T01-010](./PR-T01-010.md) | `feat/t01-pr-010-terminal-upgrade-plans-and-roadmap` | `feat/t01-pr-009-competitive-architecture-analysis` | `LOCAL_READY` | Planos T1–T4 e roadmap expandido de 6 módulos next-gen |
| 11 | [PR-T01-011](./PR-T01-011.md) | `feat/t01-pr-011-isolated-pocs-and-benchmarks` | `feat/t01-pr-010-terminal-upgrade-plans-and-roadmap` | `LOCAL_READY` | PoCs isoladas (micro-batching PG17, `toxiproxy`, `schemathesis`, Standard Webhooks) |
| 12 | [PR-T01-012](./PR-T01-012.md) | `feat/t01-pr-012-research-audit-and-pr-manifests` | `feat/t01-pr-011-isolated-pocs-and-benchmarks` | `LOCAL_READY` | Auditoria Semgrep/isolamento/licenças da Missão 07C e manifestos `008..012` |
| 13 | [PR-T01-013](./PR-T01-013.md) | `feat/t01-pr-013-http-boundary-hardening` | `feat/t01-pr-012-research-audit-and-pr-manifests` (`034d668`) | `LOCAL_READY` | Hardening UTF-8/NUL/metadata/OpenAPI 3.1, runtime isolado `:8180`, pesquisa `09A` |
| 14 | [PR-T01-014](./PR-T01-014.md) | `feat/t01-pr-014-outbox-claim-publish-mark` | `feat/t01-pr-013-http-boundary-hardening` | `LOCAL_READY` | Migration `000003` (`claim_id`/lease/`DEAD_LETTER`) e relay outbox em 3 etapas |
| 15 | [PR-T01-015](./PR-T01-015.md) | `feat/t01-pr-015-hot-lane-batcher` | `feat/t01-pr-014-outbox-claim-publish-mark` | `LOCAL_READY` | `HotLaneBatcher` opt-in com filas limitadas, `ErrBackpressure` (`503`) e `Close` |
| 16 | [PR-T01-016](./PR-T01-016.md) | `feat/t01-pr-016-acid-batch-processor` | `feat/t01-pr-015-hot-lane-batcher` | `LOCAL_READY` | Processador ACID `pgx.Batch`, isolamento de falha parcial, env vars e reconciliação |
| 17 | [PR-T01-017](./PR-T01-017.md) | `feat/t01-pr-017-consistency-linearizability-tests` | `feat/t01-pr-016-acid-batch-processor` | `LOCAL_READY` | Verificação formal de linearizabilidade (`porcupine`) e leak check (`goleak`) |
| 18 | [PR-T01-018](./PR-T01-018.md) | `feat/t01-pr-018-batch-matrix-benchmark` | `feat/t01-pr-017-consistency-linearizability-tests` | `LOCAL_READY` | Matriz `cmd/batchbench` (`batch × window × concurrency`) e ponto ótimo `64 / 2ms` |
| 19 | [PR-T01-019](./PR-T01-019.md) | `feat/t01-pr-019-service-auth-least-privilege` | `feat/t01-pr-018-batch-matrix-benchmark` | `LOCAL_READY` | `RolePayoutService` restrito a `system:house -> PLAYER`, rotação `kid` e `ADR-0002` |
| 20 | [PR-T01-020](./PR-T01-020.md) | `feat/t01-pr-020-reservation-lifecycle-and-retention` | `feat/t01-pr-019-service-auth-least-privilege` | `LOCAL_READY` | Expiração formal em capture tardio e podagem limitada de `idempotency_keys` |
| 21 | [PR-T01-021](./PR-T01-021.md) | `feat/t01-pr-021-account-contention-tuning` | `feat/t01-pr-020-reservation-lifecycle-and-retention` | `LOCAL_READY` | `sortedUniqueUUIDs` $O(N \log N)$ (`1 alloc`) e consolidação de `ExpireReservations` |
| 22 | [PR-T01-022](./PR-T01-022.md) | `feat/t01-pr-022-chaos-engineering-toxiproxy` | `feat/t01-pr-021-account-contention-tuning` | `LOCAL_READY` | Chaos TCP local PG/Redis, análise fail-open vs fail-closed e compatibilidade T2/T3/T4 |
| 23 | [PR-T01-023](./PR-T01-023.md) | `feat/t01-pr-023-contract-qa-schemathesis` | `feat/t01-pr-022-chaos-engineering-toxiproxy` | `LOCAL_READY` | `parseLimitStrict` (fix `ST201`), suite Schemathesis v4 (`1139/1139`) e `make contract-qa` |
| 24 | [PR-T01-024](./PR-T01-024.md) | `feat/t01-pr-024-financial-observability` | `feat/t01-pr-023-contract-qa-schemathesis` | `LOCAL_READY` | Métricas OTel/Prometheus de baixa cardinalidade + contrato de scraping |
| 25 | [PR-T01-025](./PR-T01-025.md) | `feat/t01-pr-025-benchmarks-audit-and-manifests` | `feat/t01-pr-024-financial-observability` | `LOCAL_READY` | Comparativo `09A`, carga live `:8180`, auditoria SAST/fuzz e manifestos `013..025` |
| 26 | [PR-T01-026](./PR-T01-026.md) | `feat/t01-pr-026-7bet-game-architecture-research` | `feat/t01-pr-025-benchmarks-audit-and-manifests` (`fe5b05a`) | `LOCAL_READY` | Relatórios `01..07` da Investigação `01C` (`7bet.lt` + open source + gaps `CORE_ZERO`) |
| 27 | [PR-T01-027](./PR-T01-027.md) | `feat/t01-pr-027-model-catalog-v1-spec` | `feat/t01-pr-026-7bet-game-architecture-research` (`b245109`) | `LOCAL_READY` | Matriz de evidências, priorização e spec conceitual `game-catalog-v1` (Inv. `02A`) |
| 28 | [PR-T01-028](./PR-T01-028.md) | `feat/t01-pr-028-catalog-contract-validation` | `feat/t01-pr-027-model-catalog-v1-spec` (`7d90ba4`) | `LOCAL_READY` | JSON Schema `Draft 2020-12`, fixtures `V1`–`V6` (`5+15`), compatibilidade T1/T2 (Inv. `03A`) |
| 29 | [PR-T01-029](./PR-T01-029.md) | `feat/t01-pr-029-catalog-contract-freeze` | `feat/t01-pr-028-catalog-contract-validation` (`f0e3d63`) | `LOCAL_READY` | Congelamento `game-catalog-v1`, `8/8` fixtures T2, safe-int JS e hashes SHA-256 (Inv. `03A.1`) |
| 30 | [PR-T01-030](./PR-T01-030.md) | `feat/t01-pr-030-final-cross-contract-acceptance` | `feat/t01-pr-029-catalog-contract-freeze` (`1c43d74`) | `LOCAL_READY` | Confirmação cruzada final T1–T2 (`D9`–`D11` resolvidos, `CATALOG_V1` & `PRESENTATION_V1` congelados) (Missão `03A.2`) |

## Recuperação e Backup Local

- Bundles Git preservados sem sobrescrita:
  - `/home/curto-circuito/Documentos/DEV/core-zero-financial-core/.runtime/bundles/terminal-01-mission-06a.bundle`
  - `/home/curto-circuito/Documentos/DEV/core-zero-financial-core/.runtime/bundles/terminal-01-mission-07c.bundle`
  - `.runtime-nextgen/bundles/terminal-01-mission-09a1.bundle` (worktree NextGen)
  - `.runtime-nextgen/bundles/terminal-01-investigation-01c.bundle` (worktree NextGen, incremental `fe5b05a..HEAD`)
  - `.runtime-nextgen/bundles/terminal-01-investigation-02a.bundle` (worktree NextGen, incremental `b245109..HEAD`)
  - `.runtime-nextgen/bundles/terminal-01-investigation-03a.bundle` (worktree NextGen, incremental `7d90ba4..HEAD`)
  - `.runtime-nextgen/bundles/terminal-01-investigation-03a1.bundle` (worktree NextGen, incremental `f0e3d63..HEAD`)
  - `.runtime-nextgen/bundles/terminal-01-mission-03a2.bundle` (worktree NextGen, incremental `1c43d74..HEAD`)
- Todos os commits individuais entre `c798462..HEAD` respeitam o limite máximo de 500 linhas alteradas (maior commit da Missão 09A+09A.1: `2078439` com `463` linhas).
