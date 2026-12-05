# Performance Antes vs Depois — Roleta Europeia e Palcos 06D

## Diagnóstico das Causas-Raiz (Baseline 05D = 46,6 FPS)

1. **Bloqueio silencioso de CSP no PixiJS (`pixi.js@8.23.0`):** `apps/player/next.config.ts` define `Content-Security-Policy` sem `'unsafe-eval'`. Sem `pixi.js/unsafe-eval`, `new PIXI.Application().init(...)` lançava erro em `_unsafeEvalCheck()`, fazendo Roleta e Cilindros caírem em `webgl_unavailable` (`webglCanvasActive: false` em todos os cenários do `05D`).
2. **Re-renders React por frame:** o controlador `05D` atualizava `progress` via `setState` a cada `requestAnimationFrame`, gerando re-render completo do palco (~60/s) durante `PLAYING`.
3. **Custo trigonométrico e repintura SVG:** `EmeraldRouletteSvg` recalculava 37×8 chamadas `Math.sin`/`Math.cos` e 74 strings de `<path>` por render e alterava atributos `cx`/`cy` da bolinha no mesmo `<svg>` da roda.

## Correções Aplicadas (PR-T04-079, PR-T04-080, PR-T04-083)

- **`pixi.js/unsafe-eval` sob demanda:** carregado em paralelo a `import("pixi.js")` apenas em `EmeraldRoulettePixi.tsx` e `EmeraldSlotsPixi.tsx`, mantendo CSP estrita e `/mobile-shell-preview` com `pixiChunkLoaded: false`.
- **Canal imperativo zero re-render:** `EmeraldPresentationRuntime.subscribeProgress()` direciona refs Pixi (`wheelRef`, `ballRef`, `reelRefs`) e refs DOM/SVG sem disparar `setState` durante `PLAYING`.
- **Cache trigonométrico + camadas compositor SVG:** `PRECOMPUTED_POCKETS` + `React.memo(StaticRouletteWheelRing)` + separação da roda (`rotate + translateZ(0)`) e da bolinha (`rotate + scale + translateZ(0)`).

## Comparação Objetiva (390×844, mesma metodologia rAF 950ms + CDP)

Fonte: [`perf-comparison-raw.json`](./perf-comparison-raw.json) e [`real-gpu-validation-raw.json`](./real-gpu-validation-raw.json).

| Modelo / Modo | FPS 05D | FPS 06D | Delta | `playingRenderCount` | WebGL Canvas | Δ Layout | Δ Script (ms) | Memória Antes → Depois |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | --- |
| `roulette_eu` (Pixi SwiftShader) | 46,6 | **60,0** | **+13,4** | 1 | `true` | 6 | 66,13 | 9,15 MB → 13,83 MB |
| `roulette_eu` (SVG Fallback isolado) | 46,6 | **60,0** | **+13,4** | 1 | `false` | — | — | — |
| `roulette_eu` (GPU AMD `gl-egl`) | n/a | **60,0** | — | — | `true` | — | — | — |
| `slots_3x1` (Pixi SwiftShader) | 60,0 | **60,0** | 0,0 | 1 | `true` | 6 | 58,73 | 8,29 MB → 11,85 MB |
| `slots_3x1` (GPU AMD `gl-egl`) | n/a | **60,0** | — | — | `true` | — | — | — |
| `dice` (SVG + 3D tilt) | 60,0 | **60,0** | 0,0 | 1 | `false` | 6 | 18,87 | 4,24 MB → 6,69 MB |
| `coinflip` (SVG + serrilhado 3D) | 60,0 | **60,0** | 0,0 | 1 | `false` | 88 | 20,27 | 4,19 MB → 8,01 MB |

## Conclusão Técnica

- Roleta passou de **46,6 FPS** (`05D`) para **60,0 FPS** tanto no caminho principal **PixiJS WebGL** quanto no **fallback SVG isolado**, com apenas **1 render React** durante todo o estado `PLAYING` (`activeResourcesAfterUnmount = 0` após desmontagem).
- O catálogo inicial `/mobile-shell-preview` permaneceu sem chunk PixiJS (`pixiChunkLoaded: false`, `loadTimeMs: 902`).
