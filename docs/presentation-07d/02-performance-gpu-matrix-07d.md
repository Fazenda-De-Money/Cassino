# Matriz Comparativa de Performance e GPU — Missão 07D (`PR-T04-092`)

- **Workstation validada:** `ANGLE (AMD, AMD Radeon Graphics (radeonsi renoir ACO), OpenGL ES 3.2)` via `--use-gl=angle --use-angle=gl-egl --enable-webgl --ignore-gpu-blocklist`.
- **Dispositivo físico mobile:** `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED` (`adb devices` com 0 aparelhos conectados).
- **Metodologia:** Amostragem `requestAnimationFrame` de `950ms` em `390x844` + `CDP Performance.getMetrics` em execução limpa sem screencast concorrente; gravações `.webm`/`.gif` executadas em passagem separada de replay (`ffmpeg` + `Page.startScreencast`).
- **Catálogo inicial (`/mobile-shell-preview`):** `loadTimeMs = 919ms`, `pixiChunkLoaded = false` (lazy loading preservado).

## 1. Comparativo GPU Física AMD vs Software SwiftShader vs SVG Fallback

| Modelo | Caminho | FPS (`rAF`) | Avg Frame (ms) | p95 Frame (ms) | Renders `PLAYING` | Load (ms) | Resources pós-unmount |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `roulette_eu` | GPU Física AMD (`gl-egl`) | `60.0` | `16.67` | `16.80` | `1` | — | `0` |
| `roulette_eu` | Software SwiftShader | `60.0` | `16.67` | `16.80` | `1` | `1245` | `0` |
| `roulette_eu` | SVG Fallback isolado | `60.0` | `16.67` | `16.80` | `1` | — | `0` |
| `slots_3x1` | GPU Física AMD (`gl-egl`) | `60.0` | `16.67` | `16.70` | `1` | — | `0` |
| `slots_3x1` | Software SwiftShader | `60.0` | `16.67` | `16.70` | `1` | `1133` | `0` |
| `slots_3x1` | SVG Fallback isolado | `60.0` | `16.66` | `16.70` | `1` | — | `0` |
| `dice` | SVG 2.5D + `rAF` | `60.0` | `16.66` | `16.80` | `1` | `909` | `0` |
| `coinflip` | SVG 2.5D + `rAF` | `52.6` | `19.00` | `33.40` | `1` | `968` | `0` |

## 2. Consumo de Heap, Script e Layout (SwiftShader `390x844`)

| Modelo | `layoutCountDelta` | `scriptDurationDeltaMs` | `heapBeforeBytes` | `heapAfterBytes` | Frames gravados (`Replay`) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `roulette_eu` | `6` | `68.85 ms` | `10.731.736` | `13.252.048` | `130` |
| `slots_3x1` | `5` | `78.10 ms` | `10.511.032` | `14.616.588` | `114` |
| `dice` | `6` | `16.51 ms` | `4.523.256` | `7.471.696` | `72` |
| `coinflip` | `49` | `15.85 ms` | `4.556.768` | `7.078.820` | `67` |

## 3. Recuperação e Achados Observados

- `webglcontextlost` simulado em `roulette_eu` sobre GPU física AMD migrou para `roulette-svg-stage` com aviso acessível preservando `19:RED (WIN_RED)` (`contextLostRecovered = true`).
- `coinflip` registrou `52.6 FPS` e `layoutCountDelta = 49` por alternar dimensões/scale em DOM/SVG durante o giro demonstrativo — ponto documentado como oportunidade de refinamento com `transform: scaleX()` isolado em compositor em ciclos futuros.
- Todos os palcos finalizaram com `playingRenderCount = 1` (limite `<= 4`) e `activeResourcesAfterUnmount = 0`.
