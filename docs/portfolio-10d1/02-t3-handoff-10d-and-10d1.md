# Handoff Incremental T3 — Missões 10D + 10D.1

**Worktree origem (T4):** `core-zero-t04-player-mobile` · **Branch:** `feat/t04-117-handoff-manifests-and-bundle-10d1`
**Worktree T3 preservada (não modificada):** `core-zero-t03-unified-07c` (`HEAD = 77dce9c`)
**Dependências npm adicionadas:** `0` (`package.json` e `pnpm-lock.yaml` intactos)
**Contratos congelados preservados:** `CATALOG_V1`, `PRESENTATION_V1`, `@core-zero/consumer-lab@0.2.0`, `next.config.ts`, Home `/`, `/catalog`, `:3002`.

## 1. Alerta Obrigatório de CSP para o Terminal 3 (`77dce9c`)
- Os renderizadores PixiJS v8 (`EmeraldRoulettePixi.tsx` e `EmeraldSlotsPixi.tsx`) utilizam `import "pixi.js/unsafe-eval"` e carregam texturas locais via `loadLocalPixiTexture()` (`src/lib/renderer/pixi-lifecycle.ts`, baseado em `Image` + `decode()` + `img-src 'self'`).
- A worktree T3 (`77dce9c`) **não** possui `pixi.js/unsafe-eval` caso ainda utilize Pixi v8 padrão; ao integrar as melhorias 10D em qualquer rota T3 sob CSP estrita (sem `'unsafe-eval'` global), manter o import `pixi.js/unsafe-eval` e o loader local sem `blob:` / `data:` dinâmicos.

## 2. Mapa de Arquivos & Rotas Entregues (`10D` + `10D.1`)

### 2.1 Renderizadores e Ciclo de Vida WebGL (`PR-T04-102`..`109`)
- `apps/player/src/lib/renderer/pixi-lifecycle.ts` — `hasWebGlRuntimeApi()`, `detectWebGlSupport()` com liberação imediata de `WEBGL_lose_context`, `loadLocalPixiTexture()`.
- `apps/player/src/components/presentation-05d/models/EmeraldRoulettePixi.tsx` e `EmeraldSlotsPixi.tsx` — sprites/atlas 2.5D pré-renderizados, `autoStart: false`, `render-on-demand` (`0` idle draws), suspensão em `visibilitychange`.
- `apps/player/src/components/presentation-05d/models/{EmeraldDiceStage,EmeraldCoinStage}.tsx`, `use-consumer-runtime.ts`, `EmeraldReplayAndExplanation.tsx` — sombra ancorada no Dado D6, aro 3D/sheen CSS no CoinFlip, supressão de spoiler no Replay.
- `apps/player/public/art/emerald/stage/` — fontes SVG, PNGs lossless e WebPs 2.5D originais (`roulette-{rim,wheel,ball}-25d.webp`, `slots-atlas-25d.webp` + `json`).

### 2.2 Portfólio Simplificado Mobile-First e 8 Interfaces (`PR-T04-112`..`116`)
- `apps/player/src/components/portfolio-10d1/PortfolioGameShell.tsx` — shell minimalista (header compacto, palco dominante, resultado em 1 linha, deck inferior ergonômico e modal `ℹ` com regras/acessibilidade/link opcional para `/mobile-shell-preview/stage/[model]`).
- `apps/player/src/components/portfolio-10d1/CanonicalPortfolioStage.tsx` — adaptador dos 4 modelos V1 congelados (`roulette_eu`, `slots_3x1`, `dice`, `coinflip`) para o shell simplificado.
- `apps/player/src/lib/portfolio-10d1/{demo-scenarios.ts,use-demo-preferences.ts,portfolio-catalog.ts}` — cenários sintéticos determinísticos e catálogo das 8 interfaces.
- `apps/player/src/components/portfolio-10d1/demos/{MinesVisualDemo,WheelVisualDemo,CrashVisualDemo,JackpotVisualDemo}.tsx` — 4 demonstrações visuais isoladas 100% client-side.
- `apps/player/public/art/emerald/portfolio/` — 4 cards 3D originais (`card-{mines,wheel,crash,jackpot}.jpg` + `opt/*-{480,768}.{avif,webp}`).
- `apps/player/src/app/mobile-shell-preview/portfolio/page.tsx` e `[game]/page.tsx` — galeria pura DOM/picture (`0` WebGL, Lighthouse Perf `100`) e páginas individuais.

## 3. URLs Locais Avaliáveis em `:3304`
- Galeria Experimental (8 cards): `http://127.0.0.1:3304/mobile-shell-preview/portfolio`
- Canônicos V1 (`IMPLEMENTED`): `/mobile-shell-preview/portfolio/{roulette,slots,dice,coinflip}`
- Isolados (`VISUAL_DEMO`): `/mobile-shell-preview/portfolio/{mines,wheel,crash,jackpot}`
- Estúdio Técnico preservado (`05D`–`10D`): `/mobile-shell-preview/stage/{roulette_eu,slots_3x1,dice,coinflip}`

## 4. Comandos de Validação e Risco de Conflito
- **Risco de conflito:** Baixo/zero nas rotas de produção (`/`, `/catalog`, `/simulation/*`), pois todo o portfólio 10D.1 reside sob `mobile-shell-preview/portfolio` e `portfolio-10d1/`.
- **Validação local:**
  - `cd apps/player && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
  - `./node_modules/.bin/playwright test -c playwright.graphics-10d.config.ts`
  - `./node_modules/.bin/playwright test -c playwright.portfolio-10d1.config.ts`
  - `uvx --offline semgrep --config .semgrep-player.yml src/`
