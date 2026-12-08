# Relatório de Entrega — Missão 14D.LYNX V2 (Guardião Lynx · Templo de Jade)

Branch: `feat/t04-guardian-lynx-v2`  
Escopo aprovado: **Opção A** (Bíblia Visual V2 + jogo 3×3 jogável com FCRED + animação contínua em segundo plano com pausa manual)

---

## Matriz dos 10 Critérios (Bíblia Visual V2)

| Eixo | Status | Evidência objetiva e observações |
| --- | --- | --- |
| `CHARACTER_ART` | **PASS** | Pintura digital 2D volumétrica original na paleta V2 (`#0B1411`, `#0A5B3F`, `#10C27A`, `#D9B56A`, `#C89B65`, `#F5E4C6`), masters em `2048px` (`character/lynx-front-master.webp`, `lynx-gold-master.webp`), folha-contato e 4 prints inspecionados sem halo magenta ou recortes de prancha de PDF. |
| `RIG` | **PASS** | Camadas RGBA isoladas (`torso_armor`, `head_base`, `ear_L`, `ear_R`, `arm_L`, `arm_R`, `cape_back`, `gold_overlay`), atlas empacotado (`rig/atlas.webp` / `.png` `2048×2048`, padding `4px`, `atlas.json`), esqueleto hierárquico `root→pelvis→spine→neck→head→ear_L/R` + `cape_01..04` (`rig/rig.json`) e `PIXI.MeshPlane` na capa (`lynx-rig-stage.ts`). |
| `EXPRESSIONS` | **PASS** | 6 expressões originais `512×512` RGBA em `expressions/` (`neutral`, `alert`, `smile`, `surprise`, `roar`, `eyes_closed`) preservando padrão facial e acionáveis individualmente via `GuardianLynxLabDrawer.tsx`. |
| `POSES` | **PASS** | 6 poses em `poses/` (`standing`, `crossed_arms`, `open_hand`, `side_step`, `raised_arms`, `golden_pose`) acionáveis no Laboratório V2 com transições por `SceneController` (`IDLE→PREPARE→PLAY→HOLD→EXIT→IDLE`) e cinemática articulada (`evaluateLynxRigV2`). Nota: `open_hand` e `side_step` utilizam composição modular a partir das peças de rig com articulação por pivô. |
| `SCENE` | **PASS** | Templo de Jade original em 3 planos (`backgrounds/temple-{bg,mid,fg}.webp`, zero herança do tema carmim V1), moldura 3×3 em jade fosco + ouro escovado (`lynx-scene-draw.ts`), 7 símbolos originais `512×512` RGBA com margem 12% (`jade-gem`, `paw-medallion`, `guardian-shield`, `amber-lantern`, `emerald-scroll`, `jade-flower`, `jade-leaf`) e parada determinística sem teleporte (`buildDeterministicReelStrip`). |
| `AUDIO` | **PASS** | 6 arquivos originais em `audio/` (`ambience_loop`, `ui_click`, `cloth_move`, `character_gesture`, `scene_enter`, `scene_exit`) sintetizados em `48 kHz` WAV + OGG + MP3 sem uso do MP3 proprietário. `LynxAudioEngine` inicia apenas após gesto do usuário, persiste mute/volume (`65%` padrão) e cancela buffers no `dispose`. |
| `ACCESSIBILITY` | **PASS** | Auditoria `@axe-core/playwright` em `320×568`, `390×844` e `1440×900` na rota `/demos/guardian-lynx`: `0` violações `serious` ou `critical`, `overflowX: 0`, alvos `>= 44px`, `GuardianLynxSvgStage` estático/acessível + suporte completo a `prefers-reduced-motion` + pausa manual. |
| `PERFORMANCE` | **PARTIAL** | Em Chrome headless com rasterização por software (`SwiftShader`): `webglActive: true`, `27` texturas carregadas, `fpsAvg: 17.1–18.3`, `frameTimeP95Ms: 100ms`, `0` falhas HTTP/console e WebM gravado (`9.24s`, `vp9 1280×800`). Em CPU/software SwiftShader não atinge os `60 FPS` nominais esperados em GPU dedicada; pooling de partículas e atlas `2048²` foram aplicados para hardware compatível. |
| `LICENSES` | **PASS** | Todos os `66` ativos originais inventariados em `public/art/games/guardian-lynx/asset-manifest.json` (`v2.0.0`) com hashes SHA-256 verificados em teste unitário e proveniência documentada em `LICENSES.md`. |
| `PREVIEW_URL` | **PASS** | `http://127.0.0.1:3002/demos/guardian-lynx` validado em produção local integrada (`apps/player` + PAM `:3000`). |

---

## Verificações executadas
- `pnpm lint`: `0` erros (`30` warnings preexistentes).
- `pnpm typecheck`: `0` erros.
- `pnpm test`: `41` arquivos / `149` testes passando (incluindo integridade SHA-256 dos `66` arquivos do manifesto, `buildDeterministicReelStrip`, `SceneController` e `GuardianLynxLabDrawer`).
- `pnpm build`: Next.js 16.5.1 (Turbopack) compilado com sucesso (`71/71` páginas).
- Playwright + `@axe-core/playwright` (`320×568`, `390×844`, `1440×900`): `0` violações `serious`/`critical`, `0` erros de console/HTTP, `0` overflow horizontal.
- `ffprobe` no vídeo `research/game-lab-14d-lynx/recordings/lynx-v2-demo.webm`: `vp9`, `1280×800`, `9.24s`, `2.09 MB`.
