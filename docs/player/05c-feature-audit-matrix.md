# Matriz de Auditoria e Ownership — CORE_ZERO Missão 05C (Terminal 3)

## 1. Verificação Inicial da Missão 04A.2
- **Worktree:** `core-zero-t03-shell-04a` · **Base SHA:** `33ab6d6` (`feat/t03-52-emerald-tests-audit-bundle`).
- **Estado:** 100% concluída e preservada (`PR-T03-041`..`PR-T03-052`, `pnpm lint`, `pnpm typecheck`, `pnpm build` 44/44 rotas, `pnpm test` 14/14 suítes e Playwright 7/7 aprovados).
- **Diretriz Visual:** Proposta A — **Esmeralda Clássica** (`docs/player/emerald-design-tokens.json`, `apps/player/src/app/globals.css`). Contratos `CATALOG_V1` e `PRESENTATION_V1` congelados.

## 2. Classificação de Rotas (`apps/player/src/app/**/page.tsx`)

| Rota | Estado Antes da 05C | Ação na 05C (T3) | Observações de Dados / Integração |
| --- | --- | --- | --- |
| `/` | `IMPLEMENTED` (04A.2) | Consolidar visitante vs autenticado | Busca sem acento e avatar Esmeralda no header |
| `/catalog` | `PARTIAL` (visual antigo) | Redesenho Esmeralda completo | Consome `/api/catalog` (live ou fixture rotulada) |
| `/login` | `PARTIAL` (básico + reset inline) | Tela Esmeralda + 9 estados + toggle | Integrado ao PAM (`/api/auth/login`, `mfa/verify`) |
| `/register` | `PARTIAL` (básico) | Fluxo conta sintética + termos | Server-side role `PLAYER`, confirmação local |
| `/recover` | `NOT_IMPLEMENTED` | Criar rota + 6 estados | `/api/auth/password-reset/request` e `confirm` |
| `/profile` | `PARTIAL` (dashboard antigo) | `AccountShell` + `Avatar` Esmeralda | PAM `/api/pam/profile` e `/api/pam/activity` |
| `/settings` | `PARTIAL` (dashboard antigo) | Preferências, tema, idioma, limites | PAM `/api/pam/privacy`, `/api/pam/limits` |
| `/security` | `PARTIAL` (dashboard antigo) | Senha, MFA TOTP e sessões ativas | PAM `/api/pam/sessions`, `/api/pam/password` |
| `/storybook` | `NOT_IMPLEMENTED` | Criar Storybook local 11 componentes | Estados `default..error` + harness isolado |
| `/simulation` | `FIXTURE_ONLY` / `PARTIAL` | Preservado para evolução T2/Palco | Estúdio read-only sem mutação financeira |
| `/simulation/[model]` | `PARTIAL` | Preservado (EventBook em preparo T2) | Usa `CATALOG_V1` + `PRESENTATION_V1` congelados |
| `/verification` | `PARTIAL` | Preservado | Commit-Reveal via `/api/verify` |
| `/wallet` | `PARTIAL` | Preservado (depende Financial Core) | `/api/wallet` sem fabricação de saldo `0,00` |
| `/history` | `PARTIAL` | Preservado | `/api/history` extrato read-only |
| `/help` | `IMPLEMENTED` | Preservado | Central educacional local FCRED |

## 3. Classificação dos Componentes Chave de `apps/player/src/components/`

| Grupo | Componentes | Estado | Dono / Escopo |
| --- | --- | --- | --- |
| Shell & Navegação | `AppShell`, `PlayerShell`, `DesktopHeader`, `DesktopNavigation`, `EmeraldFooter`, `ResponsiveContainer`, `InformativeBanner` | `IMPLEMENTED` | T3 (slots móveis `renderMobile*` congelados p/ T4) |
| Vitrine Home | `EmeraldHeroBanner`, `EmeraldHomeShowcase` | `IMPLEMENTED` | T3 (4 modelos congelados `CATALOG_V1`) |
| UI Primitivos | `Button`, `Input`, `Select`, `Card`, `Modal`, `Skeleton`, `ToastRegion`, `EmptyState`, `AlertBanner`, `Tooltip`, `Badge`, `DataTable`, `ConnectivityBadge`, `ErrorBoundary` | `IMPLEMENTED` (`PARTIAL` em estados visuais) | T3 -> consolidados + `PasswordInput`, `CheckboxField`, `Tabs`, `Avatar` |
| Identidade & Conta | `AuthLayout`, `AccountShell` | `NOT_IMPLEMENTED` | T3 (criados na 05C) |
| Renderers & Estúdio | `PresentationStage`, `Pixi*`, `*Renderer`, `*Charts`, `MathVerificationPanel` | `PARTIAL` | T2 / Palco (inalterados na 05C) |
| Backoffice `:3000` | `apps/backoffice/src/**` (21 páginas, 8 componentes) | `IMPLEMENTED` | Auditoria read-only T3; bloqueado até handoff T1 |

## 4. Regras de Coordenação T2 e T4
- **T4 (Mobile < 1024 px):** detém exclusivamente `MobileHeader`, `MobileDrawer`, `FilterSheet` e `MobileSafeArea` via slots de `AppShellProps`. T3 não cria implementações concorrentes.
- **T2 (Engine / EventBook):** `CATALOG_V1` e `PRESENTATION_V1` permanecem congelados (`CROSS_CONTRACT_STATUS = APPROVED`).
- **Tokens Compartilhados:** `:root` e `:root[data-theme="light"]` em `apps/player/src/app/globals.css` e `docs/player/emerald-design-tokens.json`.
