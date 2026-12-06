# Relatório de Entrega — Missão 07C (Player Unificado e Backoffice Isolado)

- **Escopo:** Terminal 3 (`CORE_ZERO — MISSION 07C`)
- **Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-unified-07c`
- **Restrições:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. URLs e Isolamento de Portas

| Aplicação | URL Integrada | Portas Preservadas |
| --- | --- | --- |
| Player Integrado (Esmeralda Clássica) | `http://player.localhost:3402` | `:3002`, `:3302`, `:4173`, `:4174` |
| Admin Integrado (Slate Isolado) | `http://admin.localhost:3410` | `:3000`, `:3310` |
| Infraestrutura Local Compartilhada | `:8080` (Financial Core), `:8082` (Payments Sim) | `:8081` (`PENDING_HANDOFF` / offline), `:8181` (offline) |

## 2. Integração Git e Conflitos Resolvidos

- **Base T3:** `core-zero-t03-shell-04a` (`8f8419d`, `PR-T03-073`)
- **Handoff T4 (06D):** `core-zero-t04-player-mobile` (`feat/t04-85-t3-handoff-manifests-and-bundle`, `297ad6c`)
- **Ancestral comum (`git merge-base`):** `2d380ba` (`feat/t03-40-integrated-e2e-tests`)
- **Merge:** `--no-ff` em `0693aad` preservando autoria e histórico completo do T4 (`0` conflitos textuais de merge).
- **Conflitos arquiteturais resolvidos pós-merge:**
  1. **CSP estrita vs PixiJS:** removidos `import("pixi.js/unsafe-eval")` e `pixi-unsafe-eval.d.ts`, mantendo `apps/player/next.config.ts` sem `'unsafe-eval'` e ativando fallback determinístico SVG/DOM (`STRICT_CSP_SVG_FALLBACK_ACTIVE = true`, motivo `"csp_strict_svg_fallback"`) em Roleta e Cilindros.
  2. **Unificação de palco e shell:** `PlayerShell.tsx` conectado aos componentes mobile do T4 (`MobileHeader`, `MobileDrawer`, `MobileSafeArea`) com `/simulation/coinflip` incluído; `/simulation/[model]` passou a renderizar `EmeraldStageWorkspace`, removendo os 7 arquivos duplicados em `apps/player/src/components/renderer/`.
  3. **WCAG 2.5.3 em `DesktopHeader.tsx`:** ajustados `aria-label` divergentes em `Sair`, link de perfil e `Segurança` (`4fccd45`, `2987808`).
  4. **Paridade `06A` e catálogo:** adicionada claim `nbf` em `apps/backoffice/src/lib/financial-core/token.ts` e slugs canônicos (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`) em `apps/backoffice/src/app/backoffice/catalog/page.tsx`.

## 3. Alinhamento com o Master Briefing (`CORE_ZERO_Briefing_Master_Esmeralda_30p.pdf`)

- **Identidade Player:** Esmeralda Clássica preservada em toda a árvore principal, sem sidebar fixa e sem bottom-nav global nos breakpoints `320–767px`, `768–1023px`, `1024–1179px` e `>= 1180px`.
- **Isolamento Administrativo (`06C`):** `player.localhost` e `admin.localhost` mantêm hosts, cookies host-only (`cz_player_*` vs `cz_admin_*`), MFA administrativa obrigatória (`IGC_ENFORCE_ADMIN_MFA=true`), BFFs separados, checagem de audience/session scope e zero links administrativos na navegação pública do Player.

## 4. Rotas Disponíveis e Matriz Funcional

- **Rotas Player:** `/`, `/catalog`, `/simulation`, `/simulation/[model]`, `/verification`, `/history`, `/wallet`, `/login`, `/register`, `/recover`, `/profile`, `/settings`, `/security`, `/help`, `/storybook` (e previews isoladas `/mobile-shell-preview`, `/mobile-shell-preview/stage`, `/mobile-shell-preview/stage/[model]`).
- **Rotas Admin:** `/`, `/login`, `/recover`, `/backoffice`, `/backoffice/users`, `/backoffice/permissions`, `/backoffice/sessions`, `/backoffice/catalog`, `/backoffice/content`, `/backoffice/reports`, `/backoffice/reconciliation`, `/backoffice/security-alerts`, `/backoffice/audit`, `/backoffice/rounds`, `/backoffice/transactions`, `/backoffice/wallets`, `/backoffice/rewards`, `/backoffice/settings`.

| Categoria | Funcionalidades |
| --- | --- |
| **Reais** | PAM real em `:3410` (login, signup, recovery, MFA TOTP, revogação de sessões, CSRF, cookies host-only), BFF Player `:3402`, Backoffice RBAC e auditoria real, consulta real em `:8080`/`:8082` quando ativos, navegação responsiva completa, 4 palcos interativos em SVG/DOM e `/verification` (Estúdio). |
| **Com Fixtures / Fallback** | Execução local em apresentação dos 4 modelos (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`) e degradação resiliente rotulada em Estúdio/Carteira/Histórico (`FCRED` fictício e avisos explícitos quando `:8081`/`:8181` estão offline). |
| **Indisponíveis / Pendentes** | Motor remoto `:8081` (aguardando Missão `07B`), relatórios remotos `:8181`, artefatos formais de handoff `07A`/`07B`/`07D` (`PENDING_HANDOFF`), renderer WebGL PixiJS sob CSP estrita (bloqueado até evidência `07D`) e binário `codeql` (`NOT_INSTALLED`). |

## 5. Validações, Segurança e Evidências

- **Unitários / Build / Lint / TS:**
  - `apps/backoffice`: `pnpm lint`, `pnpm typecheck`, `pnpm test` (`12/12` arquivos: `53 passed | 3 skipped` em `financial-core-live.test.ts` por ausência do token live) e `pnpm build` (`69` rotas).
  - `apps/player`: `pnpm lint`, `pnpm typecheck`, `pnpm build` (`49` rotas) e `pnpm test` (`22/22` arquivos: `81/81` passed).
- **Playwright E2E + `axe-core` AA (`:3402` / `:3410`):**
  - `tests/e2e/unified-07c.spec.ts`: `2/2 passed` (`51.8s`) — jornadas A–I, 4 modelos, 8 resoluções (`1280x720`, `1440x900`, `1920x1080`, `360x800`, `390x844`, `430x932`, `768x1024`, `1024x768`), zero erros CSP de console, zero violações `critical`/`serious`.
  - Suítes de regressão (`isolation-06c`, `emerald-home-04a2`, `accessibility-axe`, `mobile-tablet-shell`): `11/11 passed` (`35.8s`).
- **Semgrep offline (`docs/security/semgrep-t03-isolation.yml`):** `9` regras em `303` arquivos rastreados -> `0` achados (inclui bloqueio de `pixi.js/unsafe-eval` e `'unsafe-eval'`).
- **Evidências visuais:** `19` capturas PNG em `docs/integration/screenshots/07c/` e walkthrough `docs/integration/evidence/07c/walkthrough-07c.webm`.
