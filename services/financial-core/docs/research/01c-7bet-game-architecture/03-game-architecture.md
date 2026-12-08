# Arquitetura de Sistemas de Jogos e Provedores

> **Escopo e Postura Epistêmica:** Separa rigorosamente (a) o que foi observado na navegação pública da `7bet.lt` (camada cliente/edge/API pública do operador) e (b) o modelo arquitetural de Remote Game Server (RGS) documentado em literatura pública e nos repositórios open source (`open-rgs`, `math-sdk`, `nakama`, `boardgame.io`). A inspeção no navegador **não** expõe o backend privado da operadora nem os servidores internos dos provedores.

---

## 1. Visão Macro da Arquitetura (Referência Pública + Open Source)

```mermaid
flowchart LR
    U["Navegador / Player Client<br/>(Lobby SPA + Game Canvas/Video)"] -->|HTTPS REST Catalog/Auth| OP["Operador / PAM & CMS"]
    OP -->|Launch Token + Session| AGG["Agregador Multi-Estúdio<br/>(ex.: iSoftBet / Evolution / Spinoro)"]
    AGG -->|RGS Launch + Seamless Wallet| RGS["Remote Game Server (RGS)<br/>(Orchestrator Stateless + Sessão)"]
    U <-->|WebSocket / REST In-Game| RGS
    RGS -->|Seed + Input Matemático Puro| MATH["Math Engine / Sandbox<br/>(TS/WASM ou Lookup Books)"]
    RGS <-->|Debit / Credit / Rollback<br/>Idempotente| WAL["Financial Core / Wallet<br/>(Double-Entry Ledger)"]
    WAL -->|Transactional Outbox| EVT["Event Bus / Auditoria / OTel"]
```

---

## 2. Fatos Observados na Fronteira Pública da `7bet.lt`

Durante navegação normal anônima em `https://7bet.lt/en/casino` e `/en/games/play-n-go-book-of-dead/demo`, foram observados:

1. **Borda CDN/WAF e Cabeçalhos HTTP:**
   - Resposta via `server: cloudflare`, `cf-cache-status: DYNAMIC`, `strict-transport-security: max-age=63072000; includeSubDomains`, `cache-control: no-store, no-cache, must-revalidate, proxy-revalidate`.
   - Cabeçalho proprietário de tenant/site: `x_billfold_web_site_id: 115`.
   - Cabeçalho `x-frame-options: ALLOWALL` combinado com erro de grafia `content-secure-policy: default-src 'none'; script-src 'self'; img-src *; style-src 'self';` — por estar grafado incorretamente, navegadores ignoram essa política CSP.
2. **Arquitetura Desacoplada SPA + CMS + APIs REST:**
   - O frontend público é uma SPA React (`reactRoot: true`, `data-react-helmet="true"`, chunks `webpackChunk_perlas_7bet`).
   - Fragmentos editoriais/SEO vêm de `/cms/content/...` (`provider-links.html`, `live-games.html`, `casino-slider.html`).
   - Configurações e catálogo vêm de `/api/config/settings` (expõe chaves públicas incluindo `pragmaticNativeLiveUri`, `singleSessionLimitEffectiveHours`, `verificationProcess`, `rgMinDepositAmount*`, `requireLimitBeforeDeposit`), `/api/config/country`, `/api/config/protected`, `/api/menu` e `/api/games/all`.
3. **Evidência Pública de Agregação Multi-Provedor:**
   - Em `/api/games/all`, `757` dos `5.123` jogos apresentam `supplier != provider`, além de IDs únicos agrupando múltiplas marcas (`23` com `EV_`/`EVR_`/`EVN_`; `47` com `ISB_BF_`/`ISB_S_`; `-5` com `SPO_HS_`; `31` com `SuL_All_`).
4. **Widgets e Serviços Terceiros Desacoplados:**
   - **Sportsbook embutido:** Altenar WSDK (`sb2widgetsstatic-altenar2.biahosted.com/altenarWSDK.js`, `sb2wsdk-cdn-altenar2.biahosted.net`).
   - **Personalização:** Frosmo (`d2wzl9lnvjz3bh.cloudfront.net/frosmo.easy.js`, APIs `inpref.com/recoApi/v2` e `messageApi`).
   - **Suporte, Auth Social e Telemetria:** Zendesk/Zopim (único WebSocket ativo em navegação anônima: `wss://widget-mediator.zopim.com/...`), Sentry (`__SENTRY__`), Cookiebot, GTM + *server-side tagging* (`sst.7bet.lt`), Google GSI e Apple Sign-In.
5. **Ausência de Comunicação Direta com RGS Sem Autenticação:**
   - Nenhuma conexão WebSocket de jogo e nenhum `<iframe>` de estúdio foram abertos em navegação anônima, mesmo na URL `/demo`.

---

## 3. Anatomia de RGS e Separação Matemática vs Apresentação (Open Source)

As implementações open source inspecionadas revelam os padrões adotados para escalar sistemas de jogos com segurança contábil:

### 3.1 Modelo `open-rgs` (`7e932ffd35ec`): 4 Contratos e 7 Garantias
Em `specs/00-guarantees.md`, `02-orchestrator.md`, `04-wire-protocol.md` e `05-platform-protocol.md`, a responsabilidade é particionada em quatro interfaces substituíveis:
- **`Transport`:** termina HTTP REST ou WebSocket binário (`[type_byte: u8][msgpack]`), mantendo correlação `$cid` e guarda de sequência `$seq` por conexão.
- **`Orchestrator`:** máquina de estados *stateless* sem persistência própria; media todas as chamadas entre matemática e carteira.
- **`MathModule`:** módulo puro (*TypeScript purity-gated* ou *WASM sandboxed* em Zig/Rust) que recebe apenas `host.rng_next()` + contexto da rodada; nunca acessa saldo, histórico do jogador, relógio ou rede (**Garantia 3 — Blind Math**).
- **`PlatformAdapter`:** única interface que conversa com a carteira do operador, operando em unidades inteiras mínimas (`currencyDecimals`).

> **Garantia 1 (`No Money, No Honey`) & Garantia 4 (`The House Computes`):** o multiplicador devolvido pela matemática é sanitizado/limitado (*fail-closed* para `NaN`/`Infinity` e *cap* em `maxWinMultiplier`) no orquestrador, que calcula `win = multiplier * bet` e só persiste estado cruzado (`carry`) junto com a liquidação financeira.

### 3.2 Separação Matemática vs Apresentação: Live Engine vs Offline Event-Book
Há dois padrões complementares na literatura open source:

1. **Avaliação Online Sandboxed (`open-rgs`):** cada jogada invoca o kernel matemático em tempo real com RNG hospedeiro (`SimpleMath` para spin atômico ou `ComplexMath` `open`/`step`/`close`), emitindo um array declarativo `ops` consumido apenas para animação no cliente.
2. **Geração Offline de Books + Lookup Tables (`engineio/math-sdk`, `141b4e89065a`):** em `src/state/state.py` e `src/events/events.py`, toda a lógica de simulação e otimização (Python + Rust) roda offline para produzir (a) *lookup tables* de pesos/multiplicadores e (b) arquivos *library books* contendo a sequência exata de eventos visuais (`reveal`, `win`, `fs_trigger`, etc.). Em produção, o RGS apenas sorteia um índice ponderado da *lookup table* e entrega o *book* correspondente ao cliente para reprodução.

### 3.3 Comunicação HTTP APIs, WebSockets e Event-Driven Architecture
- **HTTP/REST síncrono:** descoberta de catálogo (`/api/games/all`), emissão de *launch URL*/sessão e callbacks financeiros *Seamless Wallet* (`authenticate`, `balance`, `debit`, `credit`, `rollback`) com chave de idempotência obrigatória.
- **WebSockets em tempo real:** usados por RGS modernos (`open-rgs` binary-msgpack) e servidores de estado/multiplayer (`heroiclabs/nakama`, `sessionWS` com `outgoingCh` limitado e `ErrSessionQueueFull`) para baixa latência, rodadas multi-etapa e overlays de Live Casino.
- **Arquitetura Orientada a Eventos (EDA):** liquidações, trilhas de auditoria e reconciliação usam padrão *Transactional Outbox* (garantido no `CORE_ZERO` T1) ou log de eventos imutáveis de rodada, desacoplando telemetria, antifraude e UI operacional do caminho crítico de baixa latência.

---

## 4. Hipóteses Fundamentadas vs Limites de Observação

- **Hipótese (modelo de operação da `7bet.lt`):** dado o uso de `provider-id-<n>`, `supplier != provider` em `757` jogos e chaves como `pragmaticNativeLiveUri`, a plataforma provavelmente integra agregadores via *Seamless Wallet* server-to-server e entrega aos clientes autenticados uma *launch URL* assinada em `<iframe>` no domínio do provedor/agregador.
- **Não observado / fora de escopo público:** endpoints internos de callback financeiro, segredos HMAC/mTLS entre `7bet.lt` e provedores, formatos exatos de WebSocket pós-login dos estúdios proprietários.
