# Baseline Reproduzível Pré-10D (`HEAD = 19a3443`)

Data: 2026-12-04 · Viewport: `390x844` · Chrome: `158.0.8127.88` · Node: `v24.23.0` · PixiJS: `8.23.0`  
Limitações explícitas: `PLAYWRIGHT_WEBKIT = UNAVAILABLE_OFFLINE` · `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED`.  
Diagnóstico WebGL: executado com Playwright + CDP + profiler WebGL2 local sobre `:3304` (Spector.js MCP/REA não instalados globalmente conforme política de não rodar instaladores desnecessários quando o profiler CDP já captura draw calls, texturas, shaders, buffers e contextos).

## 1. Origem Real dos Contextos WebGL (`roulette_eu` e `slots_3x1`)
A leitura do call-stack de `HTMLCanvasElement.prototype.getContext` provou que os contextos reportados são **cumulativos e não múltiplos canvases renderizando simultaneamente**:
1. `detectWebGlSupport()` (`src/lib/renderer/pixi-lifecycle.ts:19`): cria um canvas `300x150` offscreen e **não libera o contexto** (`WEBGL_lose_context`).
2. `PixiJS isWebGLSupported` (`0x0`): sonda interna efêmera do Pixi.
3. `PixiJS checkMaxIfStatementsInShader` (`0x0`): sonda interna efêmera do Pixi.
4. `PIXI.Application.init` (`300x300` ou `360x170`): **único contexto WebGL2 ativo de renderização**.
5. Leitura extra pós-init nos componentes (`EmeraldRoulettePixi.tsx:98` / `EmeraldSlotsPixi.tsx:123`) para obter `WEBGL_debug_renderer_info` e expor `data-webgl-renderer` no DOM.

## 2. Métricas BEFORE (GPU AMD `gl-egl` vs CPU `SwiftShader`)

| Modelo | FPS (`Swift` / `AMD`) | Idle Draws (`600ms`) | Draws/Frame (`avg`/`max`) | Textures / Uploads | Buffers | LongTasks (`Swift` / `AMD`) | Lighthouse Mobile (`Perf` / `LCP` / `TBT` / `CLS`) |
| --- | :---: | :---: | :---: | :---: | :---: | --- | --- |
| `roulette_eu` | `60.0` / `60.0` | **`175`** (~`291/s` em `IDLE`) | `5` / `5` | `39` / **`39`** | `6` | `397ms, 60ms, 63ms` / `54ms` | `71` / `903 ms` / **`2389 ms`** / `0.0066` |
| `slots_3x1` | `60.0` / `60.0` | **`490` / `518`** (~`830/s` em `IDLE`) | **`12.9` / `14`** | `16` / **`58`** | **`28`** | `347ms, 51ms` / `0` | `71` / `903 ms` / **`2356 ms`** / `0` |
| `dice` | `60.0` / `60.0` | `0` | `0` (SVG) | `0` / `0` | `0` | `0` / `0` | `100` / `903 ms` / `31 ms` / `0` |
| `coinflip` | `52.3` / `60.0` | `0` | `0` (CSS 3D) | `0` / `0` | `0` | `0` / `0` | `100` / `904 ms` / `58 ms` / `0` |
| `/mobile-shell-preview` | — | — | — | — | — | — | `100` / `1206 ms` / `30 ms` / `0` |

Screenshots BEFORE salvos em `docs/graphics-10d/screenshots/before/` (`12` arquivos PNG para os 4 modelos em estados `initial`, `playing`, `result`).
