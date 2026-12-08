# 04. Relatório de Performance — Fortune Tiger (`T05`)

Medições obtidas em Chrome Headless via CDP (`127.0.0.1:3505`, `labs/t05-external-game-lab/capture-evidence.mjs`):

| Métrica | Valor medido | Meta / Critério |
| --- | --- | --- |
| FPS médio (`window.__T05_TELEMETRY__.fps`) | `60 FPS` (`180` amostras) | `>= 60 FPS` |
| Frame time `p50` / `p95` | `16.7 ms` / `16.8 ms` | `<= 16.7–20 ms` |
| `JSHeapUsedSize` (CDP) | `1.193.320 bytes` (~`1.14 MB`) | Baixo consumo em memória |
| DOM `Nodes` / `LayoutCount` | `406` nós / `429` layouts | DOM enxuto |
| Erros de console / Exceções JS | `0` / `0` | `0` |
| Overflow horizontal (`1440×900` e `390×844`) | `false` (`scrollWidth <= innerWidth`) | `0 px` de overflow |
| Alvos táteis visíveis | `100% >= 44px` | `>= 44px` |
| Vídeo MP4 (`ffprobe-video.json`) | `1440×900`, `h264/yuv420p`, `12 fps`, `28` frames, `2.33 s` | Reproduzível offline |
