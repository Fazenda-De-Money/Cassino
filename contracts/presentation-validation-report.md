# Relatório de Validação do Contrato de Apresentação (`EventBook` v1 & `VisualOp` v1)

> **Escopo:** Investigação 03B (`Terminal 2`, `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`). Documenta a validação estrutural, semântica e inter-terminais dos schemas [event-book-v1.schema.json](./event-book-v1.schema.json), [visual-op-v1.schema.json](./visual-op-v1.schema.json) e das **8 fixtures sintéticas** em [presentation-fixtures/](./presentation-fixtures/). **Nenhum código de projetor operacional, engine, RNG, ledger ou novo modelo foi implementado.**

---

## 1. Matriz de Validação Executada (8/8 Fixtures Sintéticas + 6 Casos Negativos)

| Dimensão Validada (Tarefa 4) | Regra Verificada | Resultado Observado |
|---|---|---|
| **1. Ordenação dos eventos** | `ops[i].seq == i` (`0..5`); ordem causal `stage_prepare -> motion_start -> reveal_result -> highlight_outcome -> payout_banner -> round_complete` | **8/8 PASS**; mutação `seq = 99` rejeitada |
| **2. Campos obrigatórios & Zero Bare Floats** | `additionalProperties: false`; chaves raiz/subobjetos exatas; `stake_minor`, `payout_minor`, `multiplier_num`, `multiplier_den` em `int64` estrito (`100` minor units = `1,00 FCRED`) | **8/8 PASS**; `stake_minor = 10.5` rejeitado |
| **3. Versionamento** | `schema_version = "event-book-v1"`, `math_version = "1.0.0"`, `model_version_tag = "v1.0.0"`, `presentation_version = "1.0.0"` e `spec_digest` SHA-256 exato batendo com `go_python_test_vectors.json` | **8/8 PASS** (digests SHA-256 conferidos nos 4 modelos) |
| **4. Integridade da representação** | `payout_minor == (stake_minor / multiplier_den) * multiplier_num`; `highlight_outcome` igual a `authoritative_summary`; conferência de `defaultSlotStrip` (`slots_3x1`) e `rouletteRedSet` (`roulette_eu`) | **8/8 PASS**; adulteração `payout_minor = 9999` rejeitada |
| **5. Ausência de segredos e moeda real** | Bloqueio de `server_seed`, `revealed_server_seed`, `seed_id`, `params_digest`, `reservation_id`, `token_hash`, `last_error`, `BRL`, `USD`, `EUR`, `PTS` | **8/8 PASS**; injeção `server_seed` e `currency = "USD"` rejeitadas |
| **6. Compatibilidade catálogo T1 (`game-catalog-v1.md`)** | `category`, `renderer_kind`, `fallback_renderer`, `asset_bundle_id`, `stake_limits_minor_units`, `rounding_policy = "HALF_EVEN"` e `min_touch_target_px >= 44` | **8/8 PASS** (`svg_dom -> text_summary`, `pixi_webgl -> svg_dom`) |
| **7. Reduced Motion** | `prefers_reduced_motion_supported = true`, `reduced_motion_policy = "skip_motion_to_reveal"` e `motion_start.reduced_motion_action = "skip"` | **8/8 PASS** |
| **8. Fallback SVG/DOM & A11y** | Condicional JSON Schema (`pixi_webgl => fallback_renderer == "svg_dom"`), `accessible_text` não vazio em `reveal_result`, `aria_live_announcement = true`, `audio_required = false` | **8/8 PASS**; `pixi_webgl` com `text_summary` rejeitado |

### Inventário das 8 Fixtures Sintéticas (`synthetic: true`, `stake_minor: 1000`)

| Fixture | Modelo (`renderer_kind` / `fallback`) | Desfecho Sintético (`value`) | Regra (`label`) | Multiplicador | `payout_minor` (`FCRED`) |
|---|---|---|---|---|---|
| `coinflip-win.fixture.json` | `coinflip` (`svg_dom` / `text_summary`) | `CARA` (`won: true`) | `WIN_MATCH` | `49/25` (`196/100`) | `1960` |
| `coinflip-loss.fixture.json` | `coinflip` (`svg_dom` / `text_summary`) | `COROA` (`won: false`) | `LOSS` | `0/1` (`0/100`) | `0` |
| `dice-exact-win.fixture.json` | `dice` (`svg_dom` / `text_summary`) | `6` (`won: true`) | `WIN_EXACT` | `144/25` (`576/100`) | `5760` |
| `dice-high-loss.fixture.json` | `dice` (`svg_dom` / `text_summary`) | `2` (`won: false`) | `LOSS` | `0/1` (`0/100`) | `0` |
| `roulette-red-win.fixture.json` | `roulette_eu` (`pixi_webgl` / `svg_dom`) | `19:RED` (`won: true`) | `WIN_RED` | `2/1` (`200/100`) | `2000` |
| `roulette-zero-loss.fixture.json` | `roulette_eu` (`pixi_webgl` / `svg_dom`) | `0:GREEN` (`won: false`) | `LOSS` | `0/1` (`0/100`) | `0` |
| `slots-double-cherry-win.fixture.json` | `slots_3x1` (`pixi_webgl` / `svg_dom`) | `CHERRY\|LEMON\|CHERRY` (`[0,1,2]`) | `DOUBLE_CHERRY` | `5/4` (`125/100`) | `1250` |
| `slots-no-win-loss.fixture.json` | `slots_3x1` (`pixi_webgl` / `svg_dom`) | `LEMON\|BAR\|BELL` (`[1,3,5]`) | `NO_WIN` | `0/1` (`0/100`) | `0` |

---

## 2. Reconciliação Inter-Terminais (T1 + T2 + T3 + T4)

| Eixo | Origem | Convenção Unificada no `event-book-v1` |
|---|---|---|
| Taxonomia, unidades & a11y | T1 (`game-catalog-v1.md`) | `category` fechado, `"num/den"` irredutível, `HALF_EVEN`, `renderer_kind`, `fallback_renderer`, `asset_bundle_id`, `min_touch_target_px >= 44` |
| Identidade & digest matemático | T2 (`internal/model/*.go`, `mathsdk/contract.go`) | `model_version_tag` (`v1.0.0`), `spec_digest` SHA-256 exato, `scene_profile` preservando `coin_toss`/`dice_d6`/`european_roulette`/`slots_3x1` |
| Ciclo de palco e fallback | T3 (`apps/player/.../PresentationStage.tsx`) | Mapeamento direto para `CoinFlipRenderer`, `DiceRenderer`, `PixiRouletteCanvas`, `PixiSlotsCanvas`, `onFallbackToSvg` e `reducedMotion` |
| Unidade monetária experimental | T4 (`credit-units-standardization.md`) | Exclusivo `FCRED` em `int64` minor units; bloqueio explícito de moedas fiduciárias/cripto e `PTS` |

---

## 3. Comportamento de Apresentação Interrompida, Cancelada ou Reiniciada (Tarefa 5)

```mermaid
stateDiagram-v2
    [*] --> READY_IDLE: "Assets ou fallback SVG prontos"
    READY_IDLE --> PLAYING_BOOK: "Receber EventBook valido"
    PLAYING_BOOK --> SNAP_AUTHORITATIVE_FINAL: "Skip / Reduced Motion / Timeout max_duration_ms"
    PLAYING_BOOK --> INTERRUPTED_RECOVERY: "Queda de rede / webglcontextlost / aba oculta"
    PLAYING_BOOK --> CANCELLED_PRE_REVEAL: "Cancelamento antes de reserva/Outcome no T2"
    CANCELLED_PRE_REVEAL --> READY_IDLE: "Limpar palco sem registrar payout"
    INTERRUPTED_RECOVERY --> SNAP_AUTHORITATIVE_FINAL: "Outcome ja persistido ou contexto SVG ativado"
    SNAP_AUTHORITATIVE_FINAL --> COMPLETED_DISPLAY: "Exibir reveal + payout_banner autoritativo"
    COMPLETED_DISPLAY --> REPLAYING_READONLY: "Usuario aciona Replay historico"
    REPLAYING_READONLY --> COMPLETED_DISPLAY: "Fim do replay sem efeito financeiro"
    COMPLETED_DISPLAY --> READY_IDLE: "round_complete confirmado"
```

1. **Apresentação Interrompida (`interruption_policy: "snap_to_authoritative_final"`):**
   - *Skip / Turbo ou `max_duration_ms`:* cancela o tween via `AbortController` e aplica imediatamente o quadro de `reveal_result` + `payout_banner` de `authoritative_summary`.
   - *`webglcontextlost` ou aba oculta (`document.hidden`):* alterna automaticamente para `fallback_renderer` (`svg_dom` ou `text_summary`) sem re-sortear nem reiniciar a rodada; ao retornar, exibe `COMPLETED_DISPLAY`.
2. **Apresentação Cancelada (`cancellation_policy: "abort_if_pre_reveal_else_snap_final"`):**
   - *Antes de `RESERVED` / `Outcome` no T2 (`CANCELLED` na FSM do engine):* emite ou encerra o palco com `final_state: "CANCELLED_BEFORE_REVEAL"`, `payout_minor: 0`, limpa animações pendentes e retorna a `READY_IDLE`.
   - *Após `Outcome != nil` (`ErrImmutableOutcome` em `internal/engine/round.go:68-70`):* **proibido cancelar ou esconder**; o renderer obrigatoriamente executa `snap_to_authoritative_final` refletindo o estado liquidado/reconciliado.
3. **Apresentação Reiniciada (`restart_policy: "idempotent_replay_readonly"`):**
   - *Replay de histórico (`REPLAYING_READONLY`):* lê o mesmo `EventBook` de forma idempotente, sem criar `Idempotency-Key`, sem chamar carteira e sinalizando `"MODO REPLAY"`.
   - *Nova rodada real:* só pode partir de `READY_IDLE` após `round_complete` e atualização confirmada do saldo no BFF/DOM.

---

## 4. Casos de Teste Recomendados para o Renderer (Tarefa 6)

1. **`RT-01` (`coinflip-win`)**: reproduz `seq 0..5`, anuncia `accessible_text` via `aria-live`, exibe `1960` (`19,60 FCRED`) após `round_complete`.
2. **`RT-02` (`coinflip-loss`)**: verifica `won: false`, `payout_minor: 0`, `tier: "no_win"` sem destaque falso de vitória.
3. **`RT-03` (`dice-exact-win`)**: valida alvo `EXACT=6` e face `6` com multiplicador `144/25` (`5760`).
4. **`RT-04` (`dice-high-loss`)**: valida `mode: "HIGH"`, face `2`, texto acessível coerente com derrota.
5. **`RT-05` (`roulette-red-win` + `webglcontextlost`)**: simula perda de contexto no `PixiRouletteCanvas`, dispara `onFallbackToSvg` e conclui exibição de `19:RED` no `RouletteRenderer`.
6. **`RT-06` (`roulette-zero-loss`)**: garante destaque de `0:GREEN` no modo `EVEN` com `payout_minor: 0`.
7. **`RT-07` (`slots-double-cherry-win` + `Skip`)**: interrompe `motion_start` no meio e confirma salto exato para paradas `[0,1,2]` (`CHERRY|LEMON|CHERRY`, `1250`).
8. **`RT-08` (`slots-no-win-loss` + `Reduced Motion`)**: ativa `prefers-reduced-motion: reduce`, pula `motion_start` e exibe `[1,3,5]` (`LEMON|BAR|BELL`) diretamente.
9. **`RT-09` (`INTERRUPTED_RECOVERY` / Replay)**: reproduz `slots-double-cherry-win.fixture.json` em `REPLAYING_READONLY`, comprovando `0` requisições de aposta/carteira e reset de memória GPU (`unloadBundle`/`destroy`).
10. **`RT-10` (Fail-closed anti-tampering)**: altera `payout_minor` ou `seq` na fixture -> renderer rejeita a sequência animada e exibe fallback estático seguro de erro/reconciliação.

---

## 5. Fontes, Evidências e Limitações

- **Fontes e regressões executadas:**
  - Validação automatizada Python executada sobre todas as 8 fixtures e 6 casos negativos contra [event-book-v1.schema.json](./event-book-v1.schema.json), [visual-op-v1.schema.json](./visual-op-v1.schema.json), `go_python_test_vectors.json` e regras do catálogo T1 (`8/8` + `6/6` PASS).
  - Suíte existente do T2 sem alterações: `go test -race -count=1 ./internal/simservice ./internal/model ./internal/mathsdk` (PASS) e `sim/.venv/bin/pytest -q sim/tests/test_contracts.py` (`1 passed`).
  - Documentos de entrada: [10-visual-event-contract.md](/home/curto-circuito/Documentos/DEV/core-zero-research/7bet-reference/game-mechanics/10-visual-event-contract.md), [11-frontend-handoff-proposal.md](/home/curto-circuito/Documentos/DEV/core-zero-research/7bet-reference/game-mechanics/11-frontend-handoff-proposal.md) e [game-catalog-v1.md](/home/curto-circuito/Documentos/DEV/core-zero-research/7bet-reference/game-architecture/contracts/game-catalog-v1.md).
- **Limitações explícitas:**
  - O pacote externo `jsonschema` (Python) e `ajv` (Node) não estavam instalados neste host offline; a validação foi executada com verificador Python estrito sobre todos os campos, tipos, invariantes matemáticas, `$ref` lógico e testes negativos. Recomenda-se rodar `ajv validate` no CI do Terminal 3 quando `apps/player/` consumir estas fixtures.
