# Missão 01E — Auditoria de Segurança e Engenharia Reversa Estática

## 1. Auditoria de Segurança dos 3 Repositórios (Somente Leitura)

Nenhuma linha dos 3 repositórios foi instalada ou executada no ambiente principal. Achados verificados estaticamente:

| Critério | `gcodeer/PGSoft` | `roofzera22/Api-PGSOFT` | `ObataTechSolucoes/API-PgSoft` |
| --- | --- | --- | --- |
| Dependências & scripts | Sem `package.json` | `puppeteer@^22`, `request` (deprecado), `axios`, `mysql2`, `ioredis`, `bull` | NestJS 10, Prisma 5, `javascript-obfuscator@^4.1.0` |
| Código ofuscado / compilado | Apenas `.mp4` e `.html` | `dist/controllers/btrfly-blossom/` presente só compilado (sem `.ts` em `src/`) | Backend compilado sem `api/src/`, com `WebpackObfuscator` (`rotateStringArray: true`) em `api/webpack.config.js` |
| Chamadas externas | `raw.githubusercontent.com`, `t.me/welegame` | `m.pgsoft.com/?operator_token=Zm9saWFiZXQ=`, `public.pg-nmga.com`, `cdn.socket.io/4.3.1`, `callbackurl/gold_api/user_balance` | `cdn.socket.io/4.3.1`, `callbackurl` por agente |
| Segredos versionados | Nenhum | `.env` commitado com 10 chaves (`DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `API_SECRET`, etc. — valores omitidos) | Nenhum `.env` na árvore; credenciais default em `painel/sql/create_agent.sql` |
| Vulnerabilidades | Sem código server-side | `Math.random()` não-criptográfico em `src/functions/allfunctions.ts:59` | SQL Injection direta via interpolação `pg_query` em `painel/save-agents.php:30-35` com `display_errors=1` |

## 2. Rejeição Formal de Manipulação de Resultados

Foram identificados e **formalmente rejeitados** mecanismos incompatíveis com integridade e transparência:
1. **`gcodeer/PGSoft` (`README.md:4`):** anuncia ajuste livre de RTP online e *point-kill* (`RTP可在线自由调整并且支持点杀`).
2. **`roofzera22/Api-PGSOFT` (`src/functions/allfunctions.ts:58-127`):** `calcularganho()` e `determinarResultado()` alteram probabilidades por jogador via `user[0].isinfluencer === 1` (`probganhoinfluencer`/`probbonusinfluencer`), faixa de `rtp` (`0..30`), saldo (`>= 100`), aposta (`>= 2`) e injeção manual na tabela `calls` (`status = 'pending'`), escolhendo payloads pré-gravados (`linhaganho*`, `linhaperda*`, `linhabonus*`).
3. **`ObataTechSolucoes/API-PgSoft` (`api/prisma/schema.prisma:16-47`):** mantém exatamente as mesmas colunas de manipulação (`is_influencer`, `probganhoinfluencer`, `probbonusinfluencer`, `probganhosaldo`, `probganhoaposta`, `probganhortp`, `calls`, `limitadorchicky`).

> **Decisão:** Todo protótipo do Terminal 5 usa **cenas sintéticas determinísticas** com `EventBook V1` (`real_money_enabled: false`) e animações desacopladas de resultados probabilísticos.

## 3. Engenharia Reversa Estática e Instrumentação Autorizada

1. **Arquitetura cliente observada (Cocos Creator H5):**
   - `index.html` carrega viewport mobile portrait (`viewport-fit=cover`) e abre WebSocket `socket.io` com query `?t=<token>` e `gameId` extraído da URL.
   - Bundles dividem-se em `assets/main/index.<hash>.js` e `assets/resources/import/<prefix>/<uuid>.<hash>.json` (grafos de cena/nós por UUID).
   - **Texturas & partículas:** `.png`/`.jpg` acompanhados de `.plist` XML (emissores de partículas com `blendFuncSource=770`, `blendFuncDestination=1`). **Áudio:** `.mp3` por efeito/BGM.
   - **Máquina de estados de payload (`fortunetiger.ts:127-159`):** campos `st`/`nst` (estado atual/próximo), `irs` (is respin), `fws` (feature winning symbol), `orl`/`rl` (matriz de símbolos), `rwsp`/`lw` (pagamentos por linha) e `blb`/`blab` (saldo antes/depois).
2. **Protocolo de RE no T05 (sem contorno de DRM/auth):**
   - **Instrumentação autorizada:** CDP (`google-chrome` + WebSocket) e `Spector.js` / Playwright apenas em alvos próprios (`127.0.0.1:3505`) para auditar draw calls, `JSHeapUsedSize`, `Nodes`, `LayoutCount` e FPS (60 fps).
   - **REA (`rea-agents@7.0.0`) e `chrome-devtools-mcp`:** mantidos sob demanda no T05 sem mutar configurações globais dos Terminais 1–4.
