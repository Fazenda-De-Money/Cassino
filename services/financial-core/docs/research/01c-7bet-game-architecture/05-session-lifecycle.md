# Ciclo de Vida de Sessão, Rodadas e Recuperação

> **Escopo e Postura Epistêmica:** Modela o ciclo ponta-a-ponta de sessão, rodada simples/composta, idempotência e recuperação pós-falha combinando **fatos públicos observados na `7bet.lt`** com as especificações formais e implementações de **`open-rgs`**, **`nakama`** e **`boardgame.io`**.

---

## 1. Fluxo Ponta-a-Ponta (Launch -> Execução -> Recuperação)

```mermaid
sequenceDiagram
    autonumber
    participant C as Navegador / Client
    participant P as Operador / PAM
    participant R as RGS Orchestrator
    participant M as Math Sandbox
    participant W as Wallet / Ledger

    C->>P: 1. Descoberta no Lobby + Gate (21+ / KYC / Limites)
    C->>P: 2. Solicita Launch (gameId, mode: REAL/DEMO)
    P-->>C: 3. Session Token curto / Launch URL
    C->>R: 4. INIT_REQUEST ($cid, sid)
    R->>W: 5. openSession(sid, connId) [ou reusa LocalSession]
    W-->>R: 6. SessionInfo (balance, currencyDecimals, openRound?)
    R-->>C: 7. INIT_RESPONSE (+ resume payload se houver rodada aberta)

    alt Rodada Simples (Simple Spin)
        C->>R: 8a. SPIN_REQUEST ($cid, $seq, betIndex, mode)
        R->>M: 9a. play(carry, ctx)
        M-->>R: 10a. { multiplier, ops, carry? }
        R->>W: 11a. settleSimple(bet, win, idempotencyKey)
        W-->>R: 12a. RoundReceipt (saldo atualizado)
        R-->>C: 13a. SPIN_RESPONSE ($cid, balance, ops)
    else Rodada Composta (Complex: open -> step* -> close)
        C->>R: 8b. OPEN_ROUND_REQUEST ($cid, $seq)
        R->>W: 9b. openComplex(bet, initialState, idempotencyKey)
        R-->>C: 10b. OPEN_ROUND_RESPONSE (roundId, awaiting)
        loop Decisões do Jogador
            C->>R: 11b. STEP_ROUND_REQUEST (action)
            R->>M: 12b. step(state, action) [in-process]
            R->>W: 13b. updateComplex? (fire-and-forget audit)
            R-->>C: 14b. STEP_ROUND_RESPONSE (ops, awaiting?)
        end
        C->>R: 15b. CLOSE_ROUND_REQUEST [ou wallet autocloseRequested]
        R->>W: 16b. closeComplex(win, idempotencyKey)
        R-->>C: 17b. CLOSE_ROUND_RESPONSE (final balance)
    end
```

---

## 2. Sinais Públicos Observados na `7bet.lt` (Fatos Observados)

Sem autenticação, a navegação pública na `7bet.lt` evidencia controles regulatórios e de sessão anteriores à abertura de qualquer RGS:

1. **Configuração de limites e verificação (`/api/config/settings`):** expõe as chaves `singleSessionLimitEffectiveHours`, `verificationProcess`, `requireLimitBeforeDeposit`, `rgMinDepositAmountMd`, `rgMinDepositAmountDol`, `rgMinDepositAmountDga` e `testingMode`.
2. **Controle de catálogo pré-validação (`/api/games/all`):** `422` de `5.123` títulos possuem `hideBeforeUserValidated: true`.
3. **Endpoints de sessão do jogador:** `/api/player`, `/api/player/limits`, `/api/player/bonuses/freeSpins` e `/api/player/paymentDetails/verification` retornam `HTTP 200` com payload `{error, errorCode}` quando não há cookie/token autenticado.
4. **Bloqueio de execução anônima em `/demo`:** embora o DOM do lobby reescreva URLs para `.../demo`, carregar `https://7bet.lt/en/games/play-n-go-book-of-dead/demo` sem sessão resulta em página vazia (`textExcerpt: ""`), `canvases: 0` e nenhuma conexão a domínio ou WebSocket de provedor.

> **Hipótese:** na plataforma de origem, o lançamento efetivo do jogo (mesmo para demonstrações ou jogos com `hideDemoUrl: false`) depende de verificação prévia da sessão/idade (`LPT 21+`) no PAM antes de emitir a URL assinada do RGS.

---

## 3. Modelos de Sessão, Estado e Idempotência no Open Source

### 3.1 `open-rgs` (`specs/02`, `04`, `05`): Três Camadas de Proteção e Resume Cross-Pod
- **Correlação e Replay Guard (`specs/04-wire-protocol.md`):**
  1. `$seq` na camada de transporte WebSocket (protege reenvio no mesmo socket, rejeita saltos com `INVALID_FORMAT`).
  2. `requestCache` no `Orchestrator` por sessão no mesmo processo (protege *retries* em voo ou após reconexão ao mesmo pod).
  3. **Idempotency-Key na Carteira (`PlatformAdapter`):** única garantia *end-to-end* entre reconexões e pods distintos.
- **Rodadas Simples vs Compostas (`specs/02-orchestrator.md`):**
  - `spin`: resolução atômica em uma chamada (`settleSimple`).
  - `openRound` / `stepRound` / `closeRound`: separa o débito inicial (`openComplex`) das jogadas intermediárias *in-process* (`stepRound` validado contra `openRound.awaiting?.type`) e liquidação final (`closeComplex`), com trilha `updateComplex` sem movimentação financeira.
- **Autoclose Backstop (`specs/05-platform-protocol.md`):** o orquestrador não mantém *idle timers* em memória como fonte de fechamento (ADR-003); cabe ao `PlatformAdapter` garantir entrega de `autocloseRequested` ou `sessionClosed` após janela de tolerância, evitando reservas/rodadas presas eternamente.
- **Resume Cross-Pod (ADR-007):** no caminho de `init(req, conn)`, se o novo pod não possui `LocalSession` em memória, `wallet.openSession` retorna eventual `openRound` persistido para reconstrução de `opsLog` + `actionLog` + `awaiting`.

### 3.2 `nakama` (`server/session_ws.go`, `server/match_handler.go`): Backpressure e Keepalive
- **`sessionWS` em Go:** gerencia `pingPeriodDuration`, `pongWaitDuration`, `writeWaitDuration` e `closeAckWaitDuration` explícitos por conexão WebSocket, além de canal de saída limitado cuja saturação dispara `ErrSessionQueueFull` — protegendo o servidor contra clientes lentos ou zumbis.
- **`MatchHandler`:** desacopla leitura/escrita de rede do loop autoritativo de ticks e estado da partida.

### 3.3 `boardgame.io` (`src/master/master.ts`): Filtro de Estado e Sync
- **`Master`:** aplica redutor determinístico (`CreateGameReducer`), remove credenciais de jogador (`stripCredentialsFromAction`), filtra segredos por jogador (`filterMatchData`) e envia *diffs* RFC-6902 aos clientes conectados, mantendo *action log* para auditoria/replay.

---

## 4. Matriz de Modos de Falha e Recuperação Esperada

| Cenário de Falha | Risco Sem Proteção | Mecanismo de Recuperação Canônico |
|---|---|---|
| **Queda de rede após `spin` antes do cliente receber resposta** | Cobrança dupla ou perda da visualização | Mesmo `$cid`/idempotency-key retorna resposta em cache (`requestCache` / ledger replay) sem novo sorteio |
| **Falha no débito / carteira indisponível** | Avanço indevido de bônus/contador (`partial-state farming`) | **Fail Closed + `No Money, No Honey`**: nenhuma mutação de estado ou `carry` antes do sucesso financeiro |
| **Queda durante rodada composta com crédito reservado** | Saldo preso indefinidamente | Wallet emite `autocloseRequested` / TTL expira reserva com consulta prévia do estado real da rodada |
| **Restart do RGS ou troca de pod pelo Load Balancer** | Jogador perde estado da rodada em andamento | Resume via fonte persistida (`openSession` com `openRound` no `open-rgs`; WAL em disco no `CORE_ZERO` T2) |
| **Cliente lento em WebSocket durante rajada** | Exaustão de memória no servidor | Fila limitada por sessão com descarte/desconexão controlada (`ErrSessionQueueFull` no `nakama`) |
