# Matriz de Consolidação das Branches (`origin/main` + `Cassino-design-lab`)

Resolução integral do achado `TB-CRIT-003` preservando PRs `#56`–`#63` da `origin/main` (`c6b7db0b`) sobre um único shell canônico (`CanonicalFrame` / `ShellA`) sem reintroduzir rotas administrativas ou PGSoft bloqueadas.

| Componente / Rota | Origem | Commit(s) | Destino no Player / Backoffice | Segurança / Fronteira | Estado |
|---|---|---|---|---|---|
| Contrato `session-query.ts` + `Avatar.tsx` | Novo (`frontend-02`) | `2714521e`, `d42af235` | `apps/player/src/lib/auth/session-query.ts`, `components/ui/Avatar.tsx` | Zero token em `localStorage`; fallback seguro sem inventar identidade | `CONSOLIDATED` |
| Identidade tipada `BRAND` + `.webp` | `7510dbc4` + Novo | `4715d69b` | `apps/player/src/config/brand.ts`, `apps/backoffice/src/config/brand.ts`, `public/brand/*.webp` | Remoção dos `.svg` antigos; logos locais licenciados | `CONSOLIDATED` |
| `ChipPreloader` + `loading.tsx` | `7510dbc4` | `110b53cc` | `apps/player/src/components/ui/ChipPreloader.tsx`, `app/loading.tsx`, `design-lab/preloader` | Link acessível corrigido | `CONSOLIDATED` |
| Contrato `resolveGameReturn` | `7510dbc4` + hardening | `110b53cc` | `apps/player/src/lib/navigation/{game-return,use-game-return}.ts` | Bloqueia open-redirect e rotas `/mobile-shell-preview`, `/jogos`, `/design-lab`, `/auth-preview`, `/api` | `CONSOLIDATED` |
| `WalletHeader` + `/design-lab/carteira` | `7510dbc4` | `fd983924` | `apps/player/src/components/layout/canonical/WalletHeader.tsx` | Estado explícito `WALLET_UNAVAILABLE`/`WALLET_ERROR` sem falso `R$ 0,00` | `CONSOLIDATED` |
| `DepositPanel` + `/wallet/deposit` | `7510dbc4` | `0e5d640c` | `apps/player/src/app/wallet/deposit/page.tsx`, `components/layout/canonical/DepositPanel.tsx` | Somente demonstrativo FCRED (`REAL_MONEY_ENABLED = FALSE`) | `CONSOLIDATED` |
| `CanonicalFrame` + `design-lab/**` + `session.ts` | `7510dbc4` + wrapper | `92f9ae44` | `apps/player/src/components/layout/canonical/CanonicalFrame.tsx`, `design-lab/**` | Zero links para `/admin`, `/jogos/pg` ou `/mobile-shell-preview` em `nav.ts`/`ShellA` | `CONSOLIDATED` |
| `PlayerShell`, `page.tsx`, `/favorites`, `/recent`, `next.config.ts` | `7510dbc4` + `c6b7db0b` | `d087f624` | `apps/player/src/components/layout/PlayerShell.tsx`, `app/{favorites,recent}/page.tsx`, `next.config.ts` | Mesclagem preserva `rewrites()` + `arcadeHeaders` (PR #62) e adiciona `redirects()` | `CONSOLIDATED` |
| `/catalog` canônico | `7510dbc4` | `cc2e1404` | `apps/player/src/app/catalog/page.tsx` | Renderiza template canônico via `CanonicalFrame` | `CONSOLIDATED` |
| Limpeza de shell/rotas legadas (`AppShell`, `DesktopHeader`, `/profile`, `/settings`, etc.) | Remoção sobre `origin/main` | `0cfa553d`..`ecfcbd5f` | Arquivos removidos em 5 lotes `<= 456L` | Não remove `apps/player/src/config/navigation.ts` (exclusivo Terminal A) | `REMOVED_SAFELY` |
| WOFF2 Fonts (`UbuntuSans-Variable` + `NotoSerifDisplay-Bold`) + a11y `GameCard` | Refinamento `frontend-02` | `5546e795` | `apps/{player,backoffice}/src/app/{layout.tsx,globals.css}`, `design-lab/{shared/ui.tsx,a/a.css}` | 0 violações `axe-core`, alvos `>= 44px` | `CONSOLIDATED` |
| Backoffice 404, masked users, catalog, CMS preview, analytics | Novo (`frontend-02`) | `7a9eedd4`, `0718dd07`, `44112648`, `c7be81c6` | `apps/backoffice/src/app/{not-found.tsx,backoffice/{users,catalog,content,reports}/page.tsx}` | Somente leitura / fixtures locais; zero alteração de PAM/auth do Terminal A | `IMPLEMENTED` |

Detalhamento máquina-legível em `component-migration-manifest.json`.
