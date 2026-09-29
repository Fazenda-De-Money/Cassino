# Índice de Future Pull Requests — Terminal 1 (`CORE_ZERO` Missões 06A & 07C)

Cadeia sequencial preparada exclusivamente em repositório Git local (`/home/curto-circuito/Documentos/DEV/core-zero-financial-core`), sem `git push`, sem criação remota de PRs e sem reescrita ou squash de histórico.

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

## Recuperação e Backup Local

- Bundles Git preservados sem sobrescrita em `.runtime/bundles/`:
  - `terminal-01-mission-06a.bundle`
  - `terminal-01-mission-07c.bundle`
- Todos os commits individuais entre `c798462..HEAD` respeitam o limite máximo de 500 linhas alteradas (maior commit da Missão 06A: `5158b94` com `379` linhas; maior commit da Missão 07C: `8e6fff4` com `107` linhas).
