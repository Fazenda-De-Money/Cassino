# Validação WebGL em GPU Física e Protocolo de Dispositivo Móvel (06D)

## Status de Hardware Validado

- **GPU Física da Workstation (VALIDADA):** `AMD Radeon Graphics (radeonsi, renoir, ACO)`, backend ANGLE `gl-egl`, `OpenGL ES 3.2`.
- **Dispositivo Móvel Físico (`MOBILE_PHYSICAL_DEVICE`):** **`NOT_VALIDATED`** nesta estação local (nenhum aparelho físico Android/iOS conectado via ADB/USB-C).

## Evidências Medidas na GPU AMD Radeon (`real-gpu-amd-webgl`)

Fonte bruta: [`real-gpu-validation-raw.json`](./real-gpu-validation-raw.json), obtida em `apps/player/playwright.presentation-06d.config.ts` (`viewport: 390x844`):

```text
Flags Chromium: --no-sandbox --disable-dev-shm-usage --enable-webgl --ignore-gpu-blocklist --use-gl=angle --use-angle=gl-egl
```

| Modelo | WebGL Unmasked Renderer (`data-webgl-renderer`) | FPS na GPU | Recuperação `webglcontextlost` | Desfecho Preservado | Screenshot |
| --- | --- | ---: | --- | --- | --- |
| `roulette_eu` | `ANGLE (AMD, AMD Radeon Graphics (radeonsi renoir ACO), OpenGL ES 3.2)` | **60,0** | `true` (transição automática para SVG + banner) | `19:RED (WIN_RED)` | [`roulette_eu-webgl-gpu.png`](./screenshots/roulette_eu-webgl-gpu.png) |
| `slots_3x1` | `ANGLE (AMD, AMD Radeon Graphics (radeonsi renoir ACO), OpenGL ES 3.2)` | **60,0** | n/a | `CHERRY\|LEMON\|CHERRY (DOUBLE_CHERRY)` | [`slots_3x1-webgl-gpu.png`](./screenshots/slots_3x1-webgl-gpu.png) |

A perda real de contexto (`new Event("webglcontextlost", { cancelable: true })` sobre `<canvas data-testid="roulette-pixi-canvas">`) acionou `attachContextLossHandlers`, alternou para `EmeraldRouletteSvg`, exibiu `fallback-active-notice` ("recuperado após perda de contexto WebGL") e manteve o resultado idêntico ([`roulette_eu-webgl-context-lost-recovery.png`](./screenshots/roulette_eu-webgl-context-lost-recovery.png)).

## Protocolo Reproduzível para Hardware Móvel Físico (Android Chrome / iOS Safari)

1. Expor porta `:3304` exclusivamente por túnel local `adb reverse tcp:3304 tcp:3304` (Android com USB debugging, sem exposição fora de loopback).
2. Abrir `http://127.0.0.1:3304/mobile-shell-preview/stage/roulette_eu` e `slots_3x1` em `chrome://inspect`.
3. Verificar via DevTools: `document.querySelector('[data-testid="roulette-pixi-canvas"]')?.dataset.webglRenderer` (não pode conter `SwiftShader`), medir `60 FPS` em `PLAYING`, testar rotação retrato/paisagem, troca de aba e retorno com zero erros no console.
4. No iOS Safari (WebKit Remote Inspector), repetir etapas 2–3 validando `safe-area-inset-*`, ausência de zoom bloqueado e disparo do banner de fallback ao simular perda de contexto WebGL.
