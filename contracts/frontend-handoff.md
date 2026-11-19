# Contrato de Handoff Visual (`EventBook` v1 / `VisualOp` v1) — Terminais 3 e 4

> **Origem:** Terminal 2 (`core-zero-t02-game-engine`, Investigação 03B) · **Moeda:** `FCRED` (`int64` minor units, `REAL_MONEY_ENABLED = FALSE`) · **Status:** Contrato estático e fixtures validadas (**projetor operacional ainda não implementado no runtime T2**).

---

## 1. Artefatos Entregues e Localização Canônica

| Artefato | Finalidade |
|---|---|
| [`contracts/event-book-v1.schema.json`](./event-book-v1.schema.json) | Schema Draft 2020-12 do envelope `EventBook` (`additionalProperties: false`, zero bare floats, condicional `pixi_webgl => svg_dom`) |
| [`contracts/visual-op-v1.schema.json`](./visual-op-v1.schema.json) | Schema Draft 2020-12 das 6 `VisualOp`s canônicas (`stage_prepare`, `motion_start`, `reveal_result`, `highlight_outcome`, `payout_banner`, `round_complete`) |
| [`contracts/presentation-fixtures/`](./presentation-fixtures/) | 8 fixtures sintéticas (`win` + `loss` para `coinflip`, `dice`, `roulette_eu`, `slots_3x1`) prontas para Vitest/Storybook |
| [`contracts/presentation-validation-report.md`](./presentation-validation-report.md) | Evidências de validação (`8/8` + `6/6` negativos), regras de interrupção/cancelamento/reinício e 10 cenários de teste |

---

## 2. Contrato de Consumo — Terminal 3 (`apps/player/` + BFF)

### 2.1 Mapeamento Direto para os Renderers Existentes em `apps/player/`
O campo `presentation.scene_profile` e `presentation.renderer_kind` ligam-se diretamente aos componentes já observados em `core-zero-t03-backoffice/apps/player/src/components/renderer/PresentationStage.tsx`:

| `model_id` | `presentation.scene_profile` | `renderer_kind` -> Primário T3 | `fallback_renderer` -> Degradação T3 | `asset_bundle_id` |
|---|---|---|---|---|
| `coinflip` | `coin_toss` | `svg_dom` -> `CoinFlipRenderer` | `text_summary` -> Card acessível `DOM` | `core-zero-coin-svg-v1` |
| `dice` | `dice_d6` | `svg_dom` -> `DiceRenderer` | `text_summary` -> Card acessível `DOM` | `core-zero-dice-svg-v1` |
| `roulette_eu` | `european_roulette` | `pixi_webgl` -> `PixiRouletteCanvas` | `svg_dom` -> `RouletteRenderer` (via `onFallbackToSvg`) | `core-zero-roulette-pixi-v1` |
| `slots_3x1` | `slots_3x1` | `pixi_webgl` -> `PixiSlotsCanvas` | `svg_dom` -> `SlotsReelRenderer` (via `onFallbackToSvg`) | `core-zero-slots3x1-pixi-v1` |

### 2.2 Regras Obrigatórias para o `EventBookSequencer` (T3)
1. **Execução estrita e imutável:** percorrer `ops[]` por `seq = 0..N-1`; nunca recalcular RNG, probabilidades ou `payout_minor` no navegador.
2. **Checagem fail-closed pré-animação:** antes de animar, validar `highlight_outcome.multiplier_num/den == authoritative_summary.multiplier_num/den` e `(stake_minor / multiplier_den) * multiplier_num == payout_minor`. Se divergir, abortar animação e exibir apenas o resumo autoritativo em DOM.
3. **Acessibilidade & Reduced Motion (`D9`):** `aria_live_announcement` é exigido como `const: true` no schema (`aria_live_outcome_announcements` fica anotado para unificação nominal em `v2`); respeitar `prefersReducedMotionOverride` / `(prefers-reduced-motion: reduce)` executando `"skip_motion_to_reveal"`, publicar `reveal_result.accessible_text` em `aria-live="polite"` e manter controles com `min_touch_target_px >= 44`.
4. **Interrupção, Cancelamento e WebGL Fallback:** interceptar `webglcontextlost` -> `onFallbackToSvg`; em `Skip`, aba oculta ou timeout `max_duration_ms`, executar `snap_to_authoritative_final`; só liberar `IDLE` após `round_complete`.
5. **Limpeza de GPU:** usar `GCSystem`, `unloadBundle` ao trocar de jogo e `destroy` no `unmount` para evitar vazamento de textura.
6. **Uso imediato sem servidor:** importar os 8 arquivos de `contracts/presentation-fixtures/*.fixture.json` diretamente em Vitest/Storybook/Playwright mantendo o selo `"synthetic": true`.

---

## 3. Contrato de Verificação e Segurança — Terminal 4 (`Security / Payments / Audit`)

O contrato foi desenhado para verificação automatizada na suíte do Terminal 4:
1. **Fronteira monetária fechada:** `real_money_enabled === false`, `currency === "FCRED"`, `currency_decimals === 2`, `rounding_policy === "HALF_EVEN"`. Qualquer ocorrência de `BRL`, `USD`, `EUR`, `PTS` ou `float` em `stake_minor`/`payout_minor` deve falhar o gate de segurança.
2. **Zero vazamento de segredos ou estado interno (`STRIP_SECRETS` / Allowlist):** `additionalProperties: false` nos dois schemas proíbe `server_seed`, `revealed_server_seed`, `seed_id`, `params_digest`, `reservation_id`, `token_hash`, `last_error`, saldo de carteira ou PII.
3. **Âncora criptográfica e de versão:** `model.spec_digest` (SHA-256 de 64 hex) + `authoritative_summary.outcome_integrity_hash` vinculam a exibição visual exatamente à especificação matemática imutável e ao recibo de rodada do T2.
4. **Anti-tampering no cliente:** como `bet_params` aceita apenas parâmetros em allowlist (`mode`, `choice`, `target`, `number`), o cliente jamais injeta resultados nem altera liquidação em casos de cancelamento pós-`Outcome`.
5. **Segurança `int64` e Limites Numéricos (`D10`):** os schemas impõem `"maximum": 100000000` em `stake_minor` (`model.MaxStake`) e `"maximum": 9007199254740991` (`Number.MAX_SAFE_INTEGER`) em todos os demais inteiros sem teto; na Camada B, validar os tetos específicos por modelo do catálogo T1 (`100_000` em `coinflip`/`dice`/`roulette_eu`; `50_000` em `slots_3x1`), `Number.isSafeInteger(v)` e `BigInt` na exibição (contratos futuros acima de $2^{53}-1$ devem serializar `int64` como string decimal).
6. **Separação Sintática vs Semântica (`D11`):** **Camada A (JSON Schema Draft 2020-12)** garante tipos, bounds `int64`, SemVer/racionais sem zeros à esquerda e condicional `if` com `required: ["renderer_kind"]`; **Camada B (Semântica)** valida `gcd(num, den) == 1`, `seq` contíguo, `payout_minor` exato e limites por modelo.

### 3.1 Mapeamento Nominal Explícito `T1 03A.1 <-> T2 03B` (Convergência 1:1)

| ID | Campo `event-book-v1.schema.json` (T2 `03B`) | Campo `game-catalog-v1.schema.json` (T1 `03A.1`) | Status / Regra de Equivalência |
|---|---|---|---|
| `R1` | `model.math_version` (`"1.0.0"`) / `model.model_version_tag` (`"v1.0.0"`) | `models[].math_version` (`"1.0.0"`) / `models[].model_version_tag` (`"v1.0.0"`) | **Convergido 1:1:** igualdade direta em ambos os contratos (`+ spec_digest` real SHA-256) |
| `R2` | `presentation.scene_profile` / `renderer_kind` / `fallback_renderer` | `render_hints.scene_profile` / `graphics_metadata.renderer_kind` / `fallback_renderer` | **Convergido 1:1:** mesmos nomes e enums exatos após atualização `03A.1` do T1 |
| `R3` | `model.presentation_version` (`"1.0.0"`) | `models[].presentation_version` (`"1.0.0"`) | Mesma versão SemVer visual; recomenda-se popular `renderer_hints_version` em projeção futura (`D5`) |

---

## 4. Fluxo de Consumo e Auditoria (Diagrama de Sequência)

```mermaid
sequenceDiagram
    participant T2C as "Contratos T2 (Schemas + 8 Fixtures)"
    participant T3P as "apps/player + EventBookSequencer (T3)"
    participant T3F as "PixiJS / SVG Fallback DOM (T3)"
    participant T4A as "Contract & Security Tests (T4)"

    T2C-->>T3P: "Fornece event-book-v1.schema.json e fixtures"
    T2C-->>T4A: "Fornece schemas estritos e regras de integridade"
    T3P->>T3P: "Valida seq, paridade opsTotal e FCRED int64"
    T3P->>T3F: "Executa ops (ou reduz motion / onFallbackToSvg)"
    T3F-->>T3P: "round_complete -> pronto para IDLE"
    T4A->>T4A: "Verifica ausencia de segredos, moedas reais e floats"
```

---

## 5. Limites Preservados (Escopo da Investigação 03B)

- **Não implementado ainda:** projetor operacional em Go/Python no runtime do T2 (será feito somente após aprovação da PR futura dedicada).
- **Intocados neste trabalho:** Game Engine (`internal/engine`), CSPRNG/WAL (`internal/rng`), Ledger/Financial Core, `internal/mathsdk`, `internal/model` (`dice`, `coinflip`, `roulette_eu`, `slots_3x1`) e contratos existentes em `contracts/schemas/`.

---

## 6. Fontes, Evidências e Limitações

- **Validação pós-patch `D9`–`D11` (aguardando confirmação cruzada T1):** consulte [`contracts/presentation-contract-freeze.md`](./presentation-contract-freeze.md) (`AWAITING_T1_CROSS_CONFIRMATION`, validado com `uv run --offline --with jsonschema` `4.26.0` e `AJV 8.20.0` `strict: true`, com manifesto SHA-256 atualizado).
- **Fontes e evidências:** [event-book-v1.schema.json](./event-book-v1.schema.json), [visual-op-v1.schema.json](./visual-op-v1.schema.json), [presentation-validation-report.md](./presentation-validation-report.md), [presentation-contract-freeze.md](./presentation-contract-freeze.md), `core-zero-t03-backoffice/apps/player/src/components/renderer/PresentationStage.tsx`, `core-zero-t04-payments/docs/architecture/credit-units-standardization.md` e `core-zero-research/7bet-reference/game-architecture/contracts/game-catalog-v1.md`.
- **Limitações:** `EventBook` operacional ao vivo depende de PR futura para projetar `model.Outcome -> EventBook`; até lá, o Terminal 3 deve consumir as 8 fixtures sintéticas estáticas e os contratos HTTP já ativos do `simservice` (`/v1/models`, `/v1/models/{id}/distribution`, `/v1/verify`).
