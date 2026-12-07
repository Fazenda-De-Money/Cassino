# Relatório Final — Missões 14D.4 (`jade-hare`) & 14D.5.1 (Sequência Cinematográfica Integrada)

## 1. Status Consolidado (§30)
- `REFERENCE_DOCUMENT_STATUS`: `DOCUMENTED` (`research/game-documentation/pgsoft/fortune-rabbit/source.pdf`, `Version 1.0.r3`, `2025-07-08`, `9` páginas, SHA-256 `0b4189bf91a61e77347fb186d9bc31f906ec4b9cd1d7dca2ad783bdda087c854`)
- `PROMOTION_PACK_STATUS`: `LICENSE_BLOCKED` (Promotion Pack `#129` PG SOFT bloqueado por licença; `ORIGINAL_IMPLEMENTATION` integral)
- `ASSET_AUDIT_STATUS`: `VERIFIED` (`38` assets em `apps/player/public/art/games/jade-hare/` + `asset-manifest.json` com hashes SHA-256 e `LICENSES.md`)
- `SPLASH_SCREEN_STATUS`: `VERIFIED` (`SCENE_SPLASH` dedicada, `screenshots/A-splash-390x844.png`, botão manual `Iniciar Demonstração`)
- `SCENE_343_STATUS`: `VERIFIED` (grade escalonada `3-4-3` com `10` linhas documentadas + placas numéricas sintéticas `FCRED`)
- `RABBIT_CHARACTER_RIG_STATUS`: `VERIFIED` (`12` estados `RABBIT_*` em `apps/player/src/lib/jade-hare-14d4/rabbit-rig.ts`)
- `EAR_ANIMATION_STATUS`: `VERIFIED` (orelha esquerda/direita com pivô e inércia elástica independentes: `earLeftRot = -0.36`, `earRightRot = 0.36`)
- `CHARACTER_TRANSFORMATION_STATUS`: `VERIFIED` (transformação progressiva `goldMix = 1` + pose frontal sem dupla sobreposição)
- `AUDIO_SYSTEM_STATUS`: `VERIFIED` (síntese Web Audio original `jade-audio-synth.ts`: `ambient`, `movement`, `interface`, `transition`, `character`, `cinematic` + mudo/volume)
- `CINEMATIC_SEQUENCE_STATUS`: `VERIFIED` (14D.5.1 integrada ao palco `3-4-3` sem popup bloqueante, `screenshots/cinematic-14d51-active.png`, `keyframes/keyframes-H-cinematic-transformation-14d51.png`)
- `ANIMATION_LAB_STATUS`: `VERIFIED` (perfil `Lebre 14D.4` no `/mobile-shell-preview/animation-lab-14d2` com `14` controles independentes e `0` artefatos de máscara)
- `RESPONSIVE_STATUS`: `PASSED` (`0px` horizontal overflow em todas as `9` resoluções verificadas)
- `E2E_TEST_STATUS`: `PASSED` (`playwright.jade-hare-14d4.config.ts` `1/1`, plus regressões `obsidian-bull-13d3`, `animation-lab-14d2`, `game-lab-13d2` `100%` aprovadas)
- `PERFORMANCE_STATUS`: `VERIFIED` (`webglActive: true`, `fpsAvg: 17.5`, `frameTimeP95Ms: 66.7`, `drawCallsEstimate: 14`, `textureCount: 20`, `drawFrames: 455`)
- `ACCESSIBILITY_STATUS`: `PASSED` (`axeViolations: 0` WCAG 2.1 AA + fallback SVG `JadeHareSvgStage.tsx`)
- `CSP_SECURITY_STATUS`: `PASSED` (`pixi.js/unsafe-eval` + `loadLocalPixiTexture`, `0` violações CSP, Semgrep `210` regras / `0 findings`)
- `VIDEO_EVIDENCE_STATUS`: `VERIFIED` (`7` vídeos WebM VP9 `E–K` gravados e inspecionados via `ffprobe`)
- `BUILD_STATUS`: `PASSED` (`vitest` `30` arquivos / `100` testes, `tsc --noEmit`, `eslint`, `next build` `50/50` rotas)
- `LOCAL_PREVIEW_URL`: `http://127.0.0.1:3304/mobile-shell-preview/game-lab-13d2/jade-hare` (`HTTP 200`, `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`)

## 2. Matriz Responsiva (9 Resoluções — `metrics-jade-hare-14d4.json`)
| Viewport | Overflow Horizontal | Status |
|---|---|---|
| `320x568`, `360x800`, `390x844` | `0px` | `PASSED` |
| `414x896`, `430x932`, `768x1024` | `0px` | `PASSED` |
| `1080x2340`, `1440x900`, `1920x1080` | `0px` | `PASSED` |

## 3. Vídeos WebM VP9 (`recordings/` — `metrics-jade-hare-14d4.json`)
| Arquivo | Dimensão (`pix_fmt`) | Frames | Duração (`s`) | Tamanho (`bytes`) |
|---|---|---|---|---|
| `E-rabbit-idle.webm` | `1280x860` (`yuv420p` @ `12/1`) | `28` | `2.33` | `147042` |
| `F-rabbit-ears.webm` | `1280x860` (`yuv420p` @ `12/1`) | `29` | `2.42` | `137995` |
| `G-rabbit-body.webm` | `1280x860` (`yuv420p` @ `12/1`) | `28` | `2.33` | `131227` |
| `H-cinematic-transformation-14d51.webm` | `390x844` (`yuv420p` @ `12/1`) | `64` | `5.33` | `229904` |
| `I-symbol-movement.webm` | `390x844` (`yuv420p` @ `12/1`) | `43` | `3.58` | `180585` |
| `J-info-overlay.webm` | `390x844` (`yuv420p` @ `12/1`) | `15` | `1.25` | `93495` |
| `K-return-initial.webm` | `1280x860` (`yuv420p` @ `12/1`) | `43` | `3.58` | `187947` |
