# 04. Relatório de Performance — Fortune Tiger (`T05 · Renders 3D PBR`)

Medições obtidas em Chrome Headless via CDP (`127.0.0.1:3505`, `labs/t05-external-game-lab/capture-evidence.mjs`):

| Métrica | Valor medido | Meta / Critério |
| --- | --- | --- |
| Carregamento assíncrono (`ImageLoader`) | `12/12` renders 3D WebP | `100%` carregados |
| FPS médio (`window.__T05_TELEMETRY__.fps`) | `60 FPS` (`180` amostras) | `>= 60 FPS` |
| Frame time `p50` / `p95` | `16.7 ms` / `16.7 ms` | `<= 16.7–20 ms` |
| `JSHeapUsedSize` (CDP) | `1.222.596 bytes` (~`1.17 MB`) | Baixo consumo em memória |
| DOM `Nodes` / `LayoutCount` | `351` nós / `409` layouts | DOM enxuto |
| Erros de console / Exceções JS | `0` / `0` | `0` |
| Overflow horizontal (`1440×900` e `390×844`) | `false` (`scrollWidth <= innerWidth`) | `0 px` de overflow |
| Alvos táteis visíveis | `100% >= 44px` | `>= 44px` |
| Vídeo MP4 (`ffprobe-video.json`) | `1440×900`, `h264/yuv420p`, `12 fps`, `24` frames, `2.00 s` | Reproduzível offline |
