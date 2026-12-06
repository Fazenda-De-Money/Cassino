# Missão 10D — Comparativo de Performance e Higiene WebGL (BEFORE vs AFTER)

**Base medida:** `:3304` · Viewport `390x844` · Chrome Headless `158.0.8127.88` · PixiJS `8.23.0`.
**Limitações explícitas:** `PLAYWRIGHT_WEBKIT = UNAVAILABLE_OFFLINE`, `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED`, `CodeQL CLI = UNAVAILABLE`.

## 1. WebGL & Render-on-Demand (`baseline-before-10d.json` vs `metrics-after-10d.json`)

| Palco | Métrica | BEFORE | AFTER | Delta |
|---|---|---:|---:|---|
| `roulette_eu` | `idleDraws600ms` (em repouso) | 175 | 0 | -100% |
| `roulette_eu` | `completedIdleDraws` | — | 0 | Ocioso = 0 |
| `roulette_eu` | `avgDrawsPerFrame` | 5 | 1 | -80% |
| `roulette_eu` | `texUploads` / `texturesCreated` | 39 / 39 | 5 / 5 | -87.2% |
| `roulette_eu` | `buffersCreated` | 6 | 2 | -66.7% |
| `roulette_eu` | FPS (SwiftShader / GPU AMD) | — / — | 60.0 / 60.0 | Estável 60 FPS |
| `slots_3x1` | `idleDraws600ms` (em repouso) | 490–518 | 0 | -100% |
| `slots_3x1` | `completedIdleDraws` | — | 0 | Ocioso = 0 |
| `slots_3x1` | `avgDrawsPerFrame` (`max`) | 12.9 (14) | 5.1 (10) | -60.5% |
| `slots_3x1` | `texUploads` / `texturesCreated` | 58 / 16 | 3 / 3 | -94.8% uploads |
| `slots_3x1` | `buffersCreated` | 28 | 4 | -85.7% |
| `slots_3x1` | FPS (SwiftShader / GPU AMD) | — / — | 60.0 / 60.0 | Estável 60 FPS |
| `dice` | FPS (SwiftShader / GPU AMD) | 60.0 / — | 57.9 / 60.0 | Sombra ancorada + anti-spoiler |
| `coinflip` | FPS (SwiftShader / GPU AMD) | 52.3 / 60.0 | 56.8 / 60.0 | Aro 3D + sheen compositor-only |

## 2. Lighthouse Mobile (`lighthouse-before-after-10d.json`)

| Rota | Perf BEFORE -> AFTER | LCP BEFORE -> AFTER | TBT BEFORE -> AFTER | CLS |
|---|---:|---:|---:|---:|
| `/mobile-shell-preview` | 100 -> 100 | 1206ms -> 1731.2ms | 30ms -> 36.0ms | 0 -> 0 |
| `/stage/roulette_eu` | 71 -> 93 (+22) | 903ms -> 904.1ms | 2389ms -> 312.5ms (-86.9%) | 0.0066 -> 0.0074 |
| `/stage/slots_3x1` | 71 -> 83 (+12) | 903ms -> 903.9ms | 2356ms -> 688.5ms (-70.8%) | 0 -> 0 |
| `/stage/dice` | 100 -> 100 | 903ms -> 903.1ms | 31ms -> 33.5ms | 0 -> 0 |
| `/stage/coinflip` | 100 -> 100 | 904ms -> 902.8ms | 58ms -> 33.0ms (-43.1%) | 0 -> 0 |

## 3. Evidência FFmpeg (`ffmpeg-keyframes-10d.json`) e Privacidade
- `roulette_eu-demo.webm`: 66 frames a 6 fps, 65 pares com delta > 0.05 (`maxMeanRgbDelta = 5.7884`).
- `slots_3x1-demo.webm`: 47 frames a 6 fps, 45 pares com delta > 0.05 (`maxMeanRgbDelta = 18.1229`).
- `dice-demo.webm`: 35 frames a 6 fps, 33 pares com delta > 0.05 (`maxMeanRgbDelta = 13.2711`).
- `coinflip-demo.webm`: 33 frames a 6 fps, 30 pares com delta > 0.05 (`maxMeanRgbDelta = 15.156`).
- Zero fingerprinting GPU no DOM (`data-webgl-renderer === null`) e liberação de contexto `WEBGL_lose_context` no detector.
