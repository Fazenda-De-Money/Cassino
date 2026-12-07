# Missão 13D.2 — Auditoria dos 28 Repositórios (Engenharia Reversa, Engines & Pipeline de Assets)

- **Política de dependências:** nenhuma engine externa foi adicionada ao `apps/player/package.json`. O stack canônico permanece `Next.js 16` + `React 19` + `PixiJS 8.23.0` + `@core-zero/consumer-lab@0.2.0` + `FFmpeg` CLI + `Playwright`.
- **Engenharia reversa segura:** ferramentas `ChromeDevTools`, `Playwright` e `Spector.js` autorizadas apenas para observação não invasiva em alvos próprios (`127.0.0.1:3304`) ou interfaces públicas sem contorno de DRM/Cloudflare.

| Seção | Repositório | SPDX / Licença | Stars | Último Push | Classificação | Decisão CORE_ZERO |
| --- | --- | --- | ---: | --- | --- | --- |
| sec4 | `morluto/rea` | MIT | 491573 | 2026-12-07 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `morluto/awesome-reverse-engineering` | CC0-1.0 | 2484 | 2026-12-01 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `EncidXVII/claude-reverse-engineering-skill` | Apache-2.0 (LICENSE) | 81 | 2026-11-19 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `BabylonJS/Spector.js` | MIT | 1640 | 2026-12-05 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `ChromeDevTools/chrome-devtools-mcp` | Apache-2.0 | 61401 | 2026-12-03 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `ChromeDevTools/devtools-protocol` | BSD-3-Clause | 1612 | 2026-12-05 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `microsoft/playwright-mcp` | Apache-2.0 | 40618 | 2026-12-01 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `microsoft/playwright` | Apache-2.0 | 101975 | 2026-12-06 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec4 | `NationalSecurityAgency/ghidra` | Apache-2.0 | 102349 | 2026-12-04 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec5 | `cocos/cocos-engine` | MIT (LICENSE) | 9971 | 2026-11-25 | `LICENSE_AUTHORIZED` | Não instalar: redundante com PixiJS + Next.js |
| sec5 | `pixijs/pixijs` | MIT | 49047 | 2026-12-01 | `LICENSE_AUTHORIZED` | Adotado no core (v8.23.0 já instalado no player) |
| sec5 | `pixijs/pixijs-skills` | MIT | 399 | 2026-11-12 | `LICENSE_AUTHORIZED` | Referência de padrões PixiJS v8 |
| sec5 | `EsotericSoftware/spine-runtimes` | Spine Runtimes License (Proprietária) | 5392 | 2026-12-06 | `LICENSE_BLOCKED` | Rejeitado: exige licença comercial Spine Editor |
| sec5 | `EsotericSoftware/spine-scripts` | NONE | 505 | 2026-09-18 | `LICENSE_BLOCKED` | Rejeitado: ausência de arquivo LICENSE no repo |
| sec5 | `DragonBones/DragonBonesJS` | MIT | 866 | 2026-01-23 | `LICENSE_AUTHORIZED` | Não instalado; mantida arquitetura leve React + PixiJS |
| sec5 | `phaserjs/phaser` | MIT | 40978 | 2026-12-05 | `LICENSE_AUTHORIZED` | Não instalar: redundante com PixiJS v8 |
| sec5 | `mrdoob/three.js` | MIT | 120525 | 2026-12-06 | `LICENSE_AUTHORIZED` | Reserva futura para palcos 3D dedicados; não instalado |
| sec5 | `emiliodominguez/threejs-skills` | MIT | 0 | 2026-10-27 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec5 | `emilkowalski/skills` | MIT | 63307 | 2026-12-02 | `LICENSE_AUTHORIZED` | Referência de polimento motion/UI |
| sec5 | `motiondivision/motion` | MIT | 36149 | 2026-12-06 | `LICENSE_AUTHORIZED` | Opcional; CSS + WAAPI nativo já atendem 60 fps |
| sec5 | `airbnb/lottie-web` | MIT | 32833 | 2025-09-01 | `LICENSE_AUTHORIZED` | Opcional; evitar JSONs pesados em mobile |
| sec5 | `ruffle-rs/ruffle` | MIT / Apache-2.0 | 19054 | 2026-12-07 | `LICENSE_AUTHORIZED` | Não aplicável (emulador Flash) |
| sec6 | `odrick/free-tex-packer` | MIT | 1297 | 2026-11-24 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec6 | `FFmpeg/FFmpeg` | LGPL-2.1+ / GPL | 69035 | 2026-12-06 | `LICENSE_AUTHORIZED` | CLI offline para vídeos e storyboards |
| sec6 | `mapbox/pixelmatch` | ISC | 7044 | 2026-11-24 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec6 | `goldfire/howler.js` | MIT | 25481 | 2025-11-23 | `LICENSE_AUTHORIZED` | Avaliado; Web Audio API nativa atende melhor sem dependência extra |
| sec6 | `donmccurdy/glTF-Transform` | MIT | 2126 | 2026-11-30 | `LICENSE_AUTHORIZED` | Referência auditada (sem instalação redundante) |
| sec6 | `blender/blender` | GPL-2.0+ | 23169 | 2026-12-05 | `LICENSE_AUTHORIZED` | Somente autoria offline de assets 3D/renders |

## Estudo de Organização de Assets (Seção 6)
- **Spritesheets & Atlases (`free-tex-packer`):** sprites 2.5D agrupados por domínio em atlas único ou trio leve com dimensões potência-de-2 para reduzir *draw calls*.
- **Rigs vs Medalhões Compostos:** sem uso de Spine proprietário; mascotes usam retratos multi-formato (`AVIF`/`WebP`/`JPG` 384×384 via `TextureManager`) combinados a transforms GPU (`translate`/`scale`) em 60 fps e `prefers-reduced-motion`.
- **Fontes, Materiais, Vetores & Áudio:** fontes locais/OFL, SVG fallback acessível sincronizado, materiais ouro/esmeralda/obsidiana/jade por CSS tokens e Web Audio API sintetizada opt-in (`AudioController`, sem autoplay).
- **Evidências (`FFmpeg` + `pixelmatch`):** captura via CDP Screencast 12 fps (`VP9 yuv420p`) + auditoria `ffprobe` + storyboards `4×2`.
