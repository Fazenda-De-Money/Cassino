# Aviador Esmeralda — jogo crash no Game Engine

> **Escopo:** laboratório `LOCAL_ONLY`, créditos fictícios `FCRED` (1,00 FCRED = 100 minor units), sem dinheiro real.
> Registro da entrega: [`PR-T02-085`](../pending-prs/terminal-02/PR-T02-085.md).

O Aviador Esmeralda é o primeiro jogo do Player que aposta de verdade no Game Engine Go (`127.0.0.1:8081`): o avião
decola, o multiplicador sobe numa curva pública e o jogador retira antes da queda. O sorteio é provably fair
(HMAC-SHA256), o relógio e a decisão ficam no servidor, e a aposta é reservada e liquidada no Financial Core.

## 1. Fluxo ponta a ponta

```text
Player (/jogos/aviador-esmeralda)
  └─ BFF Next.js (/api/aviador/*) ── PAM /api/v1/auth/me (identidade do jogador)
       └─ Game Engine (/v1/crash/rounds*) ── Financial Core (/v1/*: reserva e liquidação)
```

1. **Decolagem** (`POST /v1/crash/rounds`): o motor persiste `CREATED`, reserva a aposta no Financial Core
   (`RESERVED`), compromete o próximo nonce da semente ativa e passa a rodada para `IN_FLIGHT`. A resposta traz
   só a linha do tempo pública (`started_at_unix_ms`, `server_now_unix_ms`, curva); o ponto de queda nunca sai
   do motor enquanto o voo está no ar.
2. **Voo:** o Player anima a curva a partir do relógio do servidor e acompanha a rodada por long-poll
   (`GET /v1/crash/rounds/{round_id}?wait_ms=...`, máximo de 8 s por chamada).
3. **Desfecho:** cash-out manual (`POST /v1/crash/rounds/{round_id}/cashout`), cash-out automático no alvo
   escolhido na decolagem ou queda. O motor decide pelo próprio relógio, avalia o outcome com o modelo puro e
   liquida pela saga existente (`OUTCOME_GENERATED` → `SETTLED`).
4. **Voo abandonado:** a varredura do servidor (`StartCrashSweeper`, a cada 250 ms) liquida o voo quando o
   cash-out automático ou a queda chegam, mesmo com a aba fechada. Depois de um restart, o motor reconstrói o
   voo a partir do nonce comprometido (`ReplayAllocatedStream`) e o recovery o liquida.

## 2. Matemática (modelo `crash` `v1.0.0`)

- **SpecDigest:** `447528b977a475a663371dc7431825559030430069233e06e119b8a4fdd7627c`.
- **Sorteio:** 1 inteiro uniforme `roll ∈ [0, 9999]`. Ponto de queda em centésimos:
  `C = floor(960000 / (roll + 1))`, com piso de `1,00×`. É a mesma distribuição do Limbo
  (`ComputeLimboResultX100`).
- **Sobrevivência:** para qualquer alvo `T` (centésimos) entre `1,01×` e `9600×`,
  `P(C ≥ T) = floor(960000 / T) / 10.000`. O retorno de qualquer estratégia de cash-out é
  `floor(960000 / T) · T / 1.000.000 ≤ 96%`.
- **Vitória:** retirar em `X` paga `stake × X` se `1,01× ≤ X ≤ C`; caso contrário a aposta é perdida.
- **Limites:** cash-out mínimo `1,01×`; teto de `9600×` (`roll = 0`); `4,96%` dos voos caem antes de `1,01×`.

| Alvo | `P(C ≥ T)` | Retorno |
| ---: | ---: | ---: |
| `1,01×` | `95,04%` | `95,99%` |
| `2,00×` | `48,00%` | `96,00%` |
| `10,00×` | `9,60%` | `96,00%` |
| `100,00×` | `0,96%` | `96,00%` |
| `1000,00×` | `0,09%` | `90,00%` |

**Curva pública `exp_v1`:** `D(ms) = floor(100 · e^(0,00012 · ms))` centésimos. Marcos: `1,01×` em 83 ms,
`2,00×` em 5.777 ms, `10,00×` em 19.189 ms e `9600×` em ~76,4 s, bem abaixo do TTL de 300 s da reserva no
Financial Core. O Player espelha a curva em `apps/player/src/lib/aviador/flight-math.ts`, e
`tests/unit/aviador-flight-math.test.ts` confere a paridade com as tabelas do Go.

## 3. Contrato HTTP do Game Engine

Detalhado em [`api/game-engine-openapi.yaml`](../../api/game-engine-openapi.yaml).

| Método e rota | Uso |
| --- | --- |
| `POST /v1/crash/rounds` | Decolagem: `round_id`, `session_id`, `player_id`, `stake`, `auto_cashout_x100` (0 = sem alvo). |
| `GET /v1/crash/rounds/{round_id}?wait_ms=` | Estado do voo; com `wait_ms` (até 8000) espera o desfecho. |
| `POST /v1/crash/rounds/{round_id}/cashout` | Cash-out manual pelo relógio do servidor. |

- **Autenticação:** sessão do motor (`session_id` no corpo da decolagem, `X-Session-ID` nas demais rotas) com
  `X-Session-Token`. O JWT de jogador (`Authorization: Bearer`) é verificado quando o verificador HS256 está ativo
  e é obrigatório quando o motor exige JWT.
- **Erros específicos:** `404 wallet_not_found` (carteira ausente no Financial Core), `409 round_in_flight`
  (já existe voo na sessão), `422 insufficient_funds`, `503 financial_core_unavailable`.
- **Semente:** `POST /v1/sessions/{session_id}/rotate-seed` devolve `409 round_in_flight` enquanto houver voo,
  porque revelar o server seed revelaria o ponto de queda.
- **Projeção pública** (`internal/view/crash.go`): `crash_x100`, `crash_at_ms` e o `outcome` só aparecem depois do
  desfecho. Ao final, `verify_bet_params` permite reverificar a rodada no verificador provably fair.

## 4. BFF do Player (`/api/aviador/*`)

| Rota | Uso |
| --- | --- |
| `GET /api/aviador/state` | Limites de aposta e cash-out, compromisso da semente e voo em andamento. |
| `POST /api/aviador/rounds` | Decolagem (`stakeMinor`, `autoCashoutX100` ou `null`). |
| `GET /api/aviador/rounds/{roundId}` | Long-poll do voo. |
| `POST /api/aviador/rounds/{roundId}/cashout` | Cash-out manual. |
| `POST /api/aviador/seed/reveal` | Revela a semente atual e abre um novo compromisso. |

- **Identidade:** `requireAuthenticatedPlayer` consulta o PAM (`/api/v1/auth/me`); o `id` do PAM é o `owner_id`
  da carteira no Financial Core. O saldo exibido vem da rota já existente `/api/wallet`.
- **Mutações:** exigem a mesma origem (`verifyBrowserSameOrigin`) e CSRF de dupla submissão (cabeçalho
  `x-csrf-token` igual ao cookie `cz_player_csrf`).
- **Token do motor:** o BFF assina um JWT HS256 de 60 s (`iss` = emissor configurado, `aud` =
  `core-zero-game-engine`, `role` = `player`, `jti` único). É uma **ponte de laboratório**: pelo contrato 06B,
  quem emite esse token é o PAM.
- **Sessão do motor:** criada uma vez por jogador e reaproveitada; se o motor reiniciar (401 de sessão), o BFF
  recria a sessão e repete a chamada uma única vez.

### Variáveis de ambiente (`apps/player/.env.local`, só servidor)

| Variável | Valor |
| --- | --- |
| `GAME_ENGINE_BASE_URL` | `http://127.0.0.1:8081` |
| `GAME_ENGINE_TOKEN_SECRET` | O mesmo segredo HS256 (≥ 32 bytes) configurado no Game Engine. |
| `GAME_ENGINE_TOKEN_ISSUER` | O mesmo emissor aceito pelo motor (padrão `core-zero-pam`). |

Sem URL ou sem segredo, as rotas falham fechadas com 503. `tests/integration/bundle-secrets.test.ts` garante que
o nome do segredo não chega aos chunks do navegador.

## 5. Operação local

1. Suba a stack na ordem usual: Financial Core (`:8080`), Game Engine (`scripts/t02/start.sh`, `:8081`),
   PAM/backoffice (`:3000`) e Player (`:3002`).
2. Provisione a carteira `FCRED` do jogador e conceda saldo de laboratório (as chaves vêm do `.env.local`):

   ```bash
   curl -sS -X POST "$FINANCIAL_CORE_BASE_URL/v1/wallets" \
     -H "X-API-Key: $FINANCIAL_CORE_API_KEY" -H "Idempotency-Key: lab-wallet-usr_player_alpha" \
     -H "Content-Type: application/json" \
     -d '{"owner_id":"usr_player_alpha","currency":"FCRED","metadata":{}}'
   curl -sS -X POST "$FINANCIAL_CORE_BASE_URL/v1/grants" \
     -H "X-API-Key: $FINANCIAL_CORE_ADMIN_API_KEY" -H "Idempotency-Key: lab-grant-usr_player_alpha-1" \
     -H "Content-Type: application/json" \
     -d '{"wallet_id":"<id da carteira>","amount":100000,"reference_id":"lab-grant-1","description":"Saldo de laboratório"}'
   ```

3. Dê lastro à carteira da casa (`system:house`) com o mesmo `POST /v1/grants`. Sem lastro, o primeiro cash-out
   vencedor falha na liquidação.
4. Entre com um jogador de laboratório e abra `http://127.0.0.1:3002/jogos/aviador-esmeralda`.

## 6. Decisões de produto

- Valores em `FCRED` com formato pt-BR (`3,42×`, `12,50 FCRED`); a interface nunca exibe `R$`.
- **Auto** é só o cash-out automático do voo atual. Não existe sequência automática de apostas
  (`auto_play_rounds` está em `FORBIDDEN_MOTION_EFFECTS`).
- Depois de um cash-out não há mensagem do tipo "voaria até X×"; o ponto de queda aparece só no histórico e nos
  dados de justiça.
- Respeita movimento reduzido (quadros a cada 250 ms) e o som do player; a semente pode ser revelada na folha de
  ajustes, com conferência automática do SHA-256 contra o hash publicado antes dos voos.
- Card no catálogo unificado 20A.1 (categoria "Outros"), capa 4:5 em `public/art/catalog/aviador-esmeralda/`.

## 7. Testes

- **Go:** `internal/model/crash_test.go` (distribuição exaustiva dos 10.000 estados e outcome),
  `internal/engine/crash_internal_test.go` (cash-out manual, automático, queda, varredura, recovery após
  restart, um voo por sessão e semente travada durante o voo) e
  `internal/httpapi/crash_handlers_test.go` (ciclo HTTP completo e reverificação provably fair).
- **Player (Vitest):** `aviador-flight-math`, `aviador-bff` (token, sessão, erros, CSRF e origem) e
  `aviador-game` (login, aposta, queda, alvo Auto e folha de ajustes).

## 8. Limitações conhecidas

- O token do Game Engine é assinado pelo BFF (ponte de laboratório); o contrato 06B prevê emissão pelo PAM.
- Se o motor reiniciar durante um voo, a aba perde o acompanhamento daquele voo (a sessão antiga deixa de existir),
  mas o motor ainda liquida a rodada e o saldo fecha certo.
