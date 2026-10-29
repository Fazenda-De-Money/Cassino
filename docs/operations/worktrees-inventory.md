# Inventário Somente-Leitura de Worktrees e Serviços — `CORE_ZERO` (Missão 08B)

**Data de coleta:** `2026-12-03` | **Escopo:** Somente leitura (zero modificações nos diretórios dos Terminais 1, 2, 3 e repo raiz)

---

## 1. Repositórios e Worktrees Mapeados

| Terminal | Diretório | Repositório / Root Commit | Branch Atual (HEAD) | Base Original | Futuras PRs & Commits |
| --- | --- | --- | --- | --- | --- |
| **Main (Raiz)** | `/home/curto-circuito/Documentos/DEV/core-zero` | `core-zero` (`b41235f`) | `feat/mission-01-financial-core` (`b41235f`) | `—` | Workspace de origem (28 entradas locais preservadas) |
| **Terminal 1 (Ativo)** | `/home/curto-circuito/Documentos/DEV/core-zero-financial-core` | `core-zero-financial-core` (`77f32f7`) | `feat/t01-pr-007-tests-benchmarks-audit` (`e336f41`) | `feat/mission-01-financial-core` (`c798462`) | `PR-T01-001`..`007` (23 commits na `06a`) |
| **Terminal 1 (wt-07c)** | `/home/curto-circuito/Documentos/DEV/core-zero-financial-core-wt-07c` | `core-zero-financial-core` (`77f32f7`) | `feat/t01-pr-012-research-audit-and-pr-manifests` (`60a1728`) | `feat/mission-01-financial-core` (`c798462`) | `PR-T01-001`..`012` (35 commits até `07c`) |
| **Terminal 2** | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine` | `core-zero` (`b41235f`) | `docs/t02-pr-021-readiness-and-audit-07b` (`da8c975`) | `main` (`b41235f`) | `PR-T02-001`..`012` (60 commits `06c`) e `013`..`021` (82 commits acumulados `07b`) |
| **Terminal 3** | `/home/curto-circuito/Documentos/DEV/core-zero-t03-backoffice` | `core-zero` (`b41235f`) | `feat/t03-16-audit-perf-docs-07a` (`6b3bfdb`) | `main` (`b41235f`) | `PR-T03-001`..`016` (71 commits) |
| **Terminal 4** | `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments` | `core-zero` (`b41235f`) | `feat/t04-17-audit-docs-pending-prs` (`8410859`) | `main` (`b41235f`) | `PR-T04-001`..`017` (85 commits baseline pré-08B) |

> **Observação arquitetural crítica:** `core-zero-financial-core` possui root commit independente (`77f32f7`), distinto do monorepo `core-zero` (`b41235f`). Seus históricos não devem ser mesclados em um único histórico Git sem estratégia explícita de subdiretório/subtree ou publicação em repositório próprio.

---

## 2. Portas, Processos, Scripts, Migrations e Contratos

| Serviço | Porta Loopback | Status Observado na Descoberta | Scripts / Runtime Existente | Contratos / Migrations |
| --- | --- | --- | --- | --- |
| **PostgreSQL (`T1`)** | `127.0.0.1:5432` | `ONLINE` (PID `289109`, `postgres`) | Subprocesso local gerenciado via T1 (`scripts/local/start.sh`) | `core-zero-financial-core/migrations/000001..000002` |
| **Redis (`T1`)** | `127.0.0.1:6379` | `ONLINE` (PID `289175`, `redis-server`) | Subprocesso local gerenciado via T1 (`scripts/local/start.sh`) | Sem migrations |
| **Financial Core (`T1`)** | `127.0.0.1:8080` | `ONLINE` (PID `291833`, `/readyz` `{"postgres":"up","redis":"up","status":"ready"}`) | `scripts/local/{env,start,stop,status,health,logs,test,bench}.sh` | `core-zero-financial-core/api/openapi.yaml` |
| **Game Engine (`T2`)** | `127.0.0.1:8081` | `OFFLINE` (código/scripts presentes, processo parado) | `core-zero-t02-game-engine/scripts/t02/{start,stop,status,health,test}.sh` | `core-zero-t02-game-engine/api/game-engine-openapi.yaml` |
| **Payment Simulator (`T4`)** | `127.0.0.1:8082` | `ONLINE` (PID `332368`, `/ready` `status=ready`, `ledgerMode=financial_core`) | `dist/server.js`, `scripts/healthcheck-local.ts` | `src/db/schema.sql`, OpenAPI FC client |
| **Back-office (`T3`)** | `127.0.0.1:3000` | `ONLINE` (PID `320796`, `next-server v16.5.0`, HTTP `307` em `/`) | `apps/backoffice/package.json` (`dev`/`start` `-H 127.0.0.1 -p 3000`) | SQLite `apps/backoffice/data/igaming-core-pam.db` + 46 rotas API v1 |
| **Player Frontend** | `127.0.0.1:3002` | `NOT_CONFIGURED` (diretório ausente em `apps/`) | N/A | N/A |
| **Prometheus** | `127.0.0.1:9090` | `NOT_CONFIGURED` (binário ausente na máquina) | N/A | N/A |

---

## 3. Bundles Locais Descobertos

1. **Terminal 1:** `core-zero-financial-core/.runtime/bundles/terminal-01-mission-06a.bundle`
2. **Terminal 2:** `core-zero-t02-game-engine/reports/bundles/terminal-02-mission-06c.bundle` e `terminal-02-mission-07b.bundle`
3. **Terminal 3:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup.bundle` (externo ao worktree T3; ausente dentro de `docs/pending-prs/terminal-03/`)
4. **Terminal 4:** `.local-recovery/terminal-04/core-zero-t04-mission06d.bundle` + `.sha256`
