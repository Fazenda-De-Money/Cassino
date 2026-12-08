# Pre-flight e Inventário Consolidado — Missão 15A.1 (`CORE_ZERO` T1)

- **Data de coleta:** `2026-12-07` (`127.0.0.1:5438/corezero_15a1`)
- **Diretriz:** `DATABASE_ENGINE = POSTGRESQL` (nativo), `SUPABASE_ENABLED = FALSE`, `NEON_CLOUD_DATABASE = FALSE`, `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`.

---

## 1. Snapshot de Hardware, OS e Toolchain

| Componente | Valor Real Detectado |
|---|---|
| Sistema Operacional | `Linux Mint 22.3` (`6.14.0-37-generic #37~24.04.1-Ubuntu SMP PREEMPT_DYNAMIC x86_64`) |
| CPU | `16` núcleos lógicos (`nproc = 16`) |
| Memória RAM | `13 GiB` físicas (`14.433.406.976` bytes); Swap `2,0 GiB` |
| Armazenamento | NVMe `/dev/nvme0n1p2` (`457 GiB` total, ~`331–337 GiB` disponíveis, uso ~`24–25%`) |
| PostgreSQL (`mise`) | `17.12` (`conda:postgresql@17.12`) |
| Go (`mise`) | `1.26.11` (`linux/amd64`) |
| Redis (`mise`) | `8.12.0` |
| Ferramentas auxiliares | `sqlc 1.31.1`, `k6 2.4.0`, `openssl`, `systemd-run`/`systemctl`, `gosec`, `govulncheck`, `gitleaks 8.30.1` |

### Instâncias Locais Preservadas vs Nova Instância `15A.1`

| Finalidade | Diretório / Unidade | Host / Porta | Estado Durante Coleta |
|---|---|---|---|
| PG estável (`01`) | `core-zero-financial-core/.runtime/pgdata` (`211 MiB`) | `127.0.0.1:5432` | Preservada (`DOWN` no host atual) |
| PG NextGen (`06A` ref.) | `core-zero-t01-nextgen/.runtime-nextgen/pgdata` (`285 MiB`) | `127.0.0.1:5433` | Preservada (`DOWN` no host atual) |
| PG hardened (`06A`/`07A`) | `core-zero-t01-nextgen/.runtime-nextgen/pgdata-06a/data` (`72 MiB`) | `127.0.0.1:5436` | Preservada |
| **PG nativo automatizado (`15A.1`)** | `core-zero-t01-nextgen/.runtime-nextgen/pgdata-15a1/pgdata` (`~64 MiB`) | `127.0.0.1:5438` | **`UP` sob `systemd --user` (`PID 74753`, `TLS on`)** |
| Redis estável / experimental | `.runtime/redis`, `.runtime-nextgen/redis-07a` | `127.0.0.1:6379` / `:6380` | Preservados |
| APIs Financial Core / Sim / Player | `:8080`, `:8180`, `:8181`, `:3000`, `:3001`, `:3002` | `127.0.0.1` | Preservadas (não modificadas) |

---

## 2. Inventário das 5 Worktrees (Somente Leitura)

| Worktree | Branch Base / HEAD | Persistência & Papel Observado |
|---|---|---|
| `core-zero-financial-core` | `feat/t01-pr-007-tests-benchmarks-audit` (`e336f41`) | Apenas `migrations/000001..000002`, `internal/cache/redis.go`, `.runtime/pgdata`. |
| `core-zero-t01-nextgen` | Base `feat/t01-pr-053-...` (`22cc223`) -> `15A.1` | SSoT financeira (`migrations/000001..000009`), `pgx/v5`, `sqlc`, RLS `public` + `presentation`. |
| `core-zero-t02-game-engine` | `feat/t02-pr-070-plinko-limbo-v1` (`6fa3bac`) | Motor Go V1 (`plinko`, `limbo`, `dice`, `coinflip`, `roulette_eu`, `slots_3x1`). |
| `core-zero-t03-unified-07c` | `feat/t03-119-plinko-limbo-v1-stages` (`e54a7d2`) | Player Next.js + API routes (`/api/play/*`, `/api/admin/risk`) + Backoffice SQLite PAM. |
| `core-zero-t04-player-mobile` | `feat/t04-122-mission14d2-character-animation-lab` (`54b6b9f`) | Catálogo mobile/demos, sprites/assets em `apps/player/public/art/emerald/**` e fixtures JSON. |

---

## 3. Dependências Redis e Módulos Temporários / Em Memória

### Redis em `core-zero-t01-nextgen` (`internal/cache/redis.go`)
- **Uso estrito e *fail-open*:** `cache.Client` (`go-redis/v9`, TTL `5 min`, `MaxRetries: 0`) guarda exclusivamente `WalletMetadata` não financeira (`corezero:wallet:meta:<wallet_id>`), invocada apenas em `CreateWallet` e `GetWalletForActor` (`internal/ledger/service.go`).
- Saldos, reservas, idempotência, outbox, auditoria e revogação de JWT (`PGRevocationStore`) permanecem **100% autoritativos no PostgreSQL**.

### Módulos com Armazenamento Temporário, Arquivo Local ou Memória (T2 / T3 / T4)

| Terminal | Módulo / Arquivo Real | Forma Atual | Destino Recomendado |
|---|---|---|---|
| **T2** | `internal/engine/round.go`, `internal/rng/store.go`, `internal/audit/logger.go` | Memória + WAL JSONL em `DATA_DIR` (`rounds.wal.jsonl`, `seeds.wal.jsonl`, `audit.jsonl`) | PostgreSQL (ciclo de vida de rodadas, seeds/nonces, log WORM); payloads massivos `reports/stats/experiments/*` ficam no filesystem |
| **T2** | `internal/auth/session.go`, `cmd/game-engine-server/main.go` | `SessionRegistry` e `InMemoryRevocationChecker` (`GAME_ENGINE_REVOKED_JTIS`) | PostgreSQL (`public.revoked_tokens` já existente + sessões T2) |
| **T3** | `apps/player/src/lib/server/admin-risk-store.ts` | Arquivo local `/tmp/core-zero-admin-risk-v1.json` + fallback memória | PostgreSQL (configs, stats e últimas rodadas) |
| **T3** | `apps/player/src/lib/server/arcade-round-engine.ts`, `session-bankroll.ts` | `Map` em memória (`minesSessions`, `crashSessions`) e `sessionStorage` (`cz_fcred_session_balance_v1`) | PostgreSQL (sessões multi-step + `wallets` via Financial Core para usuários autenticados) |
| **T3** | `apps/backoffice/src/db/{connection.ts,schema.ts}` | `node:sqlite` (`data/igaming-core-pam.db`, 24 tabelas PAM/Backoffice) | Migração gradual para schema dedicado no PostgreSQL preservando contrato PAM |
| **T4** | `apps/player/src/lib/game-lab-13d2/portfolio-registry.ts`, `portfolio-10d1/portfolio-catalog.ts`, `demo-scenarios.ts` | Arrays estáticos TS (`AUDITED_PORTFOLIO_40`, `PORTFOLIO_8_GAMES`) + fixtures JSON | Metadados em `presentation.demo_catalog_entries` e `presentation.asset_references`; binários permanecem em `public/art/emerald/**` |
