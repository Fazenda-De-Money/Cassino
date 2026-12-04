# Handoff Curto do Projetor `EventBook` (Missão 05A) — Terminais 3 e 4

> **Pacote Go:** [`internal/projector`](../../internal/projector/) · **Identidade Visual:** Esmeralda Clássica · **Moeda:** `FCRED` (`int64` minor units, `REAL_MONEY_ENABLED = FALSE`) · **Política:** `LOCAL_ONLY = TRUE` · **Contratos congelados:** preservados intactos ([`event-book-v1.schema.json`](../../contracts/event-book-v1.schema.json), [`visual-op-v1.schema.json`](../../contracts/visual-op-v1.schema.json), [`presentation-fixtures/`](../../contracts/presentation-fixtures/)).

---

## 1. Fluxo e Interfaces Disponíveis (Uso Independente de Backend/Financeiro)

`SyntheticOutcome -> Project / ProjectJSON -> EventBook (6 VisualOp[]) -> Renderer T3 / Gate T4`

| Símbolo (`core-zero/internal/projector`) | Assinatura | Finalidade |
|---|---|---|
| `Project` | `(SyntheticOutcome, ProjectOptions) (EventBook, error)` | Projeção pura em memória sem RNG, carteira, ledger, relógio ou IO. |
| `ProjectJSON` | `(SyntheticOutcome, ProjectOptions, bool) ([]byte, error)` | Serializa `EventBook` determinístico (`SetEscapeHTML(false)`). |
| `DecodeEventBookJSON` | `([]byte) (EventBook, error)` | Decoder estrito contra chaves duplicadas, campos extras, ops desconhecidas, `null`, floats e segredos. |
| `ValidateEventBook` | `(EventBook) error` | Validação semântica (Camada B): `seq 0..5`, `gcd==1`, `payout_minor`, tetos T1 (`100_000` / `50_000`), `defaultSlotStrip`, `RouletteColor`. |
| `ValidateRawEventBookJSON` | `([]byte) (EventBook, error)` | Pipeline completo de borda (`DecodeEventBookJSON` + `ValidateEventBook`). |

Modos suportados em `ProjectOptions.Mode`: `normal`, `simplified`, `reduced_motion`, `interrupted`, `cancelled_pre_reveal`, `replay`.

---

## 2. Fixtures Sintéticas Adicionais para T3 e T4 (`contracts/projector-fixtures/`)

Consumíveis diretamente em Vitest/Storybook/Playwright sem servidor HTTP nem ledger:

| Arquivo | Cenário Coberto | Validação Esperada |
|---|---|---|
| [`normal-coinflip-win.fixture.json`](../../contracts/projector-fixtures/normal-coinflip-win.fixture.json) | `coinflip` normal (`svg_dom`, `COMPLETED_DISPLAY`) | Camada A + B: **PASS** |
| [`normal-slots-triple-bell-win.fixture.json`](../../contracts/projector-fixtures/normal-slots-triple-bell-win.fixture.json) | `slots_3x1` normal (`pixi_webgl`, fallback `svg_dom`, `high_win`) | Camada A + B: **PASS** |
| [`simplified-roulette-svg-fallback.fixture.json`](../../contracts/projector-fixtures/simplified-roulette-svg-fallback.fixture.json) | `roulette_eu` simplificada (`renderer_kind: svg_dom`, `30fps`, `core-zero-roulette-svg-v1`) | Camada A + B: **PASS** |
| [`reduced-motion-slots-instant-fade.fixture.json`](../../contracts/projector-fixtures/reduced-motion-slots-instant-fade.fixture.json) | `reduced_motion` (`instant_fade`, `target_duration_ms: 1`, `max_duration_ms: 150`) | Camada A + B: **PASS** |
| [`interrupted-roulette-finalized.fixture.json`](../../contracts/projector-fixtures/interrupted-roulette-finalized.fixture.json) | Interrupção com `final_state: "INTERRUPTED_FINALIZED"` | Camada A + B: **PASS** |
| [`cancelled-dice-pre-reveal.fixture.json`](../../contracts/projector-fixtures/cancelled-dice-pre-reveal.fixture.json) | Cancelamento pré-revelação (`final_state: "CANCELLED_BEFORE_REVEAL"`) | Camada A + B: **PASS** |
| [`replay-coinflip-idempotent.fixture.json`](../../contracts/projector-fixtures/replay-coinflip-idempotent.fixture.json) | Replay idempotente (`outcome_integrity_hash` idêntico ao normal) | Camada A + B: **PASS** |
| [`rejected/`](../../contracts/projector-fixtures/rejected/) (`01`..`08`) | `01..05` falham Camada A+B; `06..08` passam Camada A e falham Camada B | **REJECT** |

---

## 3. Guia Rápido por Terminal

- **Terminal 3 (Frontend Esmeralda Clássica):**
  1. Consumir `ops` em ordem estrita `seq = 0..5` (`stage_prepare -> motion_start -> reveal_result -> highlight_outcome -> payout_banner -> round_complete`).
  2. Em `(prefers-reduced-motion: reduce)` ou quando `motion_start.reduced_motion_action === "instant_fade"`, pular/encurtar giro e anunciar `reveal_result.accessible_text` via `aria-live="polite"` (`D9`: `aria_live_announcement: true`).
  3. Quando `renderer_kind === "svg_dom"` (ex.: `simplified-roulette-svg-fallback.fixture.json`) ou em `webglcontextlost`, renderizar via fallback DOM/SVG usando o mesmo resumo autoritativo imutável.
  4. Em interrupção (`INTERRUPTED_FINALIZED`) ou cancelamento (`CANCELLED_BEFORE_REVEAL`), aplicar `playback.interruption_policy` / `cancellation_policy` e liberar `IDLE` somente com `round_complete.can_reset_idle === true`.
- **Terminal 4 (Security / QA / Audit):**
  1. Rodar Camada A (`jsonschema 2020-12` / `AJV strict`) + Camada B (`ValidateRawEventBookJSON` em Go ou checagens de `Number.isSafeInteger` + `BigInt` sobre `stake_minor`/`payout_minor`).
  2. Scripts locais prontos para referência: [`scripts/t02/validate-projector-contracts.py`](../../scripts/t02/validate-projector-contracts.py) e [`scripts/t02/validate-projector-ajv.mjs`](../../scripts/t02/validate-projector-ajv.mjs).
