# 07B — Inventário de Serviços Locais e Autenticação (`:8081` e `:8181`)

- **Missão:** `CORE_ZERO — MISSION 07B` (Terminal 2 — Local Service Integration)
- **PRs vinculados:** `PR-T02-064` (`2a7f409`), `PR-T02-065` (`8b09489`, `bed18c7`), `PR-T02-066` (`105593c`)
- **Restrições:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Causa-Raiz da Indisponibilidade Reportada (`:8081` e `:8181`)

Auditoria inicial do host loopback e do worktree (`3b1310f`, `ss -tlnp`) confirmou:
1. Apenas `:3000` (`next-server`), `:8080` (`core-zero`, PID `291833`), `:8082` (Payment Simulator, PID `332368`) e `:5432` (`postgres` 17.12, PID `289109`) estavam ativos — nenhum processo `game-engine-server` ou `sim-report-server` estava iniciado.
2. `.runtime-t02/` e `reports/stats/` não existiam no disco e inexistiam scripts de ciclo de vida para `:8181` (`sim-start.sh`, `sim-stop.sh`, `sim-status.sh`, `sim-health.sh`).
3. O `:8081` (`cmd/game-engine-server/main.go`) exige explicitamente `FINANCIAL_CORE_API_KEY`, `GAME_ENGINE_ADMIN_KEY`, `GAME_ENGINE_TOKEN_SECRET` (≥ 32 bytes) e `FINANCIAL_CORE_URL`, encerrando em modo fail-closed quando ausentes.

## 2. Topologia e Inventário Completo de Serviços

| Serviço / Owner | Porta Loopback | Binário / Runtime | Dependências | Logs / PID | Status na Integração `07B` |
| --- | --- | --- | --- | --- | --- |
| **Game Engine (`T2`)** | `127.0.0.1:8081` | `./cmd/game-engine-server` | Financial Core (`127.0.0.1:8080`), WAL em `$DATA_DIR` (`seeds.wal.jsonl`, `rounds.wal.jsonl`, `audit.jsonl`) | `.runtime-t02/game-engine.{pid,log}` | Testado ao vivo em porta isolada `:18081` contra `:8080` real |
| **Simulation Report (`T2`)** | `127.0.0.1:8181` | `./cmd/sim-report-server` | Catálogo congelado (`internal/model`), `SIM_REPORTS_DIR` (read-only), `SIM_FIXTURES_DIR` (`contracts`) | `.runtime-t02/sim-report.{pid,log}` | Testado ao vivo em `:8181` (runbook) e `:18181` (suíte `07B`) |
| **Financial Core (`T1`)** | `127.0.0.1:8080` | Serviço externo (`core-zero`) | PostgreSQL `127.0.0.1:5432`, Redis `127.0.0.1:6379` | Gerenciado pelo `T1` (intocado) | Sonda somente leitura `ONLINE` (`/healthz` + `/readyz` up) |

## 3. Variáveis de Ambiente

### Game Engine (`:8081`)
- `HTTP_ADDR` (padrão `127.0.0.1:8081`, loopback obrigatório)
- `DATA_DIR` (padrão `.runtime-t02/data` via `start.sh`)
- `FINANCIAL_CORE_URL` (padrão `http://127.0.0.1:8080`)
- `FINANCIAL_CORE_API_KEY` (obrigatória), `FINANCIAL_CORE_PAYOUT_API_KEY` (opcional para débito `system:house`), `GAME_ENGINE_ADMIN_KEY` (obrigatória)
- `GAME_ENGINE_TOKEN_SECRET` / `CORE_ZERO_TOKEN_SECRET` (mín. `32` bytes), `GAME_ENGINE_TOKEN_ISSUER` (padrão `core-zero-pam`), `GAME_ENGINE_TOKEN_AUDIENCE` (fixo `core-zero-game-engine`)
- `GAME_ENGINE_REQUIRE_JTI` (`true` ativa exigência de `jti`), `GAME_ENGINE_REVOKED_JTIS` (lista separada por vírgula para revogação fail-closed), `GAME_ENGINE_SEED_WAL_KEY_HEX` (`64` hex AES-256-GCM opcional)

### Simulation Report Service (`:8181`)
- `SIM_REPORT_ADDR` (padrão `127.0.0.1:8181`, canonizado por `CanonicalLoopbackAddr`)
- `SIM_REPORTS_DIR` (padrão `.runtime-t02/reports/stats` em `sim-start.sh`; `reports/stats` no binário)
- `SIM_FIXTURES_DIR` (padrão `contracts`)

## 4. Alinhamento com Contrato `06a-service-auth-contract.md` (`T1`)

1. **Audiences separadas (zero fallback permissivo):**
   - Financial Core (`:8080`): `aud = "core-zero-financial-core"` (rejeita JWTs com `aud = "core-zero-game-engine"` retornando `401`).
   - Game Engine (`:8081`): `aud = "core-zero-game-engine"` (`DefaultAudience` em `internal/auth/jwt.go`, rejeita `core-zero-financial-core`, `core-zero-admin-api`, `core-zero-player-bff` retornando `401`).
2. **Claims validadas (`JWTVerifier.VerifyContext`):** `alg = HS256`, assinatura HMAC-SHA256, `iss == DefaultIssuer`, `aud == "core-zero-game-engine"`, `iat`, `exp`, `nbf` (`ErrTokenNotYetValid`), `jti` obrigatório quando `requireJTI=true` (`ErrMissingJTI`) e revogação fail-closed (`401 token_revoked` ou `503 revocation_unavailable`).
3. **Scopes exatos em `internal/auth/jwt.go` (correção de grafia):**
   - Os escopos reais aplicados pelo código Go são `game:session:write`, `game:round:play`, `game:round:read`, `game:service:internal` e `game:admin:recovery` (corrige a notação abreviada `game-engine:*` citada em `06b-service-auth-handoff.md`).
4. **Identidade e isolamento:** `role=player` exige `sub == player_id` (BOLA cross-user bloqueado com `403`); `role=service` exige `game:service:internal` + `game:round:read` em `AuthorizeServiceRead`; rotas administrativas (`/v1/recovery/*`, `/metrics`) exigem `X-Admin-Key`.
