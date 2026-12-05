# CORE_ZERO — Validação de Segurança e Isolamento 06C (Terminal 3)

## 1. Escopo e Topologia Loopback Verificada

| Aplicação | Origem Local | Cookies Host-Only | Autenticação / Canal | Status Experimental |
| --- | --- | --- | --- | --- |
| Player Frontend | `http://player.localhost:3302` | `cz_player_access`, `cz_player_refresh`, `cz_player_csrf` | BFF interno (`x-corezero-internal-client: player-bff` + HMAC secret `PAM_INTERNAL_BFF_SECRET`) | Online (`HTTP 200`) |
| Console Admin & PAM | `http://admin.localhost:3310` | `cz_admin_access`, `cz_admin_refresh`, `cz_admin_csrf` | Origem `admin.localhost:3310` + MFA TOTP obrigatório fail-closed | Online (`HTTP 200`) |
| Estáveis Preservados | `:3000` (PAM/Backoffice), `:3002` (Player) | Inalterados | Execução intacta (`HTTP 200`) | Preservados |

Serviços locais verificados:
- `:8080` Financial Core: `ONLINE` (`LIVE_VALIDATED` em testes e dashboard)
- `:8082` Payment Simulator: `ONLINE` (`LIVE_VALIDATED`)
- `:8081` Game Engine e `:8181` Simulation Report: `OFFLINE` / `NOT_CONFIGURED` neste terminal (`06B` em `core-zero-t02-game-engine/internal/auth/jwt.go:21` mantém `DefaultAudience = "core-zero-financial-core"`, protegido no cliente do Terminal 3 via `FINANCIAL_CORE_AUDIENCE_FORBIDDEN`)

## 2. Resultados das Verificações Executadas

| Verificação | Escopo | Resultado |
| --- | --- | --- |
| Backoffice (`apps/backoffice`) | `pnpm lint && pnpm typecheck && pnpm test && pnpm build` | `0` erros lint/TS · `12/12` suítes (`53 passed \| 3 skipped`, inclui `isolation-06c.test.ts` com 13 vetores + audience guard) · build Ok |
| Player (`apps/player`) | `pnpm lint && pnpm typecheck && pnpm test && pnpm build` | `0` erros lint/TS · `15/15` suítes (`60/60` testes) · build Ok |
| E2E Cross-Origin + `axe-core` AA | `isolation-06c.spec.ts`, `emerald-home-04a2.spec.ts`, `accessibility-axe.spec.ts`, `emerald-05c.spec.ts` | `10/10` testes Playwright aprovados contra `:3302` e `:3310`; `0` violações WCAG AA `critical`/`serious` |
| Análise Estática (Semgrep offline) | `uvx --offline semgrep scan --config docs/security/semgrep-t03-isolation.yml apps/backoffice/src apps/player/src --error` | `7` regras em `251` arquivos · `0` achados |
| Análise Estática (CodeQL) | `which codeql` | Não instalado nesta máquina (`codeql: NOT_INSTALLED`) |

## 3. Evidências Visuais (`docs/security/screenshots/06c/`)

- `player-login-1440x900.png`
- `admin-login-1440x900.png`
- `admin-mfa-1440x900.png`
- `admin-dashboard-1440x900.png`
- `admin-users-1440x900.png`
- `admin-audit-1440x900.png`
- `admin-catalog-readonly-1440x900.png`
