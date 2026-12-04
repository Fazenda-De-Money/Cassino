# Índice de Future Pull Requests — Terminal 1 (`CORE_ZERO` Missões 07A, 06A, 07C, 09A/09A.1, 05B & Invs. 01C/02A/03A/03A.1/03A.2)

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
| 31 | [PR-T01-031](./PR-T01-031.md) | `feat/t01-pr-031-security-inventory-and-roles` | `feat/t01-pr-030-final-cross-contract-acceptance` (`654793f`) | `LOCAL_READY` | Inventário roles PG17 (`NOSUPERUSER NOBYPASSRLS`) e matriz CRUD 8 identidades (`05B`) |
| 32 | [PR-T01-032](./PR-T01-032.md) | `feat/t01-pr-032-trust-boundaries-and-api-audit` | `feat/t01-pr-031-security-inventory-and-roles` (`38442b1`) | `LOCAL_READY` | Mapa de fronteiras (10 componentes), diagramas As-Is/To-Be e auditoria 13 vetores API (`05B`) |
| 33 | [PR-T01-033](./PR-T01-033.md) | `feat/t01-pr-033-postgres-security-lab` | `feat/t01-pr-032-trust-boundaries-and-api-audit` (`c7705d3`) | `LOCAL_READY` | Laboratório PG17 isolado (`:5435`), schemas/roles/seeds sintéticos e scripts backup/restore (`05B`) |
| 34 | [PR-T01-034](./PR-T01-034.md) | `feat/t01-pr-034-rls-policies-and-context` | `feat/t01-pr-033-postgres-security-lab` (`5d8f810`) | `LOCAL_READY` | Políticas `FORCE RLS` nas 8 tabelas, `SET LOCAL`, `admin_set_account_role` e `tx_context.go` (`05B`) |
| 35 | [PR-T01-035](./PR-T01-035.md) | `feat/t01-pr-035-rls-isolation-tests` | `feat/t01-pr-034-rls-policies-and-context` (`066cb0b`) | `LOCAL_READY` | Suíte PG17 real validando 8 identidades, `owner_id`, role, ledger e `FORCE RLS` (`05B`) |
| 36 | [PR-T01-036](./PR-T01-036.md) | `feat/t01-pr-036-pool-isolation-and-restore-tests` | `feat/t01-pr-035-rls-isolation-tests` (`8fc15c5`) | `LOCAL_READY` | Provas anti-vazamento em `pgxpool` (`-race`), `SET` vs `SET LOCAL` e restore com RLS (`05B`) |
| 37 | [PR-T01-037](./PR-T01-037.md) | `feat/t01-pr-037-admin-isolation-and-api-security` | `feat/t01-pr-036-pool-isolation-and-restore-tests` (`1332166`) | `LOCAL_READY` | Isolamento `player.localhost` × `admin.localhost`, guardas API e 13 vetores HTTP (`05B`) |
| 38 | [PR-T01-038](./PR-T01-038.md) | `feat/t01-pr-038-dual-audit-and-handoff` | `feat/t01-pr-037-admin-isolation-and-api-security` (`5204f68`) | `LOCAL_READY` | Dupla auditoria (`semgrep`/`gosec`/`govulncheck`/`-race`), relatório final e bundle `05B` |
| 39 | [PR-T01-039](./PR-T01-039.md) | `feat/t01-pr-039-fc-hardening-migrations` | `feat/t01-pr-038-dual-audit-and-handoff` (`2b6250c`) | `LOCAL_READY` | Migrations `000004`/`000005` (`cz_fc_*`, `FORCE RLS`, `40` policies) e lifecycle PG17 `:5436` (`06A`) |
| 40 | [PR-T01-040](./PR-T01-040.md) | `feat/t01-pr-040-fc-rls-tx-context-runtime` | `feat/t01-pr-039-fc-hardening-migrations` (`91df0c5`) | `LOCAL_READY` | Contexto `SET LOCAL` (`fc_sec.set_tx_context`), migração de 14 leituras RLS e `MIGRATION_DATABASE_URL` (`06A`) |
| 41 | [PR-T01-041](./PR-T01-041.md) | `feat/t01-pr-041-fc-token-scopes-and-revocation` | `feat/t01-pr-040-fc-rls-tx-context-runtime` (`388ead4`) | `LOCAL_READY` | `nbf`/`jti`/scopes mínimos, `auditor`/`reconciler`, `PGRevocationStore` fail-closed `503` (`06A`) |
| 42 | [PR-T01-042](./PR-T01-042.md) | `feat/t01-pr-042-fc-rls-and-hardened-tests` | `feat/t01-pr-041-fc-token-scopes-and-revocation` (`23efad5`) | `LOCAL_READY` | Suítes PG17 reais (`FORCE RLS`, revogação `503`, ACID/concorrência) e comparativo Baseline × Hardened (`06A`) |
| 43 | [PR-T01-043](./PR-T01-043.md) | `feat/t01-pr-043-security-docs-and-handoff` | `feat/t01-pr-042-fc-rls-and-hardened-tests` (`af48ff0`) | `LOCAL_READY` | Documentos `docs/security/06a-*.md` (hardening runtime, RLS, auth/scopes e plano de rollback) (`06A`) |
| 44 | [PR-T01-044](./PR-T01-044.md) | `feat/t01-pr-044-06a-audit-manifests-and-bundle` | `feat/t01-pr-043-security-docs-and-handoff` (`9cabed5`) | `LOCAL_READY` | Auditoria final Etapa 7, manifestos `PR-T01-039..044`, `INDEX.md` e bundle `06A` |
| 45 | [PR-T01-045](./PR-T01-045.md) | `feat/t01-pr-045-benchmark-and-profiling-harness` | `feat/t01-pr-044-06a-audit-manifests-and-bundle` (`dc994c0`) | `LOCAL_READY` | Harness reproduzível `cmd/hardenedbench`, estágios, `EXPLAIN ANALYZE` e `07a-before` (`07A`) |
| 46 | [PR-T01-046](./PR-T01-046.md) | `feat/t01-pr-046-hardened-hotpath-optimizations` | `feat/t01-pr-045-benchmark-and-profiling-harness` (`d7875e0`) | `LOCAL_READY` | `IsRevoked` batch `pgx.Batch`, cache `walletOwners`, Outbox/Audit batch e migration `000006` (`07A`) |
| 47 | [PR-T01-047](./PR-T01-047.md) | `feat/t01-pr-047-residual-gosec-remediation` | `feat/t01-pr-046-hardened-hotpath-optimizations` (`60eb2b1`) | `LOCAL_READY` | Correção cirúrgica dos 13 achados reais `gosec` em `ledger`, `testutil` e CLIs (`07A`) |
| 48 | [PR-T01-048](./PR-T01-048.md) | `feat/t01-pr-048-isolated-hardened-runtime-8180` | `feat/t01-pr-047-residual-gosec-remediation` (`63afdd4`) | `LOCAL_READY` | Runtime experimental endurecido isolado em `127.0.0.1:8180` (`hardened-runtime.sh`) (`07A`) |
| 49 | [PR-T01-049](./PR-T01-049.md) | `feat/t01-pr-049-07a-docs-and-handoff` | `feat/t01-pr-048-isolated-hardened-runtime-8180` (`fede35f`) | `LOCAL_READY` | Documentos `07a-core-performance`, `07a-residual-findings` e handoff T2/T3 `:8180` (`07A`) |
| 50 | [PR-T01-050](./PR-T01-050.md) | `feat/t01-pr-050-07a-audit-manifests-and-bundle` | `feat/t01-pr-049-07a-docs-and-handoff` (`08fa762`) | `LOCAL_READY` | Auditoria final Seção 9, manifestos `PR-T01-045..050`, `INDEX.md` e bundle `07A` |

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
  - `.runtime-nextgen/bundles/terminal-01-mission-05b.bundle` (worktree NextGen, incremental `654793f..HEAD`)
  - `.runtime-nextgen/bundles/terminal-01-mission-06a-hardening.bundle` (worktree NextGen, incremental `2b6250c..HEAD`)
  - `.runtime-nextgen/bundles/terminal-01-mission-07a-hardened-optimization.bundle` (worktree NextGen, incremental `dc994c0..HEAD`)
- Todos os commits individuais das Missões `06A` e `07A` (`2b6250c..HEAD`) respeitam o teto de `<= 400` linhas alteradas (maior commit `07A`: `d7875e0` com `398` linhas). Exceção histórica anterior preservada sem reescrita/squash: commit `f678278` (`538` linhas).
