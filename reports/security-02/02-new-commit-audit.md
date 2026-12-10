# 02 — Auditoria dos Commits da Integração (TC) e da `SECURITY-02`

## 1. Commits do Terminal C em `INTEGRATION-RC-01` (`c6b7db0b..f5c91e94`)

| Commit | Escopo e Avaliação Real | Veredito |
| --- | --- | --- |
| `ca5ecf7c` | Incluiu `"CZ_FC_MONITOR_PASSWORD": "cz_fc_monitor"` em `managedRoleEnvMap` (`rotate.go:15-24`) e teste em `migration_hardening_test.go`. Regressão: ausente `fail-closed` quando `CZ_FC_MONITOR_PASSWORD` omitida em chamadas padrão; fechada em `1eabb16d`. | **PASS com endurecimento em `1eabb16d`** |
| `b0feef0c` | Bloqueou `/design-lab` no Player (`beforeFiles`) quando `NODE_ENV=production && DESIGN_LAB !== "1"`. Regressão: demais previews (`/mobile-shell-preview`, `/auth-preview`, `/storybook`, `/diagnostics`) continuavam abertos até `49e10ed6`. | **PASS com ampliação em `49e10ed6`** |
| `b8ee671c` | Corrigiu fixture de `financial-core-live.test.ts` (`player.` + escopos reais). Validado 3/3 ao vivo contra FC `:19080`. | **PASS** |
| `fc7051f8` | Preserva sessão e cookies quando `/api/auth/logout` retorna `403` (evita logout forçado cross-site), testado em `logout-route.test.ts`. | **PASS** |
| `872b7494` | Ajustes de acessibilidade no header/saldo/avatar; zero impacto em auth/CSRF/CSP. | **PASS** |
| `cd9202c0` | Sanitizou `docs/integration/pgsoft-h5.md` removendo literais de `DB_PASSWORD` e `API_SECRET`; permaneceu `-pminhasenhapg` na linha 87 até `6f174a20`. Histórico Git preservado (rotação obrigatória). | **PASS com complemento em `6f174a20`** |

## 2. Commits Próprios da `SECURITY-02` (`f5c91e94..0faae93a`)

Todos os 9 commits têm **0 assinaturas de IA**, zero conflitos de merge e foram limitados a `<= 250` linhas úteis (exceto o lockfile `pnpm-lock.yaml` gerado por máquina em `368a5d14`):

1. `1eabb16d` (`+82/-11`): `RotateRolePasswordsWithOptions` com `RequireAllLoginRoles: true` padrão no `cmd/migrate -action=rotate-passwords` (exige todas as 7 roles `LOGIN` existentes incluindo `cz_fc_monitor`, com opt-out `-allow-partial`).
2. `a309153a` (`+185/-7`): Mascaramento server-side (`maskEmailServer`), permissão `admin:users:read_pii` (restrita a `COMPLIANCE`/`ADMIN`/`SUPER_ADMIN`), gate MFA + audit `ADMIN_USER_PII_REVEALED` em `?revealEmail=true`.
3. `49e10ed6` (`+77/-6`): `poweredByHeader: false` em Player e Backoffice, bloqueio 404 para 5 previews no Player + `/auth-preview` no Backoffice em produção, remoção do escopo morto `ledger:admin` em `client.ts`.
4. `655c3b43` (`+115/-18`): Minimização não-autenticada de `/api/services/health` e `/api/catalog*` em produção (`endpoint: "internal"`, `latencyMs: null`, `Cache-Control: no-store`).
5. `a603d05f` (`+6/-3`): Exceção em `.gitignore` raiz + atualização de `apps/backoffice/Dockerfile` para `pnpm@10.34.5 --frozen-lockfile --config.node-linker=hoisted`.
6. `368a5d14` (`+5713/-1`, artefato gerado por máquina): Remoção da exclusão em `apps/backoffice/.gitignore` e rastreamento integral de `apps/backoffice/pnpm-lock.yaml`.
7. `232c7afa` (`+228/-19`): Teto hierárquico de Maker-Checker em `ROLE_PERMISSION_UPDATE`, proteção contra auto-revisão e violação de hierarquia + MFA step-up em `verifications`, mascaramento server-side em `wallets`/`transactions`/`rounds`/`sessions`/`approvals`.
8. `6f174a20` (`+83/-32`): `clearPlayerSessionCookies(denied, req)`, remoção de `["history"]` em `resetIdentitySession`, redação de `/api/fixtures`, `no-store` em carteira/histórico/player-view/simulations e remoção de `-pminhasenhapg` em `docs/integration/pgsoft-h5.md:87`.
9. `0faae93a` (`+77/-12`): Mascaramento de e-mail em `rewards-service.ts`, remoção de `127.0.0.1:8181`/`8081`/`${baseUrl}` em mensagens de erro (`sim-report-client.ts`, `game-engine-client.ts`) e `Cache-Control: no-store` global em `/api/*` e `/api/v1/*`.
