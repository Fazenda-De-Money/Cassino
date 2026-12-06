# Comparativo de Performance, Assets e Auditoria QA (Mission 08D.1)

Data: 2026-12-04 · Worktree: `core-zero-t04-player-mobile` · Base: `ab9d660` (PR-T04-093)  
Ambientes de teste: Chromium Playwright (`148.0`), Lighthouse Mobile (`13.7.0`), GPUs virtuais/reais (`SwiftShader` WebGL vs `gl-egl` AMD Radeon).  
Limitações explícitas do ambiente offline: `PLAYWRIGHT_WEBKIT = UNAVAILABLE_OFFLINE`, `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED`, `CodeQL CLI = UNAVAILABLE`.

## 1. Lighthouse Mobile (BEFORE `ab9d660` vs AFTER `5d3ca6c`)

| Rota | Métrica | BEFORE | AFTER | Delta | Meta |
| --- | --- | --- | --- | --- | --- |
| `/mobile-shell-preview` | Performance | `75` | `100` | `+25` | `>= 90` |
| `/mobile-shell-preview` | LCP | `11255 ms` | `1205 ms` | `-89.3%` | `<= 2500 ms` |
| `/mobile-shell-preview` | TBT | `39 ms` | `34 ms` | `-12.8%` | `<= 200 ms` |
| `/mobile-shell-preview` | CLS | `0` | `0` | `0` | `<= 0.1` |
| `/mobile-shell-preview` | Image Bytes | `3,414,989 B` | `104,967 B` | `-96.9%` | redução expressiva |
| `/mobile-shell-preview` | Total Weight | `3,677,514 B` | `370,971 B` | `-89.9%` | mínimo |
| `/mobile-shell-preview/stage/coinflip` | Performance / LCP / TBT | `100 / 904 ms / 30 ms` | `100 / 903 ms / 30 ms` | estável | `<= 200 ms` TBT |
| `/mobile-shell-preview/stage/roulette_eu` | Performance / LCP / TBT | `70 / 904 ms / 41075 ms` | `71 / 904 ms / 2815 ms` | Pixi SwiftShader CPU | hardware real recomendado |
| `/login` | Performance / LCP / TBT | `100 / 756 ms / 70 ms` | `100 / 904 ms / 74 ms` | estável | `<= 200 ms` TBT |

*Observação metodológica:* `roulette_eu` manteve `A11y = 100`, `BP = 96`, `LCP = 904 ms` e `CLS = 0.0066`; o `TBT = 2815 ms` em Lighthouse headless reflete rasterização SwiftShader do `WebGL2Renderer` do PixiJS (`545,479 B` de script), não exibindo travamento na execução direta GPU AMD (`60 FPS`).

## 2. Otimização de Assets (`apps/player/public/art/emerald/`)

Originais JPG preservados integralmente sem recompressão destrutiva; variantes responsivas geradas via `ffmpeg 7.0.2`:

| Asset | JPG Original | AVIF Desktop/Tablet | AVIF Mobile | WebP Mobile | Decode AVIF (`metrics-after`) | Prioridade LCP |
| --- | --- | --- | --- | --- | --- | --- |
| `hero-emerald` | `595 KiB` | `1376w: 26 KiB` | `768w: 13 KiB` (`13,163 B` wire) | `768w: 24 KiB` | `0.1 ms` | `eager` + `fetchPriority="high"` |
| `model-roulette` | `673 KiB` | `768w: 19 KiB` | `480w: 12 KiB` (`11,265 B` wire) | `480w: 26 KiB` | `0.5 ms` | `eager` (featured) |
| `model-slots` | `663 KiB` | `768w: 17 KiB` | `480w: 9.0 KiB` (`9,155 B` wire) | `480w: 18 KiB` | `0.0 ms` | `eager` (featured) |
| `model-dice` | `698 KiB` | `768w: 31 KiB` | `480w: 18 KiB` (`17,934 B` wire) | `480w: 33 KiB` | `0.1 ms` | `lazy` (below fold) |
| `model-coin` | `705 KiB` | `768w: 21 KiB` | `480w: 11 KiB` (`11,178 B` wire) | `480w: 24 KiB` | `0.1 ms` | `lazy` (below fold) |

Total de transferência de imagens na dobra/catálogo mobile caiu de `3,414,989 B` (JPG) para `104,967 B` (`-96.9%`), com `<picture>` (`AVIF -> WebP -> JPG`) e `0` erros de transparência ou artefatos visuais.

## 3. CoinFlip (`EmeraldCoinStage.tsx`) — Compositor-Only 3D

| Cenário | FPS | Avg Frame | p95 Frame | `layoutCountDelta` | `recalcStyleDelta` | Renders PLAYING | Leak após unmount |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **BEFORE** (`ab9d660`, SwiftShader) | `52.8` | `18.95 ms` | `16.8 ms` | `49` | `49` | `1` | `0` |
| **AFTER** (`5d3ca6c`, SwiftShader CPU) | `48.9` | `20.45 ms` | `50.1 ms` | `3` (**-93.9%**) | `48` | `1` | `0` |
| **AFTER** (`5d3ca6c`, **GPU AMD `gl-egl`**) | **`60.0`** | **`16.67 ms`** | **`16.8 ms`** | **`5`** (**-89.8%**) | `58` | `1` | `0` |

Correção visual adicional verificada nos screenshots: a moeda 3D agora usa duas faces reais (`backface-visibility: hidden`) exibindo coroa dourada para `COROA` (`1260deg`) e diamante esmeralda para `CARA` (`1080deg`), sem mutação de texto no `rAF` e com sombra por gradiente radial sem `blur()`.

## 4. QA Mobile (11 Viewports), Formulários, A11y e Segurança

- **11 viewports com `overflowPx = 0` no shell e nos palcos:** `320x568`, `360x640`, `360x800`, `375x812`, `390x844`, `393x852`, `412x915`, `430x932`, `768x1024`, `1024x768`, `844x390` (landscape curto).
- **Formulários `/login` e `/register`:** `fontSizePx = 16` (`14px -> 16px`, zero autozoom iOS) e `heightPx = 48` (`44px -> 48px`), `viewportFit=cover`, `themeColor` dark/light (`themeColorCount = 2`).
- **Regressões pós-edição:** `playwright.mobile-08d1` (`3 passed, 3 skipped`), `presentation-07d` (`3 passed, 3 skipped`), `presentation-06d` (`3 passed, 3 skipped`), `presentation-05d` (`3 passed`), `mobile-shell` (`3 passed`), `vitest` (`22/22` arquivos, `76/76` testes), `tsc` (`0`), `eslint` (`0` erros/avisos), `next build` (`46/46` rotas).
- **Segurança SAST & Runtime:** CSP `0` violações, `unsafe-eval` global ausente, Semgrep offline (`apps/player/.semgrep-player.yml` e `t02-security-rules.yml`: `0 findings` em 47 arquivos TS), `CodeQL CLI = UNAVAILABLE`.
