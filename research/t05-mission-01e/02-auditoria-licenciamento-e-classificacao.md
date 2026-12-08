# Missão 01E — Auditoria de Licenciamento e Classificação de Componentes

## 1. Regra Fundamental de Proveniência

- A declaração `"license": "MIT"` em `roofzera22/Api-PGSOFT/package.json` **não autoriza** os bundles front-end Cocos Creator, imagens (`.png`/`.jpg`), áudios (`.mp3`), partículas (`.plist`), PDFs oficiais (`© PG SOFT™. All Rights Reserved`) nem logos redistribuídos dentro de `dist/public/*` ou referenciados em `public.pg-nmga.com` / `m.pgsoft.com`.
- `gcodeer/PGSoft` não possui arquivo `LICENSE` (`NONE`) e distribui apenas vídeos/prints de produto proprietário.
- `ObataTechSolucoes/API-PgSoft` declara `"license": "UNLICENSED"` em `api/package.json` e não possui arquivo `LICENSE`.

## 2. Classificação Canônica dos Componentes

| Origem / Componente | Evidência verificada | Classificação | Decisão T05 |
| --- | --- | --- | --- |
| `@core-zero/consumer-lab@0.2.0` e `event-book-v1.schema.json` | Contratos internos congelados (`26/26` testes OK) | `AUTHORIZED_REUSE` | Reutilizar diretamente sem mutação |
| Engine HTML5/Canvas 2D / PixiJS v8 (`MIT`) + Web Audio API nativa | `apps/player/package.json` (`pixi.js@^8.23.0`) + stdlib browser | `AUTHORIZED_REUSE` | Usar para implementação autoral |
| Vídeos `.mp4` e HTMLs de `gcodeer/PGSoft` | `docs/game_*.html`, `video/game_*.mp4` (`LICENSE=NONE`) | `REFERENCE_ONLY` | Apenas estudo visual comparativo |
| PDFs oficiais `pgsoft.com/download/` | `© PG SOFT™. All Rights Reserved.` | `REFERENCE_ONLY` | Manter somente em path gitignored; proibido empacotar |
| Bundles H5 Cocos (`dist/public/*` e `api/public/*`: `.png`, `.jpg`, `.mp3`, `.plist`, `.json`) | Assets proprietários PG Soft sem cessão escrita | `LICENSE_BLOCKED` | Proibido copiar/servir; exigir clean-room autoral |
| Spritesheets, áudios, modelos e logos PG Soft em `roofzera22` / `ObataTech` | Sem licença open source válida para terceiros | `CLEAN_ROOM_REQUIRED` | Produzir 100% de assets originais no T05 |
| `roofzera22/Api-PGSOFT` (`src/functions/allfunctions.ts`, `.env`, `apicontroller.ts`) | `.env` versionado, `Math.random()`, `isinfluencer`, proxy `m.pgsoft.com` | `SECURITY_BLOCKED` | Bloqueado para execução e reuso |
| `ObataTechSolucoes/API-PgSoft` (`api/webpack.config.js`, `painel/save-agents.php`) | Backend ofuscado sem fonte + SQL Injection PHP | `SECURITY_BLOCKED` | Bloqueado para execução e reuso |

## 3. Política de Clean-Room Aplicada ao Terminal 5

1. Nenhum ativo gráfico, áudio, shader, JSON de cena ou fonte dos 3 repositórios entra em `labs/t05-external-game-lab/`.
2. Cada jogo implementado recebe arquitetura própria (geometria, estados, sprites/atlas Canvas/SVG e Web Audio próprios) derivada apenas de especificações documentadas e model sheets autorais.
3. Efeitos visuais e animações operam exclusivamente sobre cenas sintéticas predefinidas em `FCRED` (`real_money_enabled: false`).
