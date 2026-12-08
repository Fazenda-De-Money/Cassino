# Missão 01E — Inventário Técnico Completo (3 Repositórios e 58 Títulos)

- **Escopo:** Auditoria estática somente-leitura via `gh api` (sem clonar ou executar código externo).
- **Total inventariado:** **58 títulos únicos** (`10` prioritários + `48` extras efetivamente identificados).

## 1. Anatomia dos 3 Repositórios Analisados

| Repositório | Arquivos | Licença declarada | Stack real | Achados técnicos |
| --- | ---: | --- | --- | --- |
| `gcodeer/PGSoft` | 36 | `NONE` | HTML estático + `.mp4` + `.png` (`README` cita Vue 3 / FastAPI / MySQL / Redis) | Sem código-fonte; 10 páginas HTML + 10 vídeos `.mp4` de demonstração + banner de manipulação (`点杀`). |
| `roofzera22/Api-PGSOFT` | 7.730 | `"MIT"` no `package.json` | Node.js / Express / TypeScript (`src/`) + MySQL (`apidb.sql`) + Socket.IO + bundles Cocos H5 em `dist/public/<id>/` | 11 pastas H5 + 12 controladores (`btrfly-blossom` só em `dist/`); `.env` versionado; payloads `linhaganho/linhaperda/linhabonus`; fallback proxy `m.pgsoft.com`. |
| `ObataTechSolucoes/API-PgSoft` | 21.801 | `"UNLICENSED"` (`api/package.json`) | NestJS 10 + Prisma + PostgreSQL (`api/`) + `WebpackObfuscator` (sem `api/src/`) + painel PHP (`painel/`) + 55 pastas `api/public/<id>/` | Bundles Cocos Creator compilados em 55 IDs + `api/public/game-api/{cash-mania,chicky-run}`; backend ofuscado sem fonte; painel PHP com SQLi em `save-agents.php`. |

## 2. Os 10 Títulos Prioritários (10 Atributos da §3)

| # | ID | Título | Documentação disponível | Código-fonte disponível | Engine | Estrutura visual | Texturas / Animação / Áudio | Dependências | Proveniência & Licença |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | `126` | Fortune Tiger | PDF oficial `9p` (`1.0 r5`) + `gcodeer` MP4 + `roofzera22`/`ObataTech` | Apenas API/JSONs TS em `roofzera22` + bundle compilado `204–221` arq. | Cocos Creator H5 → Clean-room Canvas 2D | `3×3` (`5` linhas), tigre no topo do telhado | `.png`/`.jpg` + `.json`/`.plist` + `.mp3` (terceiros) → Canvas/SVG/WAAPI autoral | `socket.io-client` no H5 original; zero deps no clean-room | PG Soft `© All Rights Reserved` → **Clean-room autorizado** |
| 02 | `98` | Fortune Ox | PDF oficial `9p` (`1.0 r923`) + `gcodeer` MP4 | API/JSONs TS em `roofzera22` + bundle compilado | Cocos Creator H5 (terceiros) | `3-4-3` (`10` linhas), touro na base | `.png`/`.jpg` + `.json` Cocos + `.mp3` | `socket.io`, bundles Cocos | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 03 | `1543462` | Fortune Rabbit | PDF oficial `10p` (`1.0`) + `gcodeer` MP4 | API/JSONs TS em `roofzera22` + bundle compilado | Cocos Creator H5 (terceiros) | `3-4-3` (`10` linhas), coelho no pagode superior | `.png`/`.jpg` + `.json` Cocos + `.mp3` | `socket.io`, bundles Cocos | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 04 | `68` | Fortune Mouse | PDF oficial `9p` (`1.0r749`) + `gcodeer` MP4 | API/JSONs TS em `roofzera22` + bundle compilado | Cocos Creator H5 (terceiros) | `3×3` (`5` linhas), rato base→topo na Feature | `.png`/`.jpg` + `.json` Cocos + `.mp3` | `socket.io`, bundles Cocos | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 05 | `1695365` | Fortune Dragon | PDF oficial `11p` (`1.0`) + `gcodeer` MP4 | API/JSONs TS em `roofzera22` + bundle compilado | Cocos Creator H5 (terceiros) | `3×3` + Multiplier Reel inferior (`5` linhas) | `.png`/`.jpg` + `.json` Cocos + `.mp3` | `socket.io`, bundles Cocos | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 06 | `65` | Mahjong Ways | PDF oficial `10p` (`1.0`) + `gcodeer` MP4 | Sem código nos 3 repos (apenas vídeo `gcodeer`) | Cocos Creator H5 (terceiros) | `5×4` cascata (`1.024 ways`), barra `x1–x5` | Sem bundle nos repos; PDF oficial | Nenhuma local | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 07 | `74` | Mahjong Ways 2 | PDF oficial `10p` (`1.0r792`) + `gcodeer` MP4 | Sem código nos 3 repos (apenas vídeo `gcodeer`) | Cocos Creator H5 (terceiros) | `4-5-5-5-4` cascata (`2.000 ways`), R3 dourado FS | Sem bundle nos repos; PDF oficial | Nenhuma local | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 08 | `48` | Double Fortune | PDF oficial (`pgsoft.com`) + `gcodeer` MP4 | API/JSONs TS em `roofzera22` + bundle `226` arq. (`ObataTech`) | Cocos Creator H5 (terceiros) | `5×3` (`30` linhas), dupla grade no bônus | `.png`/`.jpg` + `.json`/`.plist` + `.mp3` | `socket.io`, bundles Cocos | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 09 | `79` | Dreams of Macau | PDF oficial (`pgsoft.com`) + `gcodeer` MP4 | Sem código nos 3 repos (apenas vídeo `gcodeer`) | Cocos Creator H5 (terceiros) | `6×5` + rolo topo `4×1` (`32.400 ways`) | Sem bundle nos repos; PDF oficial | Nenhuma local | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |
| 10 | `1338274` | Totem Wonders | PDF oficial (`pgsoft.com`) + `gcodeer` MP4 | Bundle compilado `210` arq. em `ObataTechSolucoes` | Cocos Creator H5 (terceiros) | `3-4-3` + 2 rolos multiplicadores laterais | `.png`/`.jpg` + `.json` Cocos + `.mp3` | `socket.io`, bundles Cocos | PG Soft `© All Rights Reserved` → `CLEAN_ROOM_REQUIRED` |

## 3. Outros 48 Títulos Efetivamente Identificados (`roofzera22` e `ObataTechSolucoes`)

Todos identificados por inspeção direta de `dist/public/<id>/index.html` (`roofzera22`) e `api/public/<id>/index.html` (`ObataTechSolucoes`), todos com bundles compilados Cocos Creator (`.png`/`.jpg`, `.json` UUID, `.mp3`) de propriedade de terceiros (`PROPRIETARY_THIRD_PARTY` / `CLEAN_ROOM_REQUIRED`):

| ID | Título | Repositórios | ID | Título | Repositórios |
| ---: | --- | --- | ---: | --- | --- |
| `2` | Gem Saviour | `ObataTechSolucoes` | `1340277` | Asgardian Rising | `ObataTechSolucoes` |
| `3` | Fortune Gods | `ObataTechSolucoes` | `1368367` | Alchemy Gold | `ObataTechSolucoes` |
| `6` | Medusa 2 | `ObataTechSolucoes` | `1372643` | Diner Delights | `ObataTechSolucoes` |
| `7` | Medusa | `ObataTechSolucoes` | `1381200` | Hawaiian Tiki | `ObataTechSolucoes` |
| `18` | Hood VS Wolf | `ObataTechSolucoes` | `1397455` | Fruity Candy | `ObataTechSolucoes` |
| `20` | Reel Love | `ObataTechSolucoes` | `1402846` | Midas Fortune | `ObataTechSolucoes` |
| `24` | Win Win Won | `ObataTechSolucoes` | `1418544` | Bakery Bonanza | `ObataTechSolucoes` |
| `25` | Plushie Frenzy | `ObataTechSolucoes` | `1420892` | Rave Party Fever | `ObataTechSolucoes` |
| `26` | Tree of Fortune | `ObataTechSolucoes` | `1432733` | Mystical Spirits | `ObataTechSolucoes` |
| `28` | Hotpot | `ObataTechSolucoes` | `1448762` | Songkran Splash | `ObataTechSolucoes` |
| `29` | Dragon Legend | `ObataTechSolucoes` | `1473388` | Cruise Royale | `ObataTechSolucoes` |
| `31` | Baccarat Deluxe | `ObataTechSolucoes` | `1489936` | Ultimate Striker | `ObataTechSolucoes` |
| `33` | Hip Hop Panda | `ObataTechSolucoes` | `1513328` | Super Golf Drive | `ObataTechSolucoes` |
| `34` | Legend of Hou Yi | `ObataTechSolucoes` | `1529867` | Ninja Raccoon Frenzy | `ObataTechSolucoes` |
| `35` | Mr. Hallow-Win! | `ObataTechSolucoes` | `1568554` | Wild Heist Cashout | `ObataTechSolucoes` |
| `36` | Prosperity Lion | `ObataTechSolucoes` | `1572362` | GladiatorsGlory | `ObataTechSolucoes` |
| `37` | Santa's Gift Rush | `ObataTechSolucoes` | `1580541` | Mafia Mayhem | `ObataTechSolucoes` |
| `38` | Gem Saviour Sword | `ObataTechSolucoes` | `1594259` | Safari Wilds | `ObataTechSolucoes` |
| `39` | Piggy Gold | `ObataTechSolucoes` | `1601012` | Lucky Clover Lady | `ObataTechSolucoes` |
| `40` | Jungle Delight | `roofzera22`, `ObataTechSolucoes` | `1615454` | WerewolfsHunt | `ObataTechSolucoes` |
| `42` | Ganesha Gold | `roofzera22`, `ObataTechSolucoes` | `1655268` | Tsar Treasures | `ObataTechSolucoes` |
| `63` | Dragon Tiger Luck | `roofzera22`, `ObataTechSolucoes` | `1682240` | Cash Mania | `ObataTechSolucoes` |
| `69` | Bikini Paradise | `roofzera22`, `ObataTechSolucoes` | `1738001` | Chicky Run | `ObataTechSolucoes` |
| `125` | Butterfly Blossom | `roofzera22`, `ObataTechSolucoes` | `1312883` | Prosperity Fortune Tree | `ObataTechSolucoes` |

> Nota: `roofzera22/Api-PGSOFT` também expõe `dist/controllers/btrfly-blossom` apenas compilado (sem correspondente em `src/controllers/`), mapeado para o ID `125` (`Butterfly Blossom`).
