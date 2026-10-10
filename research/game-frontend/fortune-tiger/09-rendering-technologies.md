# 09 — Análise Tecnológica Frontend e Auditoria de Licenças (Seção 13 & Seção 3)

## 1. Tecnologias por Camada (Classificação Rigorosa)

### No Fortune Tiger (`TARGET_URL` bloqueado por Cloudflare -> sem inspeção DOM/WebGL ao vivo)
- **WebGL / HTML5 Canvas multiplataforma:** `DOCUMENTED` (compatível iOS/Android/Desktop HTML5 sem plugins).
- **Motor Cocos Creator + Animação Skeletal 2D (ex.: Spine):** `DOCUMENTED` / `INFERRED` por literatura técnica da indústria e arquitetura visual das 3 capturas (rig modular sobre templo em camadas, texto estilizado com stroke, dimming por célula), **não confirmado via inspeção de runtime ao vivo** (`NOT_OBSERVED` em DevTools pela barreira 403/headless).

### No CORE_ZERO (`http://127.0.0.1:3304/mobile-shell-preview/portfolio/slots` — `OBSERVED` ao vivo)
- **Renderização Híbrida DOM + WebGL2 (`OBSERVED`):** `1` `<canvas>` (`slots-pixi-canvas`, `PixiJS 8.23.0` via `pixi.js/unsafe-eval`), `101` elementos DOM (shell responsivo React 19 / Next.js 16.5), `5` SVGs de ícones.
- **Telemetria WebGL2 real (`390x844`, 1 rodada manual):** `440` draw calls durante o giro, `3` texturas, `4` buffers, `0` draw calls ociosos após parada (`render-on-demand`), carregamento `913ms–1146ms`.
- **Formatos de assets:** atlas `576x512` em `WebP` (`35.552 B`), cards da galeria em `AVIF` (`9.1–16.5 KB`) e `WebP`, carregados via `loadLocalPixiTexture()` sob CSP estrita (`img-src 'self'`, sem `unsafe-eval` global).

## 2. Matriz de Licenças das 12 Ferramentas da Seção 3

| Ferramenta / Repo | Licença (GitHub API) | Status nesta Missão 13D | Elegibilidade CORE_ZERO |
|---|---|---|---|
| `microsoft/playwright` | `Apache-2.0` | **EXECUTADA** (`1.65.2`, capturas 5 viewports + traces WebGL2) | Aprovada (QA dev/CI) |
| `ChromeDevTools/devtools-protocol` | `BSD-3-Clause` | **EXECUTADA** (CDP `Page.startScreencast` em `390x844`) | Aprovada (QA dev/CI) |
| `FFmpeg/FFmpeg` | `NOASSERTION` (GPL/LGPL mix) | **EXECUTADA** (vídeo `.webm`, `8` keyframes e storyboard local) | Uso apenas em pipeline local/CI (nunca linkar no bundle web) |
| `pixijs/pixijs-skills` | `MIT` | **CONSULTADA / APLICADA** (atlas único, mask única, batching) | Aprovada (`MIT`) |
| `emilkowalski/skills` | `MIT` | **CONSULTADA / APLICADA** (micro-transições `ease-out`, reduced motion) | Aprovada (`MIT`) |
| `ChromeDevTools/chrome-devtools-mcp` | `Apache-2.0` | `UNAVAILABLE` (não instalado localmente; substituído por Playwright + CDP) | Compatível (`Apache-2.0`) |
| `microsoft/playwright-mcp` | `Apache-2.0` | `UNAVAILABLE` (não instalado localmente; substituído por Playwright CLI) | Compatível (`Apache-2.0`) |
| `mapbox/pixelmatch` | `ISC` | `UNAVAILABLE` (`npm absent`; substituído por `PIL.ImageChops` + RMSE) | Compatível (`ISC`) |
| `morluto/rea` | `MIT` | `UNAVAILABLE` (não aplicado a binários comerciais pela regra de segurança) | Compatível somente em artefatos próprios |
| `BabylonJS/Spector.js` | `MIT` | `UNAVAILABLE` (substituído por hooks WebGL2 via `addInitScript` no CORE_ZERO) | Compatível (`MIT`, dev only) |
| `emiliodominguez/threejs-skills` | `MIT` | `UNAVAILABLE` (`THREE_JS_IMPLEMENTATION = FALSE`) | Fora do escopo 2.5D atual |
| `EsotericSoftware/spine-runtimes` | `NOASSERTION` (Comercial Spine Editor) | **`LICENSE_BLOCKED`** (exige licença comercial do Spine Editor por usuário/produto) | **Proibido sem contrato comercial** — usar rig modular próprio em PixiJS |
