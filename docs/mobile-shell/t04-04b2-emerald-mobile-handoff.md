# Handoff T4 → T3 — CORE_ZERO Mission 04B.2 (Esmeralda Clássica Mobile & Tablet)

- **Branch ativa:** `feat/t04-63-emerald-mobile-screenshots-handoff-and-prs` (`PR-T04-059`..`PR-T04-063`)
- **Worktree:** `/home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile`
- **URL Experimental:** `http://127.0.0.1:3304/mobile-shell-preview` (`:3002` e `core-zero-t03-shell-04a` intocados)
- **Política:** `LOCAL_ONLY = TRUE` | `REAL_MONEY_ENABLED = FALSE` | `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Paridade 1:1 com Proposta A Desktop (Terminal 3)
- **Identidade e Paleta:** `◆ corezero.` com mesmos tokens Dark (`#181a22`, `#1f222e`, `#222532`, `#2b2f40`, `#16b364`, `#07190f`, `#e5b54d`) e Light (`#f6f8fb`, `#edf1f7`, `#ffffff`, `#0c7c43`, `#151822`) em [`mobile-safe-area.css`](apps/player/src/styles/mobile-safe-area.css).
- **Assets Oficiais Compartilhados:** 5 arquivos copiados byte-a-byte em `apps/player/public/art/emerald/` (`hero-emerald.jpg`, `model-roulette.jpg`, `model-slots.jpg`, `model-dice.jpg`, `model-coin.jpg`).
- **Modelos Congelados (`CATALOG_V1` / `PRESENTATION_V1`):** `roulette_eu`, `slots_3x1`, `dice`, `coinflip` em [`emerald-mobile-data.ts`](apps/player/src/components/layout/mobile/emerald-mobile-data.ts).

## 2. Componentes Preservados e Adaptados (`apps/player/src/components/layout/mobile/`)
- **Shell `< 1024px`:** `MobileHeader` (`56px` mobile / `60px` tablet / `44px` short landscape, wordmark oculto `< 360px`), `HamburgerButton` (`48x48px`), `MobileDrawer` (slot `Entrar`/`Criar Conta`, `inert`, `Escape`, auto-close em `>= 1024px`), `MobileFilterSheet` (portaled em `document.body`, `100dvh` mobile / `400px` tablet).
- **Camada Esmeralda Mobile:** `EmeraldMobileHero`, `EmeraldCategoryRail` (scroll horizontal com `scroll-snap` sem setas sobrepostas), `EmeraldMobileShowcase` (busca `>= 16px`, botão `Filtros`, grid `1` col `320px` / `2×2` `360–1023px` / assimétrica `>= 1024px`).

## 3. Validação Executada no Build Final
- `pnpm typecheck && pnpm lint && pnpm build`: **0 erros** (`45/45` páginas).
- `pnpm test` (Vitest): **`14/14` arquivos (`55/55` testes)**.
- Playwright (`playwright.mobile-shell.config.ts`): **`3/3` suítes (`10.2s`)** em `320x568`, `360x800`, `390x844`, `430x932`, `767x800`, `768x1024`, `769x800`, `1023x800`, `1024x768`, `1025x800`, `1179x800`, `1180x800`, `844x390` — `0px` overflow, `0` colisões, `0` alvos `< 44px`, todas imagens carregadas, `prefers-reduced-motion` `<= 0.001s` e **`0` violações WCAG 2.1 AA (`@axe-core/playwright`)** em Dark e Light.
