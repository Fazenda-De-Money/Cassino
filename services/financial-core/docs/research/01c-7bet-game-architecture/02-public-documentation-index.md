# Índice de Documentação Pública e Referências Open Source

> **Escopo e Postura Epistêmica:** Mapeia a documentação técnica e regulatória publicamente acessível dos provedores identificados na 7bet, contrastando-a com os portais restritos por NDA/KYB e indexando os repositórios open source inspecionados localmente (`open-rgs`, `nakama`, `boardgame.io`, `math-sdk`, `pixijs`, `phaser` e os `35` repositórios únicos da Missão 07C).

---

## 1. Matriz de Documentação Oficial dos Provedores Observados

**Fato observado em busca pública:** os grandes fornecedores B2B de iGaming adotam modelo fechado para especificações de integração (Seamless Wallet API, URLs de launch, validação HMAC/mTLS e payloads de estado). O acesso público restringe-se a fichas de jogos, declarações de conformidade/certificação e raros wrappers de frontend.

| Provedor / Grupo | Documentação Pública Disponível | Documentação Restrita (NDA / KYB / Licença B2B) | Tecnologias Publicamente Documentadas |
|---|---|---|---|
| **Pragmatic Play / Live** (`116`) | Catálogo de jogos, certificação (MGA/UKGC/GLI/BMM), hub institucional de cliente | Hub B2B restrito (`Client Hub`), Seamless Wallet API, *Promo/FreeRounds API*, *Native Live* specs (`pragmaticNativeLiveUri`) | HTML5 (JS/WebGL/Canvas), vídeo baixa latência para Live Casino, feed JSON/WS de eventos |
| **Evolution / NetEnt / Red Tiger** (`23`) | Portais institucionais, especificações de jogos e regras públicas de mesa/game shows | `One-Stop-Shop` / Developer Portal B2B com wallet callbacks, Game Launch & Session APIs | Live streaming adaptativo + WebSocket overlay (Evolution); HTML5/WebGL RNG (NetEnt, Red Tiger) |
| **Play'n GO** (`3`) | Catálogo oficial de jogos e declarações de certificação laboratorial | *Client Area* privado para RGS launch, carteira contínua e backoffice | HTML5 / WebGL2 proprietário com engines móveis unificados |
| **Wazdan** (`121`) | Vitrine pública de mecânicas (*Hold the Jackpot*, *Volatility Levels*), certificados ISO/GLI | Portal de parceiros para API RGS, promoções e integração de carteira | HTML5 leve cross-device (`mobile/desktop`) |
| **Nolimit City** (`83`) | Pacotes públicos de integração frontend (`nolimit.js` loader wrapper) e fichas de variantes de RTP (`*Low`) | Especificação server-side do RGS, webhooks financeiros e ambiente sandbox autenticado | HTML5/Canvas + loader JS para `iframe` / *postMessage* de eventos de cliente |
| **Amusnet / EGT** (`95`) | Catálogo comercial, certificados laboratoriais | API B2B sob contrato de operador/agregador | HTML5 e stream de mesas EGT Live |
| **Ezugi** (`4`) & **BetGames** (`74`) | Fichas de produto e guias operacionais de alto nível | APIs de Seamless Wallet, backoffice e streams em parceiros licenciados | Live video + UI overlay WebSocket |
| **iSoftBet / IGT** (`47`), **Yggdrasil** (`9`), **Hacksaw** (`-5`), **Quickspin** (`89`), **Greentube** (`7`) | Fichas técnicas públicas (RTP nominal, linhas/ways, certificação) e portais corporativos | *GAP* (iSoftBet Aggregation), *YG Masters*, *Spinoro*, portais de integração sob NDA | Agregação REST/JSON server-to-server + cliente HTML5 isolado em domínio do provedor |

---

## 2. Padrões Regulatórios e Técnicos Públicos Relacionados

- **LPT (Lošimų priežiūros tarnyba — Lituânia):** impõe idade mínima de `21+` para jogos remotos (visível no banner superior da `7bet.lt`), verificação prévia de identidade (ex.: Smart-ID / assinatura móvel / documento) e limites obrigatórios de jogo responsável (`singleSessionLimitEffectiveHours`, `requireLimitBeforeDeposit`, `rgMinDepositAmount*` observados em `/api/config/settings`).
- **GLI-19 (*Interactive Gaming Systems*):** referência técnica pública da Gaming Laboratories International para RNG criptográfico, separação de camadas, auditoria imutável de rodadas, tratamento de interrupção/reconexão e exibição de regras/RTP ao jogador.
- **W3C / MDN Web Standards relevantes observados ou aplicáveis:** WebGL / WebGPU, HTML5 `<canvas>`, `<iframe>` *sandboxing*, WebSockets (`RFC 6455`), `Content-Security-Policy` (observada com erro de grafia `content-secure-policy` nos headers da `7bet.lt`).

---

## 3. Referências Open Source Primárias Inspecionadas (Investigation 01C)

Todas clonadas localmente em `/home/curto-circuito/Documentos/DEV/core-zero-research/upstream/` com árvore limpa e SHA verificado:

| Repositório | Caminho Local / URL | SHA Curto | Licença | Arquivos-Chave Inspecionados | Papel na Investigação |
|---|---|---:|---|---|---|
| **open-rgs/open-rgs** | `upstream/platforms/open-rgs` (`github.com/open-rgs/open-rgs`) | `7e932ffd35ec` | `MIT` | `README.md`, `specs/00-guarantees.md`, `specs/02-orchestrator.md`, `specs/04-wire-protocol.md`, `specs/05-platform-protocol.md` | Referência canônica de RGS: `7` garantias, `4` contratos, FSM simples/composta, `$cid`/`$seq`, `autocloseRequested` |
| **heroiclabs/nakama** | `upstream/game-engine/nakama` (`github.com/heroiclabs/nakama`) | `0425901138d6` | `Apache-2.0` | `server/session_ws.go`, `server/match_handler.go` | Sessão WebSocket em Go, fila limitada (`ErrSessionQueueFull`), ping/pong, loop autoritativo de partida |
| **boardgameio/boardgame.io** | `upstream/game-engine/boardgame.io` (`github.com/boardgameio/boardgame.io`) | `47adef2b46e3` | `MIT` | `README.md`, `src/master/master.ts` | Redutor puro de turnos/fases, `filterMatchData` / `stripCredentialsFromAction`, sync RFC-6902 |
| **engineio/math-sdk** | `upstream/game-engine/math-sdk` (`github.com/engineio/math-sdk`) | `141b4e89065a` | `MIT` | `README.md`, `src/state/state.py`, `src/events/events.py` | Pipeline offline Python+Rust que gera *event books* e *lookup tables* separados da apresentação |
| **pixijs/pixijs** | `upstream/frontend/pixijs` (`github.com/pixijs/pixijs`) | `5e6694b9b23b` | `MIT` | `README.md` | Renderizador 2D WebGL + WebGPU de alta performance usado no `CORE_ZERO` T3 (`^8.23.0`) |
| **phaserjs/phaser** | `upstream/frontend/phaser` (`github.com/phaserjs/phaser`) | `4fe048f027f7` | `MIT` | `README.md` | Framework completo HTML5 (cenas, áudio, tweens, Canvas/WebGL) comparável ao uso em estúdios |

---

## 4. Mapa de Reuso dos 35 Repositórios da Missão 07C

Catalogados em [repositories.md](file:///home/curto-circuito/Documentos/DEV/core-zero-research/inventory/repositories.md), os `35` repositórios únicos agrupam-se em `6` famílias arquiteturais diretamente reutilizáveis na análise da `Investigation 01C`:

1. **Grupo A — Plataformas de Jogos & RGS (`10` repos):** `open-rgs` (`7e932ff`), `openora` (`0ee18f4`, TS/SQL monorepo de plataforma), `vfair-games` (`ccdb1b2`, UI/fluxos de jogos), `stake-dev-tool` (`3d2338a`, Rust/TS), `virtual-casino-simulator` (`7c23377`, Python/JS), além de `steak`, `The_Eye_in_the_Sky`, `casino`, `casino-project` e `awesome-igaming`.
2. **Grupo B — Ledgers Financeiros (`5` repos):** `tigerbeetle` (`b1d553d`), `blnk` (`daafac1`), `formancehq/ledger` (`913e7e8`), `mkmbhs/ledger` (`b9309ce`), `ledger-service` (`be60fc5`) — base do modelo de dupla entrada e reservas do T1.
3. **Grupo C — Engines de Estado & Workflows (`4` + `open-rgs`):** `nakama` (`0425901`), `boardgame.io` (`47adef2`), `math-sdk` (`141b4e8`) e `temporalio/sdk-go` (`0f88bdf`, workflows duráveis/sagas).
4. **Grupo D — Frontend, Renderização & IAM (`6` repos):** `pixijs` (`5e6694b`), `phaser` (`4fe048f`), `refinedev/refine` (`2352eb5`), `next-shadcn-dashboard-starter` (`19e3db0`), `ory/kratos` (`b86338d`, identidade/sessão), `openfga` (`063496d`, autorização).
5. **Grupo E — Pagamentos & Webhooks (`5` repos):** `juspay/hyperswitch` (`3b701e0`), `svix/svix-webhooks` (`c64dd81`, Standard Webhooks), `openpay-platform` (`45beeb5`), `Payflow` (`0fada44`), `async-payment-processor` (`f21cd0a`).
6. **Grupo F — Chaos, Fuzzing & SAST (`6` repos):** `toxiproxy` (`49299d8`), `schemathesis` (`0df5720`), `k6` (`9ef3a72`), `restler-fuzzer` (`6d984de`), `semgrep` (`f769b01`), `codeql` (`da92276`).
