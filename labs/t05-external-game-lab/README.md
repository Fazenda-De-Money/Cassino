# Terminal 05 — External Game Research & Integration Lab

Ambiente isolado em `127.0.0.1:3505` para pesquisa, avaliação de licenças, protótipos sintéticos (`FCRED`, `real_money_enabled: false`) e integração com `@core-zero/consumer-lab@0.2.0` e `event-book-v1`.

## Comandos locais

- Subir preview isolado: `node labs/t05-external-game-lab/server.mjs`
- Validar SHA-256, isolamento e rotas HTTP: `node labs/t05-external-game-lab/verify-lab.mjs`
- Conferir manifesto SHA-256: `(cd labs/t05-external-game-lab && sha256sum -c manifest.json.sha256)`
- Testar SDK 0.2.0 + EventBook V1: `node --test consumer-lab/tests/*.test.ts`

## Fronteiras de isolamento

- Worktree dedicado: `core-zero-t05-game-lab` (`feat/t05-001-game-lab-bootstrap`, sem tracking remoto).
- Bind estrito em `127.0.0.1:3505` (recusa outro host via `T05_HOST`).
- Sem publicação remota (`git push` / deploy desabilitados).
- Sem credenciais externas, sem acesso a CAIS, PostgreSQL (`5435`, `5438`, `5442`), Redis (`6389`) ou serviços administrativos.

## Auditoria inicial das 15 ferramentas/repositórios

| Repositório | Licença | Status no T05 | Observação |
| --- | --- | --- | --- |
| `pixijs/pixijs` | MIT | Disponível no repo | `v8.23.0` já instalada em `apps/player` |
| `microsoft/playwright` | Apache-2.0 | Disponível no repo | `v1.65.2` em `apps/player` + Chrome `158` |
| `FFmpeg/FFmpeg` | LGPL-2.1+ / GPL | Instalado no sistema | CLI `ffmpeg` e `ffprobe` em `~/.local/bin` |
| `morluto/rea` | MIT | Sob demanda (`rea-agents@7.0.0`) | Não instalado globalmente para evitar mutar configs |
| `morluto/awesome-reverse-engineering` | CC0-1.0 | Referência pública | Consulta via `gh`/Web sem instalação local |
| `EncidXVII/claude-reverse-engineering-skill` | Apache-2.0 | Sob demanda | Auditado sem duplicação em `~/.claude` |
| `BabylonJS/Spector.js` | MIT | Sob demanda | Injeção em página alvo apenas no T05 |
| `ChromeDevTools/chrome-devtools-mcp` | Apache-2.0 | Sob demanda (`v1.15.0`) | Evita duplicação global; uso pontual no T05 |
| `ChromeDevTools/devtools-protocol` | BSD-3-Clause | Nativo via Chrome/Playwright | CDP direto no Chrome `158` instalado |
| `cocos/cocos-engine` | MIT | Referência auditada | Não instalado (redundante com PixiJS v8) |
| `mrdoob/three.js` | MIT | Reserva futura 3D | Não instalado até missão exigir 3D |
| `EsotericSoftware/spine-runtimes` | Proprietária | `LICENSE_BLOCKED` | Exige licença comercial Spine Editor |
| `pbakaus/impeccable` | Apache-2.0 | Referência auditada | Skills equivalentes já ativas no PRUMO/DEV |
| `Leonxlnx/taste-skill` | MIT | Referência auditada | Skills UI equivalentes já ativas no PRUMO/DEV |
| `emilkowalski/skills` | MIT | Referência auditada | Skills motion equivalentes já ativas no PRUMO/DEV |
