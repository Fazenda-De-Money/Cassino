# 06B — Handoff de Autenticação de Serviço e Isolamento JWT (`:8081`)

- **Missão:** `CORE_ZERO — MISSION 06B` (Terminal 2)
- **PRs vinculados:** `PR-T02-058` (`df96166`), `PR-T02-059` (`ac231e3`)
- **Restrições permanentes:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Auditoria Completa de Emissores e Consumidores

| Componente / Repo | Papel | Audience (`aud`) | Observação |
| --- | --- | --- | --- |
| `core-zero-pam` (`core-zero-t03-backoffice/apps/backoffice/src/lib/financial-core/token.ts`) | Emissor server-only HS256 | `core-zero-financial-core` (padrão) / configurável para chamadas ao Game Engine | `T3` deve emitir token distinto com `aud = core-zero-game-engine` para chamadas `:8081` |
| Financial Core (`:8080`, `core-zero-financial-core/internal/auth/token.go`) | Verificador Financeiro | `core-zero-financial-core` | Rejeita tokens emitidos para `:8081` |
| Game Engine (`:8081`, `internal/auth/jwt.go`) | Verificador do Motor | **`core-zero-game-engine`** (`DefaultAudience`) | Alterado de `core-zero-financial-core` para `core-zero-game-engine`; política de audience única estrita |
| Player Mobile (`T4`) | Cliente Browser/Mobile | Token de usuário emitido para `core-zero-game-engine` | Deve portar `scope` (`game-engine:play` / `game-engine:read`) |

### Correção de Confused Deputy (`internal/httpapi/server.go`)
- Removido o repasse do JWT do jogador (`wallet.WithPlayerBearerToken`) nas chamadas do Game Engine (`:8081`) para o Financial Core (`:8080`).
- O `:8081` autentica a chamada ao `:8080` exclusivamente com suas próprias credenciais de serviço (`FINANCIAL_CORE_API_KEY` e `FINANCIAL_CORE_PAYOUT_API_KEY`) após validar `aud = "core-zero-game-engine"` e `scope` do usuário/serviço.

## 2. Regras de Audience e Scopes no `:8081`

Constantes definidas em `internal/auth/jwt.go`:
- `DefaultAudience = "core-zero-game-engine"`
- Audiences proibidas explicitamente (`ValidateGameEngineAudience`):
  - `ForbiddenFinancialCoreAudience = "core-zero-financial-core"`
  - `ForbiddenBackofficeAudience = "core-zero-backoffice"`
  - `ForbiddenPlatformOpsAudience = "core-zero-platform-ops"`
- Scopes obrigatórios (`AuthorizePlayerAction` / `AuthorizeServiceRead`):
  - `ScopeGameEnginePlay = "game-engine:play"` (`POST /v1/rounds/simulate`, exige `role=player` com `sub` não vazio e sem mismatch de `player_id`)
  - `ScopeGameEngineRead = "game-engine:read"` (`GET /v1/catalog`, `GET /v1/rounds/{id}`, `GET /v1/rounds/recent`)
  - `ScopeGameEngineServiceRead = "game-engine:service:read"` (`role=service` apenas em leituras autorizadas via `authenticateInternalServiceRead`; bloqueado em rotas de aposta/round)

## 3. Política Estrita em Produção / Startup

- Em `NewServer` (`internal/httpapi/server.go`) e `cmd/game-engine-server/main.go`:
  - `RequirePlayerJWT` deve ser `true` e `JWTVerifier` não nulo para subida de `:8081`.
  - Modo multi-audience é proibido (`NewStrictGameEngineJWTVerifier` falha na inicialização se receber audience vazia ou proibida).
  - Fallback inseguro de `JWTSecret` removido de `scripts/t02/start.sh`.

## 4. Coordenação com T1, T3 e T4

1. **T1 (Plataforma / Gate de Segurança):** resolver o achado P0 apontado em `core-zero-t01-nextgen/docs/security/security-validation-report.md` sem quebrar a isolação de `:8080`.
2. **T3 (Backoffice / `core-zero-pam`):** ao provisionar JWT para fluxo de jogo em `:8081`, emitir `aud = "core-zero-game-engine"` com `role = "player"` e `scope = "game-engine:play game-engine:read"` (ou `role = "service"` com `scope = "game-engine:service:read"` apenas para leitura administrativa, sem permissão de `simulate`). Nunca reutilizar JWT `core-zero-financial-core`.
3. **T4 (`apps/player`):** enviar Bearer JWT com `aud = "core-zero-game-engine"` ao chamar `/v1/rounds/*`; em `GET` de leitura e `POST` de simulação, validar tratamento de `401`/`403` sem retry automático com token expirado ou de outro serviço.

## 5. Verificação Executada

- `mise exec -- go test -race -count=1 ./internal/auth/...` → PASS (`4/4`, `1.018s`)
- `mise exec -- go test -race -count=1 ./...` → PASS em todos os 14 pacotes testados, incluindo:
  - `internal/httpapi/server_test.go`: matriz de rejeição (token ausente, `aud` de Financial Core/Backoffice/Ops, `alg=none`, assinatura inválida, token expirado, `scope` insuficiente, cross-user `player_id` A/B, `role=service` bloqueado em `POST /v1/rounds/simulate` e aceito em `GET` com `game-engine:service:read`).
  - `internal/integration/auth_isolation_live_test.go`: teste ao vivo com PostgreSQL 17 e servidor Financial Core verificando rejeição cruzada de audiences entre `:8080` e `:8081`.
