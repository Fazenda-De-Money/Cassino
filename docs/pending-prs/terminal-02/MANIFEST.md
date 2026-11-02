# Manifesto Consolidado de PRs Pendentes — Terminal 2 (Missões 06C + 07B)

- **Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine`
- **Base inicial comum (`main`):** `b41235f` (`chore: bootstrap repository and toolchain`)
- **Política:** `LOCAL_ONLY = TRUE`, `REMOTE_PUBLICATION_ALLOWED = FALSE`, zero squash/rebase/push, todos os commits `<= 500` linhas.

## Ordem Obrigatória de Publicação e Grafo de Dependências

| Ordem | ID | Branch | Base | Status Local | Arquivo |
| :---: | --- | --- | --- | --- | --- |
| 0 | Baseline | `feat/t02-00-game-engine-baseline` (`45b3633`) | `main` (`b41235f`) | Pronto (24 commits) | — |
| 1 | `PR-T02-001` | `feat/t02-pr-001-audit-reconciliation` (`a301f8b`) | Baseline | Pronto | [PR-T02-001.md](./PR-T02-001.md) |
| 2 | `PR-T02-002` | `feat/t02-pr-002-financial-contracts` (`2a44092`) | `PR-T02-001` | Pronto | [PR-T02-002.md](./PR-T02-002.md) |
| 3 | `PR-T02-003` | `feat/t02-pr-003-http-wallet-adapter` (`600ff0e`) | `PR-T02-002` | Pronto | [PR-T02-003.md](./PR-T02-003.md) |
| 4 | `PR-T02-004` | `feat/t02-pr-004-authorization-ownership` (`0fee72e`) | `PR-T02-003` | Pronto | [PR-T02-004.md](./PR-T02-004.md) |
| 5 | `PR-T02-005` | `feat/t02-pr-005-durable-persistence` (`1896020`) | `PR-T02-004` | Pronto | [PR-T02-005.md](./PR-T02-005.md) |
| 6 | `PR-T02-006` | `feat/t02-pr-006-crash-recovery-saga` (`856d806`) | `PR-T02-005` | Pronto | [PR-T02-006.md](./PR-T02-006.md) |
| 7 | `PR-T02-007` | `feat/t02-pr-007-http-service` (`192bd0e`) | `PR-T02-006` | Pronto | [PR-T02-007.md](./PR-T02-007.md) |
| 8 | `PR-T02-008` | `feat/t02-pr-008-observability` (`00da184`) | `PR-T02-007` | Pronto | [PR-T02-008.md](./PR-T02-008.md) |
| 9 | `PR-T02-009` | `perf/t02-pr-009-memory-optimization` (`eeed925`) | `PR-T02-008` | Pronto | [PR-T02-009.md](./PR-T02-009.md) |
| 10 | `PR-T02-010` | `test/t02-pr-010-fault-injection` (`381ff4b`) | `PR-T02-009` | Pronto | [PR-T02-010.md](./PR-T02-010.md) |
| 11 | `PR-T02-011` | `test/t02-pr-011-real-financial-core-integration` (`db7a7e1`) | `PR-T02-010` | Pronto | [PR-T02-011.md](./PR-T02-011.md) |
| 12 | `PR-T02-012` | `docs/t02-pr-012-audit-and-manifests` (`407148c`) | `PR-T02-011` | Pronto | [PR-T02-012.md](./PR-T02-012.md) |
| 13 | `PR-T02-013` | `sec/t02-pr-013-local-security-coverage` (`e01a269`) | `PR-T02-012` | Pronto | [PR-T02-013.md](./PR-T02-013.md) |
| 14 | `PR-T02-014` | `fix/t02-pr-014-python-bandit-regression` (`b40694d`) | `PR-T02-013` | Pronto | [PR-T02-014.md](./PR-T02-014.md) |
| 15 | `PR-T02-015` | `sec/t02-pr-015-seed-wal-hardening` (`499bba3`) | `PR-T02-014` | Pronto | [PR-T02-015.md](./PR-T02-015.md) |
| 16 | `PR-T02-016` | `fix/t02-pr-016-wal-durability-hardening` (`a3e5058`) | `PR-T02-015` | Pronto | [PR-T02-016.md](./PR-T02-016.md) |
| 17 | `PR-T02-017` | `test/t02-pr-017-crash-recovery-matrix` (`e9818b9`) | `PR-T02-016` | Pronto | [PR-T02-017.md](./PR-T02-017.md) |
| 18 | `PR-T02-018` | `feat/t02-pr-018-service-auth-compatibility` (`8dde70e`) | `PR-T02-017` | Pronto | [PR-T02-018.md](./PR-T02-018.md) |
| 19 | `PR-T02-019` | `feat/t02-pr-019-runtime-observability-scripts` (`cba7622`) | `PR-T02-018` | Pronto | [PR-T02-019.md](./PR-T02-019.md) |
| 20 | `PR-T02-020` | `test/t02-pr-020-stability-and-leaks` (`afe7863`) | `PR-T02-019` | Pronto | [PR-T02-020.md](./PR-T02-020.md) |
| 21 | `PR-T02-021` | `docs/t02-pr-021-readiness-and-audit-07b` (`HEAD`) | `PR-T02-020` | Pronto | [PR-T02-021.md](./PR-T02-021.md) |

## Artefatos Consolidados Locais

- Backup Missão 06C (preservado intacto): `reports/bundles/terminal-02-mission-06c.bundle`
- Bundle completo Missão 07B: `reports/bundles/terminal-02-mission-07b.bundle` (ignorado no git, validado via `git bundle verify`)
