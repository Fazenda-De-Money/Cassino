# 01 — Relatório de Acesso, Ferramentas e Estados Observados

**Jogo alvo:** Fortune Tiger (`PG Soft`) · **URL alvo:** `https://slotcatalog.com/en/slots/Fortune-Tiger-PG-Soft`
**Escopo:** `MISSION_TYPE = FRONTEND_RESEARCH` · `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE`

## 1. Status de Acesso à Demonstração
- **`https://slotcatalog.com/en/slots/Fortune-Tiger-PG-Soft` -> `UNAVAILABLE`:** Bloqueio ativo anti-bot da Cloudflare (`HTTP/2 403`, header `cf-mitigated: challenge`, `https://challenges.cloudflare.com`, Ray IDs `a65feb8d0de1c75b` via `curl` e `a65feddc4cc013de` via Chrome isolado, título `"Um momento…"`). Em estrita conformidade com os limites éticos e de segurança, nenhum desafio foi contornado.
- **`https://www.pgsoft.com/en/games/{42,126,all}/` -> `UNAVAILABLE` (demo ao vivo) / `DOCUMENTED` (ficha oficial):** Retorna `HTTP 200` com shell institucional Nuxt em modo headless sem player interativo público acessível.
- **Materiais legítimos analisados nesta missão:**
  1. **3 capturas em alta resolução fornecidas diretamente pelo operador** (usadas exclusivamente em memória para medição quantitativa em `reference-measurements.json`; **não** incluídas no repo/bundle): `splash` (`832x1388`), `idle_main` (`1080x1920`), `result_win` (`599x1157`).
  2. **Captura ao vivo do CORE_ZERO** (`http://127.0.0.1:3304/mobile-shell-preview/portfolio/slots` -> `HTTP 200` `OBSERVED`) nos 5 viewports (`360x800`, `390x844`, `430x932`, `768x1024`, `1440x900`).

## 2. Matriz dos 12 Estados de Interesse (Seção 4)

| # | Estado | Classificação | Evidência disponível |
|---|---|---|---|
| 01 | Carregamento | `OBSERVED` (splash estático) / `NOT_OBSERVED` (barra/progresso ao vivo) | Captura `splash` (`832x1388`) + comportamento `3304` (`1146ms` a `913ms`) |
| 02 | Tela inicial | `OBSERVED` | Captura `splash` (templo, logotipo dourado 3D, mascote saltando, pétalas) |
| 03 | Mascote em repouso | `OBSERVED` (pose fixa) / `NOT_OBSERVED` (ciclo contínuo) | Captura `idle_main`: mascote acima da moldura com bilhete `?` |
| 04 | Interface disponível | `OBSERVED` | Captura `idle_main`: grade 3×3, 5 paylines, barra `Win up to 2500x!`, HUD inferior |
| 05 | Acionamento da demonstração | `DOCUMENTED` / `NOT_OBSERVED` (Fortune Tiger) · `OBSERVED` (CORE_ZERO) | Capturado no CORE_ZERO (`play` via CLI Playwright sem autoplay) |
| 06 | Movimento dos cilindros | `DOCUMENTED` / `NOT_OBSERVED` (Fortune Tiger) · `OBSERVED` (CORE_ZERO) | `keyframes/frame_02..05.png` e `recordings/corezero-slots-390x844.webm` |
| 07 | Desaceleração | `DOCUMENTED` / `NOT_OBSERVED` (Fortune Tiger) · `OBSERVED` (CORE_ZERO) | Cadência sequencial esq.->dir. medida no CORE_ZERO (`frame_06..07`) |
| 08 | Revelação dos símbolos | `OBSERVED` (estático) | Captura `result_win`: destaque dourado na linha diagonal + Wilds com brilho |
| 09 | Resultado | `OBSERVED` | Captura `result_win`: placa `24.00`, faixa verde `Win 48.00`, bilhete `x10` |
| 10 | Pop-up | `DOCUMENTED` (Big/Mega/Super Mega Win) / `NOT_OBSERVED` (animação ao vivo) | Documentação pública PG Soft (limiares `20x`, `35x`, `50x`) |
| 11 | Encerramento da apresentação | `DOCUMENTED` / `NOT_OBSERVED` (Fortune Tiger) · `OBSERVED` (CORE_ZERO) | Botão muda para `Jogar Novamente` no CORE_ZERO (`COMPLETED`) |
| 12 | Retorno ao estado inicial | `DOCUMENTED` / `NOT_OBSERVED` (Fortune Tiger) · `OBSERVED` (CORE_ZERO) | Ciclo reiniciado manualmente no CORE_ZERO; `440` draw calls encerrados em `0` ocioso |

## 3. Ferramentas Executadas vs Não Disponíveis (Seção 3)
- **Executadas localmente:** `Playwright` (`1.65.2`, `Apache-2.0`), `Chrome DevTools Protocol` (`BSD-3-Clause`), `FFmpeg` (`7.0.2-static`, local only), `PIL.ImageChops` (substituto equivalente para `mapbox/pixelmatch` `ISC`), hooks WebGL2/CDP (substituto para `BabylonJS/Spector.js` `MIT`), `PixiJS Skills` (`MIT`), `Emil Motion Skills` (`MIT`).
- **Auditadas e não instaladas (`UNAVAILABLE` no ambiente):** `chrome-devtools-mcp` (`Apache-2.0`), `playwright-mcp` (`Apache-2.0`), `morluto/rea` (`MIT` — não usado em binários de terceiros), `threejs-skills` (`MIT`, `THREE_JS_IMPLEMENTATION = FALSE`).
- **`LICENSE_BLOCKED`:** `EsotericSoftware/spine-runtimes` (exige licença paga do Spine Editor para distribuição comercial).
