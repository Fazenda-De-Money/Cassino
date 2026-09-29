# Análise de Gaps Arquiteturais — Referência RGS/Mercado vs `CORE_ZERO` Experimental

> **Escopo e Postura Epistêmica:** Compara a arquitetura de sistemas de jogos observada publicamente (`7bet.lt`) e documentada no ecossistema open source (`open-rgs`, `math-sdk`, `nakama`, `boardgame.io`, `pixijs`, `tigerbeetle`) com o estado real verificado nos repositórios experimentais do `CORE_ZERO` (`T1` a `T4`), priorizando **simulações educacionais, integridade contábil e transparência**.

---

## 1. Estado Atual Verificado do `CORE_ZERO` Experimental

| Terminal / Serviço | Porta / Stack Verificado | Forças Arquiteturais Já Construídas (Fatos Observados) |
|---|---|---|
| **T1 — Financial Core NextGen** (`core-zero-t01-nextgen`) | `:8080` (`:8180` benchmark) · Go 1.26, PG17 (`synchronous_commit=on`), Redis 8 | Ledger dupla entrada imutável (`int64` em `FCRED`), `HotLaneBatcher` + `pgx.Batch` (`hot_batcher.go`, `batch_transfer.go`), Outbox em `3` etapas (`outbox.go`), auth menor privilégio (`RolePayoutService` / rotação `kid` JWT), linearizabilidade (`porcupine`), chaos (`toxiproxy`), Schemathesis (`1139/1139`), OTel/Prometheus |
| **T2 — Game Engine & RNG** (`core-zero-t02-game-engine`) | `:8081` · Go, WAL local AES-256-GCM | Separação `internal/mathsdk` (`blind.go`, `contract.go`, `purity.go`), `Engine` (`engine.go`) com `CryptoProvider` + HMAC-SHA256 commit-reveal, `SeedWALStore` (`internal/rng/store.go`), `RecoverPendingRounds`, filtro `STRIP_SECRETS` (`/v1/rounds/{round_id}/player-view`), `/v1/verify` público |
| **T3 — Player & Backoffice** (`core-zero-t03-backoffice`) | `:3000` / `:3002` · Next.js `16.2.9`, React `19.2.3`, **`pixi.js ^8.23.0`**, Zustand, React Query, Zod | `PresentationStage.tsx` desacoplado de `PixiSlotsCanvas.tsx` / `PixiRouletteCanvas.tsx` com teardown explícito, fallback SVG em perda de contexto WebGL e telas dedicadas (`app/catalog`, `app/simulation`, `app/verification`, `app/wallet`) |
| **T4 — Payments Simulator** (`core-zero-t04-payments`) | `:8082` (proposta) · TypeScript / Fastify 5, Zod 4 | Simulação isolada de eventos de pagamento/faucet sem acoplamento direto em runtime com o Game Engine |

---

## 2. Comparativo Direto: Arquitetura Alvo vs `CORE_ZERO`

| Capacidade | Referência Mercado + Open Source | Estado Atual no `CORE_ZERO` | Gap / Classificação |
|---|---|---|---|
| **Contabilidade & Idempotência** | Seamless Wallet ACID, minor units, replay cache | Ledger ACID dupla entrada PG17, `Idempotency-Key` obrigatório, reservas `Reserve`/`Capture`/`Release` | **Superado no T1** (mais rigoroso que RGS comerciais típicos sem banco double-entry) |
| **Blind Math & Determinismo** | `open-rgs` (`Blind Math` + purity gate) / `math-sdk` | `internal/mathsdk` rejeita campos operacionais (`SanitizeGameIntent`) + testes de pureza + `CryptoProvider` | **Parcialmente coberto**; falta suporte a `ComplexMath` (`open/step/close`) e kernels opcionais sandboxed |
| **Catálogo & Agregação** | Catálogo unificado (`/api/games/all` na 7bet com IDs, categorias, flags e RTP) | `GET /v1/models` em T2 retorna apenas lista de modelos matemáticos básicos sem metadados ricos de produto/agregação | **Ausente (Gap P1)** |
| **Launch & Sessão Cross-Pod** | Token curto de launch -> `openSession` ADR-007 com resume via wallet | `POST /v1/sessions` no T2 usa `auth.SessionRegistry` em memória (`internal/auth/session.go`), perdido em restart | **Limitado (Gap P1)** |
| **Transporte Tempo Real & Rodadas Multi-Etapa** | WebSocket (`open-rgs` `$cid`/`$seq`, `nakama` `sessionWS` + `MatchHandler`) + FSM `open/step/close` | Apenas HTTP síncrono em T2 (`POST /v1/rounds`) para jogadas atômicas simples | **Ausente (Gap P1)** |
| **Autoclose & Reconciliação Cruzada** | Wallet emite `autocloseRequested` / `sessionClosed` -> RGS fecha rodada órfã | T1 expira reservas por TTL (`ExpireReservations`), mas **não notifica** T2 nem existe contrato de reconciliação T1 <-> T2 | **Ausente (Gap P1)** |
| **Event-Book Visual (`Math` -> `PixiJS`)** | `math-sdk` emite books de eventos declarativos (`reveal`, `win`, `fs_trigger`); cliente só anima | `T3` (`PixiSlotsCanvas`, `PixiRouletteCanvas`) interpreta formatos específicos por componente | **Parcialmente coberto (Gap P2)** |
| **Modo Educacional & Transparência** | Provedores comerciais são opacos; `7bet.lt` exige LPT/KYC até em `/demo` | T2 já tem `/v1/verify` e T3 tem `/verification` e `/simulation`, mas sem modo didático unificado com replay de *event-book* + passo-a-passo contábil `FCRED` | **Parcialmente coberto (Gap P0 para o laboratório)** |

---

## 3. Componentes Ausentes e Limitações Estruturais Priorizadas

1. **Persistência de Sessão e Resume Multi-Instância (T2):** `internal/auth/session.go` mantém sessões apenas em RAM (documentado em `docs/integration/terminal-02-readiness.md`). Em reinício de processo ou múltiplas instâncias, tokens HTTP expiram, exigindo que a retomada de rodada composta ou estado de sessão siga o padrão ADR-007 (`openSession` backed by DB/WAL).
2. **Máquina de Estados para Rodadas Compostas (`open` / `step` / `close`):** mecânicas interativas didáticas (escolhas em bônus, *blackjack* educacional, *mines* de laboratório) não cabem em um único `POST /v1/rounds` sem travar estado intermediário entre requisições.
3. **Canal WebSocket com Backpressure e Reconexão:** para simulações em tempo real ou sessões compostas de baixa latência, o T2 ainda não implementa camada WS ao estilo `nakama` (`ping/pong`, `outgoingCh` limitado) nem guarda `$cid`/`$seq` do `open-rgs`.
4. **Sinalização de Expiração/Fechamento T1 -> T2 (`autocloseRequested`):** quando o worker do T1 expira uma reserva após `ttl_seconds`, T2 só descobre no `RecoverPendingRounds` ou consulta explícita. Falta evento no Outbox/webhook interno assinado para fechamento determinístico.
5. **Anomalia de Escala de RTP e Padronização de Catálogo:** na `7bet.lt`, `rtp` varia entre decimal (`0.6495`) e percentual (`99.67`). O catálogo unificado do `CORE_ZERO` deve nascer padronizado em *basis points* inteiros (ex.: `9650` = `96,50%`) e sem ponto flutuante.
6. **Contrato de Event-Book para `PixiJS` + Inspeção Didática:** definir payload único de eventos de apresentação emitidos por T2 (separados de segredos via `STRIP_SECRETS`) e consumidos por `PresentationStage.tsx` no T3, permitindo pausar, reproduzir quadro a quadro e inspecionar matemática + lançamentos *double-entry*.

---

## 4. Contratos que Precisam Ser Documentados (Próxima Fase)

Em linha com a prioridade de **simulações educacionais, integridade e transparência** (sem implementar integrações comerciais nem dinheiro real nesta etapa), cinco especificações contratuais fecham os gaps identificados:

| Prioridade | Contrato Proposto (`docs/contracts/`) | Escopo e Entregáveis de Especificação |
|---:|---|---|
| **1** | `game-catalog-v1.md` | Schema único de catálogo multi-jogo (`game_id`, `model_id`, `spec_digest`, `round_kind`: `simple\|complex`, `rtp_bps` inteiro, `variance`, `demo_educational_mode`) |
| **2** | `game-launch-session-v1.md` | Handoff PAM (T3) -> Engine (T2): JWT curto escopado por sessão/modo (`DEMO` sandbox sem ledger ou `FCRED` fictício), limites de sessão e retomada cross-restart |
| **3** | `rgs-round-lifecycle-v1.md` | Ciclo unificado `spin` + `open/step/close`, envelope WS/REST (`$cid`/`$seq`), validação `awaiting` e *backstop* de `autocloseRequested` |
| **4** | `game-event-book-v1.md` | Contrato declarativo T2 -> T3 (`PixiJS 8.23`) com lista ordenada de eventos visuais + bundle de prova educacional (`server_seed_hash`, `client_seed`, `nonce`, `server_seed` pós-rotação, `ledger_tx_id`) |
| **5** | `t1-t2-reconciliation-v1.md` | Protocolo de reconciliação bidirecional entre `Outbox` / `ExpireReservations` (T1) e `RoundStore` / `RecoverPendingRounds` (T2) garantindo `0` reservas ou rodadas órfãs |
