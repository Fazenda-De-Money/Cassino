# Matriz de Evidências Arquiteturais (`01C` -> `02A`)

> **Escopo:** Classifica todas as evidências coletadas nas Investigações `01C` e `02A` antes de congelar o contrato conceitual [game-catalog-v1.md](./contracts/game-catalog-v1.md). Nenhuma decisão normativa mistura fato verificado em código/rede com hipótese arquitetural.

---

## 1. Taxonomia Epistêmica Obrigatória

| Classe | Definição | Critério de Admissão | Poder Decisório na Especificação |
|---|---|---|---|
| `DIRECTLY_OBSERVED` | Fato medido ou lido diretamente em saída HTTP/DOM/Playwright ou no código-fonte vivo do `CORE_ZERO` nesta sessão | Payload, cabeçalho, contagem ou trecho de arquivo real verificado | **Autoritativo** para diagnosticar falhas, modelar dados existentes e travar invariantes |
| `PUBLICLY_DOCUMENTED` | Regra ou especificação disponível em documentação pública de provedores ou órgãos reguladores | Fonte pública verificável (LPT, GLI-19, docs abertas como `nolimit.js`) | **Restritivo** para requisitos regulatórios, transparência e fronteiras de demo |
| `OPEN_SOURCE_REFERENCE` | Padrão verificado em clone local de repositório open source (com SHA e licença) | Leitura direta dos arquivos no diretório `upstream/` | **Inspiracional / Comparativo** para contratos desacoplados e segurança |
| `TECHNICAL_HYPOTHESIS` | Inferência plausível sobre comportamento não visível publicamente ou design futuro ainda não construído | Justificada por evidência indireta, nunca declarada como fato observado | **Informativo apenas**; exige validação antes de virar código |

---

## 2. Matriz Consolidada de Evidências

| ID | Domínio | Evidência / Artefato Verificado | Fonte | Classe | Impacto em `game-catalog-v1` |
|---|---|---|---|---|---|
| `EV-01` | Catálogo `7bet.lt` | `/api/games/all` retorna `5.123` jogos, `32` IDs numéricos (`provider`), `757` registros com `supplier != provider` | Playwright/HTTP público (`7bet.lt`) | `DIRECTLY_OBSERVED` | Confirma separação entre identidade do modelo/estúdio e agregação, sem importar jogos comerciais |
| `EV-02` | Anomalia `rtp` `7bet.lt` | `4.929` preenchidos entre `0.6495` (`[0..1]`) e `99.67` (`[0..100]`), além de `194` registros `null` | `/api/games/all` | `DIRECTLY_OBSERVED` | Proíbe floats sem unidade no `CORE_ZERO`; impõe `*_rational` + `*_ppm` / `*_bps` / `*_e6` explícitos |
| `EV-03` | Demo & Gate `7bet.lt` | `hideDemoUrl: false` em `3.611` jogos e links `/demo` no slider, mas acesso anônimo a `/demo` retorna `canvases: 0` e corpo vazio | Playwright (`/demo` + `/api/config/settings`) | `DIRECTLY_OBSERVED` | Separa flags de disponibilidade (`availability`) de regras de elegibilidade/modo sandbox |
| `EV-04` | Lobby vs Client `7bet.lt` | Lobby usa React + Webpack (`canvases === 0`, `PIXI/Phaser === undefined`); cabeçalho `content-secure-policy` mal grafado | Playwright (`/en/casino`) | `DIRECTLY_OBSERVED` | Reforça que descoberta no catálogo não deve acoplar bundle de engine gráfica nem expor segredos |
| `EV-05` | Regulação & Mercado | LPT Lituânia (`21+`, verificação prévia), GLI-19 (RNG/regras/RTP claros), wrapper público `nolimit.js`, portais NDA B2B | Busca pública (`LPT`, `GLI`, fornecedores) | `PUBLICLY_DOCUMENTED` | Exige transparência de regras/RTP e explicitação de limitações no modo educacional |
| `EV-06` | Contratos `open-rgs` | Separação de `Blind Math`, `MathModule`, `PlatformAdapter` em *minor units* e *manifest* desacoplado (`7e932ffd35ec`, MIT) | `upstream/platforms/open-rgs` | `OPEN_SOURCE_REFERENCE` | Base da separação entre identidade matemática (`math_version` + `spec_digest`) e apresentação |
| `EV-07` | Event-Books `math-sdk` | Geração offline de *books* e *lookup tables* separados da apresentação (`141b4e89065a`, MIT) | `upstream/game-engine/math-sdk` | `OPEN_SOURCE_REFERENCE` | Sustenta declarar `documented_distributions` e preparar terreno para `game-event-book-v1` |
| `EV-08` | Renderers & Sync | `pixijs` (`5e6694b`, WebGL/WebGPU), `phaser` (`4fe048f`), `boardgame.io` (`47adef2`, `filterMatchData`), `nakama` (`0425901`), `tigerbeetle` (`b1d553d`) | `upstream/{frontend,game-engine,ledger}` | `OPEN_SOURCE_REFERENCE` | Orienta `graphics_metadata` (capabilities/fallback) e filtros de visão pública sem segredos |
| `EV-09` | Modelos Reais T2 | `dice`, `coinflip`, `roulette_eu`, `slots_3x1` em Go (`internal/model/*.go`) + `BuildModelSpec` (`internal/mathsdk/contract.go`) + `GetPinned` (`versioning.go`) | `core-zero-t02-game-engine` | `DIRECTLY_OBSERVED` | Define o conjunto fechado dos `4` modelos e expõe acoplamento atual de `RenderHints` e `float64` em `ModeMetrics` |
| `EV-10` | Player App T3 | `Next.js 16.2.9`, `PixiJS ^8.23.0` (`PixiSlotsCanvas`, `PixiRouletteCanvas`), SVG (`CoinFlipRenderer`, `DiceRenderer`), fallback `onFallbackToSvg`, `min-h-11` (`44px`) | `core-zero-t03-backoffice/apps/player` | `DIRECTLY_OBSERVED` | Fundamenta campos reais de `graphics_metadata` e `accessibility` no catálogo v1 |
| `EV-11` | Financial Core T1 | Ledger dupla entrada PG17, `FCRED` em `int64`, zero ponto flutuante monetário, Outbox 3 etapas | `core-zero-t01-nextgen` | `DIRECTLY_OBSERVED` | Mantém `stake_limits` em `minor_units` inteiras (`currency: "FCRED"`, `currency_decimals: 2`) |
| `EV-12` | Backend Privado `7bet` | `7bet.lt` provavelmente integra hubs via *Seamless Wallet* server-to-server e lança client em `<iframe>` pós-KYC | Inferência sobre `EV-01..EV-05` | `TECHNICAL_HYPOTHESIS` | **Não** vira dependência nem premissa de gateway real no `CORE_ZERO` |
| `EV-13` | Evolução T2/T3 | Versionar `presentation_version` separado de `math_version` evita invalidar `spec_digest` em melhorias visuais/a11y | Síntese arquitetural | `TECHNICAL_HYPOTHESIS` | Proposta central estruturada no `game-catalog-v1.md` para validação futura |

---

## 3. Fronteira de Uso por Classe

- **Decisões duras de esquema (obrigatórias):** apoiadas apenas em `DIRECTLY_OBSERVED`, `PUBLICLY_DOCUMENTED` e `OPEN_SOURCE_REFERENCE`.
- **Proibição de projeção indevida:** itens `TECHNICAL_HYPOTHESIS` (como o funcionamento interno do RGS da 7bet) nunca justificam integrações externas ou dependências de provedores reais.
