# Índice de Future Pull Requests — Terminal 1 (`CORE_ZERO` Missão 06A)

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

## Recuperação e Backup Local

- Bundle Git completo preservado em `.runtime/bundles/terminal-01-mission-06a.bundle`.
- Todos os commits individuais entre `c798462..HEAD` respeitam o limite máximo de 500 linhas alteradas (maior commit: `5158b94` com `379` linhas).
