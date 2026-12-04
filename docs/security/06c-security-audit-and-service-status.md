# Auditoria de Segurança e Estado dos Serviços Locais — CORE_ZERO `06C`

- **Worktree / Base:** `core-zero-t03-shell-04a` (`a2f2c71` -> `feat/t03-64-security-audit-06c`).
- **Fontes T1 consultadas:** `docs/security/security-validation-report.md`, `docs/security/admin-isolation-contract.md` e `docs/security/trust-boundary-map.md` em `core-zero-t01-nextgen`.

## 1. Verificação Forense no Código Vivo (`a2f2c71`)

| Arquivo e Linha Confirmada | Achado Reportado pelo T1 | Estado Real na Base `a2f2c71` | Ação na Missão `06C` |
| --- | --- | --- | --- |
| `apps/backoffice/src/proxy.ts:7,9,19` | Co-locação de `/player/:path*` com `/backoffice/:path*` sob cookie `igc_access` | **CONFIRMADO** (`matcher: ["/backoffice/:path*", "/player/:path*"]`) | Remover `/player/*` e `/register`; proteger apenas `/backoffice/:path*` via `cz_admin_access` |
| `apps/backoffice/src/lib/security/csrf.ts:4-6,22-42,58-85` | Cookies `igc_*` únicos e `verifySameOriginHeaders` permissivo quando `Origin`+`Referer` ausentes (linha 84) | **CONFIRMADO** (`return true` na linha 84; `SameSite="lax"` no access/csrf) | Negar ausência simultânea de `Origin` e `Referer` em browser; isolar `cz_admin_*` (`Strict`) vs `cz_player_*` + canal BFF |
| `apps/player/src/lib/server/pam-proxy.ts:11-30,32-69,114-121` | `verifyBrowserSameOrigin` retorna `true` sem `Origin`/`Referer` (linha 29); prefixo `czp_*` em mesmo host `127.0.0.1` | **CONFIRMADO** (`return true` na linha 29; linha 116 emula `origin` sem segredo interno) | Bloquear origem ausente, adotar `cz_player_*` em `player.localhost:3302`, `Secure` condicional e canal interno assinado |
| `apps/backoffice/.env.example:7` e `src/db/seed.ts:226,246-249` | `IGC_ENFORCE_ADMIN_MFA=false` e admins semeados sem MFA (`mfa_enabled = 0`) | **CONFIRMADO** (`guard.ts:209` já protege 6 rotas se ativo, mas `credentials-service.ts` aceita login admin sem MFA) | Alterar para `true`, semear TOTP determinístico sintético nos admins e exigir MFA fail-closed no login admin |
| `apps/backoffice/src/lib/security/jwt.ts:15-16` | `ISSUER="igaming-core-pam"` e `AUDIENCE="igaming-core-api"` únicos para admin e player | **CONFIRMADO** (sem `session_scope` nem chave/audiência separadas) | Separar contexto `"ADMIN"` (`core-zero-pam-admin`/`core-zero-admin-api`) vs `"PLAYER"` (`core-zero-pam-player`/`core-zero-player-bff`) |

## 2. Coordenação T2 (Contrato `06B` e Separação de Tokens)
- Inspecionado `core-zero-t02-game-engine` (`9e17b14`, `05A.1`): `internal/auth/jwt.go:20-21` ainda define `DefaultIssuer = "core-zero-pam"` e `DefaultAudience = "core-zero-financial-core"`, sem documento formal `06B` publicado no repositório T2.
- `apps/player/src/lib/server/game-engine-client.ts` consulta apenas `GET /v1/models` público (nunca envia tokens do Financial Core ao Game Engine).
- Guarda preventiva aplicada em `apps/backoffice/src/lib/financial-core/token.ts`: `mintFinancialCoreToken` passa a aceitar exclusivamente `audience === "core-zero-financial-core"`, impedindo reuso cruzado. Suporte a `core-zero-game-engine` fica reservado até handoff formal `06B` do T2.

## 3. Disponibilidade Real dos Serviços Locais (Etapa 9)

| Serviço | Porta Loopback | Status Real Verificado | Evidência e Motivo na `05C` |
| --- | --- | --- | --- |
| **Financial Core (T1)** | `:8080` (`127.0.0.1`) | **`LIVE_VALIDATED`** | Processo `core-zero` (`pid=291833`) respondendo `ONLINE` via `/api/services/health` (`2 ms`, `/readyz` + `/healthz` HTTP `200`). Na `05C` foi citado offline apenas porque `/catalog` consome `:8081` e não `:8080`. |
| **Payment Simulator (T4)** | `:8082` (`127.0.0.1`) | **`LIVE_VALIDATED`** | Processo ativo (`pid=332368`) respondendo `ONLINE` em `/health` HTTP `200` (`2 ms`). |
| **Game Engine (T2)** | `:8081` (`127.0.0.1`) | **`UNAVAILABLE`** | Sem socket TCP em escuta; catálogo e estúdio exibem rotulação explícita `DOCUMENTED_FIXTURE` sem fabricar rodadas ou saldos. |
| **Simulation Report (T2)** | `:8181` (`127.0.0.1`) | **`UNAVAILABLE`** | Sem socket TCP em escuta; relatórios exibem apenas `DOCUMENTED_FIXTURE`. Não reiniciado por pertencer a outro agente. |
