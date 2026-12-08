# Comparativo de Referências Open Source (`01C` + 35 Repos `07C`)

> **Escopo e Postura Epistêmica:** Compara as `6` referências primárias da `Investigation 01C` (`open-rgs`, `nakama`, `boardgame.io`, `math-sdk`, `pixijs`, `phaser`) com os grupos mais relevantes dentre os `35` repositórios únicos analisados na Missão 07C (`inventory/repositories.md`), todos verificados em clones locais sob `/home/curto-circuito/Documentos/DEV/core-zero-research/upstream/`.

---

## 1. Matriz Comparativa das 6 Referências Primárias (`01C`)

| Projeto (`SHA`) | Licença | Papel Arquitetural | Stack / Runtime | Separação Math vs UI | Transporte & Estado | Fronteira Financeira / Wallet | Padrão Reutilizável no `CORE_ZERO` |
|---|---|---|---|---|---|---|---|
| **open-rgs** (`7e932ff`) | `MIT` | RGS completo (orquestrador + contratos + adaptadores) | TypeScript (`Bun`) + WASM (`Zig`/`Rust`) | Máxima (`Blind Math` + purity gate + `ops[]` declarativo) | Binary MessagePack WS (`$cid`/`$seq`) + REST; orquestrador stateless + resume via wallet | `PlatformAdapter` em minor units inteiras + `autocloseRequested` | Contrato `Simple`/`Complex`, `autocloseRequested`, sanitização de multiplicador, `openSession` resume |
| **math-sdk** (`141b4e8`) | `MIT` | Pipeline offline de matemática, simulação e otimização | Python `>=3.12` + Rust (otimizador) | Total: produz *event books* + *lookup tables* antes de ir para produção | Execução batch offline -> artefatos JSON/CSV estáticos | Nenhuma (matemática 100% isolada de dinheiro) | Schema de *event-book* (`reveal`, `win`, `fs_trigger`) para reproduzir animações no `PixiJS` T3 |
| **nakama** (`0425901`) | `Apache-2.0` | Servidor autoritativo real-time e presença | Go (`gorilla/websocket`, `protojson`, `zap`) | Média (lógica no `MatchHandler` em Go/Lua/TS) | WebSocket binário/JSON com `ping/pong` e `ErrSessionQueueFull` | Sistema virtual interno simples (não substitui ledger double-entry) | Gestão de `sessionWS` em Go com backpressure, keepalive e timeouts explícitos |
| **boardgame.io** (`47adef2`) | `MIT` | Engine de estado baseado em turnos/fases e sync | TypeScript (`Redux` reducer + RFC-6902) | Alta (`Master` filtra segredos via `filterMatchData` antes do client) | Socket / REST com JSON patches e storage plugável | Nenhuma nativa | Filtro declarativo de segredos por jogador e *action log* determinístico para replay educacional |
| **pixijs** (`5e6694b`) | `MIT` | Renderizador 2D WebGL / WebGPU ultra-leve | TypeScript (`Application`, `Assets`, `Sprite`) | Pura apresentação (sem rede ou lógica de jogo) | Local no browser (`<canvas>`) | Nenhuma | Já adotado no T3 (`pixi.js ^8.23.0`); ideal manter apenas acoplado a *event-books* |
| **phaser** (`4fe048f`) | `MIT` | Framework completo de jogos HTML5 2D | JavaScript / TypeScript (`Scenes`, física, áudio) | Média (frequentemente acopla lógica na Scene se não isolado) | Local no browser (`Canvas`/`WebGL`) | Nenhuma | Referência para gestão de cenas/áudio/tweens quando jogos exigirem física ou múltiplas telas |

---

## 2. Reutilização Complementar dos 35 Repositórios da Missão 07C

Nenhum dos `35` repositórios sozinho entrega todos os requisitos de um laboratório financeiro-educacional seguro. A combinação de lições por camada mostra onde cada família agrega valor real:

| Família (Missão 07C) | Repositórios-Chave (`SHA`) | O que Traz de Superior | Limitação / Por que Não Adotar Isolado |
|---|---|---|---|
| **Plataformas RGS / iGaming (Grupo A)** | `openora` (`0ee18f4`), `vfair-games` (`ccdb1b2`), `stake-dev-tool` (`3d2338a`), `virtual-casino-simulator` (`7c23377`) | Exemplos concretos de catálogos multi-jogo, lobbies React/Next, ferramentas provably-fair Rust/TS e simulação educacional | Contabilidade simplificada sem garantias formais ACID de dupla entrada ou *outbox* sob contenção alta |
| **Ledgers Financeiros (Grupo B)** | `tigerbeetle` (`b1d553d`), `blnk` (`daafac1`), `formancehq/ledger` (`913e7e8`) | Contabilidade imutável *double-entry*, *two-phase transfers* (pending -> post/void), alta vazão em lotes | Foco estritamente contábil; não modelam sessões RNG, RNG commit-reveal ou ciclo `open/step/close` |
| **Workflows Duráveis (Grupo C)** | `temporalio/sdk-go` (`0f88bdf`) | Sagas duráveis, retries com backoff e compensação determinística | Peso operacional elevado no caminho síncrono *hot lane* de baixa latência (`<10ms`) |
| **Webhooks & Auth (Grupos D/E)** | `svix/svix-webhooks` (`c64dd81`), `ory/kratos` (`b86338d`), `openfga` (`063496d`) | Assinatura Standard Webhooks HMAC, gestão moderna de identidade e autorização granular ReBAC | Exigem fronteira clara com o core financeiro (já resolvida por JWT + menor privilégio no `CORE_ZERO`) |
| **Chaos, Contrato & Segurança (Grupo F)** | `toxiproxy` (`49299d8`), `schemathesis` (`0df5720`), `k6` (`9ef3a72`), `semgrep` (`f769b01`) | Validação empírica de falhas de rede, fuzzing automático OpenAPI 3.1 e SAST no pipeline | Já integrados com sucesso no `CORE_ZERO` T1 NextGen (`1139/1139` Schemathesis, `toxiproxy`, `k6`, Semgrep) |

---

## 3. Síntese Arquitetural para Simulação Educacional e Transparência

1. **O núcleo contábil já supera referências iGaming simples:** combinar ledger ACID *double-entry* + *two-phase reservations* (inspiração `tigerbeetle` no `CORE_ZERO` T1) resolve o ponto mais fraco da maioria dos projetos open source de jogos (`stake-dev-tool`, `vfair-games`, `virtual-casino-simulator`).
2. **A camada RGS precisa de 3 pontes específicas:**
   - Contratos de sessão/rodada composta + *autoclose backstop* (`open-rgs`).
   - WebSocket com controle de fluxo/backpressure em Go (`nakama`).
   - Formato declarativo de *event-book* + revelação auditável de sementes (`math-sdk` + `boardgame.io` secret filtering) dirigindo o renderizador `PixiJS` do T3.
3. **Transparência acima de "caixa-preta":** enquanto provedores comerciais mantêm matemática e payloads atrás de NDAs e iframes opacos, um laboratório educacional deve expor pós-rodada o *spec digest*, `serverSeed` (após rotação/revelação), `clientSeed`, `nonce`, eventos visuais reproduzíveis e lançamentos de dupla entrada em `FCRED` fictícios.
