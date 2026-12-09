# 01 — Verificação dos 23 Commits (`c6b7db0b..f138538f`)

- **Branch:** `fix/mission-frontend-02-consolidation` · **Worktree:** `/home/curto-circuito/Documentos/DEV/Cassino-frontend-02`
- **Base:** `c6b7db0b` · **CODE_HEAD:** `c7be81c6` · **HEAD (docs `02`):** `f138538f`
- **`git diff --check c6b7db0b...HEAD`:** exit `0` (zero espaços em branco pendentes ou marcadores de conflito)
- **Maior commit de código:** `6f61b60b` (`456` linhas deletadas, dentro do teto `<= 500` linhas/commit)

| # | SHA | Objetivo Resumido | Arquivos | +/- Linhas | Testes Associados | Risco de Integração |
|---|---|---|---|---|---|---|
| 1 | `2714521e` | Centraliza `AUTH_QUERY_KEYS` / `session-query` e endurece `Avatar` | 3 | `+251 / -8` | `auth-session-and-avatar.test.tsx` (4/4) | Baixo (`SHARED_CONTRACT` invalidar `["wallet"]` no TA) |
| 2 | `d42af235` | Migra consumidores para `session-query` e sanitiza `error.tsx`/`wallet-service`/`me` | 12 | `+69 / -57` | `auth-session-and-avatar.test.tsx` | Médio (`me/route.ts` e `wallet-service.ts` compartilhados com TA) |
| 3 | `4715d69b` | Centraliza `BRAND` e consolida 3 logos `.webp` (Player & Backoffice) | 24 | `+86 / -186` | `typecheck`, `next build` | Baixo (`AdminAuthEngine.tsx` vs PR #64) |
| 4 | `110b53cc` | Consolida `ChipPreloader`, `loading.tsx` e `resolveGameReturn` | 7 | `+362 / -0` | `game-return.test.ts` (20/20) | Médio (`game-return.ts` bloquear `/jogos/pg`) |
| 5 | `fd983924` | Consolida `WalletHeader` responsivo + `/design-lab/carteira` | 5 | `+365 / -0` | `wallet-header.test.tsx` (4/4) | Médio (invalidação `["wallet"]`) |
| 6 | `0e5d640c` | Consolida `DepositPanel` e `/wallet/deposit` (demo-only) | 3 | `+197 / -0` | `typecheck`, Playwright | Baixo |
| 7 | `92f9ae44` | Integra `CanonicalFrame`, `session.ts` e `design-lab/**` | 17 | `+303 / -65` | `typecheck`, Playwright | Alto se mesclar sobre PR #64 |
| 8 | `d087f624` | Ativa `PlayerShell` canônico, `/favorites`, `/recent` e `next.config.ts` | 5 | `+67 / -258` | `typecheck`, Playwright redirects | **CRÍTICO (`SHARED_FILE` `next.config.ts` vs TA)** |
| 9 | `cc2e1404` | Consolida `/catalog` no template canônico `CatalogPage` | 1 | `+4 / -360` | `typecheck`, Playwright | Baixo |
| 10 | `0cfa553d` | Remove rotas duplicadas `/profile..help`, `AccountShell`, `Drawer`, ajusta testes | 10 | `+6 / -430` | `desktop-shell.test.tsx`, `mission-19c` | Médio (`shell-contracts.ts` vs `navigation.ts`) |
| 11 | `a7f05cc0` | Remove `AppShell` e `InformativeBanner` legados | 2 | `+0 / -424` | `typecheck` | Baixo |
| 12 | `6f61b60b` | Remove `DesktopHeader`, `DesktopNavigation`, `EmeraldFooter`, `AccountMenu`, `EsmeraldaBrandMark` | 5 | `+0 / -456` | `typecheck` | Baixo |
| 13 | `b0f504f5` | Remove `NotificationBell` e `EmeraldHeroBanner` legados | 2 | `+0 / -257` | `typecheck` | Baixo |
| 14 | `ecfcbd5f` | Remove `EmeraldHomeShowcase` legado | 1 | `+0 / -385` | `typecheck` | Baixo |
| 15 | `34ca2a18` | Conecta 9 jogos ao `useGameReturnHref()` (`TB-HIGH-001`) | 9 | `+37 / -17` | Playwright 15/15 jogos | **CRÍTICO (3 jogos exigem Patches CSRF 01–03 do TA)** |
| 16 | `9120c755` | Sincroniza idioma via PAM e limpa jargão técnico | 4 | `+108 / -17` | Playwright `/account/preferences` | Médio (conflito `PreferencesSection` vs `ui-store`) |
| 17 | `7a9eedd4` | Backoffice 404 real, `maskEmail` em `/users`, catálogo classificado + R$10 block | 3 | `+193 / -48` | Playwright Backoffice | Médio (TA assumiu 0 diffs no BO) |
| 18 | `0718dd07` | Backoffice `/content` preview CMS local 8 módulos (`FIXTURE_ONLY`) | 2 | `+264 / -67` | Playwright `/backoffice/content` | Baixo (novo em BO) |
| 19 | `44112648` | Backoffice `/reports` preview analítico 10 KPIs sintéticos | 2 | `+226 / -14` | Playwright `/backoffice/reports` | Baixo (novo em BO) |
| 20 | `5546e795` | Fix `axe-core` `GameCard`, alvos `>=44px` e migração `.woff2` Player/Backoffice | 8 | `+25 / -51` | Axe 0 erros, CDP WOFF2, builds | Médio (`apps/backoffice/src/app/layout.tsx`) |
| 21 | `c7be81c6` | Ajusta rotas reais do Player (`/demos/*`) em `/backoffice/catalog` (`CODE_HEAD`) | 1 | `+49 / -9` | Build BO, Playwright catalog | Baixo |
| 22 | `da45dfbb` | Relatórios Markdown `reports/frontend-remediation/terminal-b/` (`00`–`16`, contrato) | 18 | `+400 / -0` | Docs apenas | Nenhum |
| 23 | `f138538f` | Manifestos JSON `reports/frontend-remediation/terminal-b/*.json` | 4 | `+110 / -0` | Docs apenas | Nenhum |

Lista completa máquina-legível em `commit-manifest.json`.
