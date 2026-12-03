# Compatibilidade e Divergências `T1 <-> T2` (`game-catalog-v1` vs `10-visual-event-contract`)

> **Escopo:** Compara o contrato de catálogo formalizado pelo Terminal 1 ([game-catalog-v1.schema.json](./game-catalog-v1.schema.json)) com o contrato visual produzido pelo Terminal 2 ([10-visual-event-contract.md](../../../game-mechanics/10-visual-event-contract.md)) e o código vivo de `core-zero-t02-game-engine/internal/{model,mathsdk,view}/`, **sem** modificar arquivos do T2 ou endpoints operacionais.

---

## 1. Mapeamento de Compatibilidade Campo-a-Campo

| Dimensão | Campo em `game-catalog-v1.schema.json` (T1) | Campo Equivalente no Contrato/Código T2 | Regra de Compatibilidade |
|---|---|---|---|
| **Identificador** | `models[].model_id` | `EventBook.model.model_id` / `PublicModelView.model_id` | Enum fechado idêntico: `["coinflip", "dice", "roulette_eu", "slots_3x1"]` |
| **Versão Matemática** | `models[].math_version` (`^vX.Y.Z`) | `EventBook.model.model_version` / `Registry.GetPinned` (`v1.0.0`) | Igualdade estrita com prefixo `"v"` obrigatório |
| **Versão Visual** | `models[].presentation_version` (`X.Y.Z`) | `ops[stage_prepare].renderer_hints_version` (especificado em T2, ausente nos exemplos) | Vincula versão visual do catálogo ao `stage_prepare` sem afetar `spec_digest` |
| **Digest Matemático** | `models[].spec_digest` | `computeSpecDigest` (`internal/model/model.go:146-163`) / `EventBook.model.spec_digest` | Hex SHA-256 (`^[0-9a-f]{64}$`) em `synthetic=false`; aceita `synthetic-spec-digest-*` quando `synthetic=true` |
| **Arquétipo Visual** | `models[].render_hints.renderer_kind` | `EventBook.model.renderer_kind` / `RenderHints.RendererKind` (`contract.go:289-306`) | Enum idêntico: `["coin_toss", "dice_d6", "european_roulette", "slots_3x1"]` |
| **Animação & A11y** | `render_hints.default_animation_key`, `reduced_motion_policy`, `max_duration_ms` | `motion_start.animation_key`, `playback.reduced_motion_policy` (`"skip_motion_to_reveal"`), `playback.max_duration_ms` | Mesmas chaves e limites; fallback gráfico isolado em `graphics_metadata.rendering_engine` |
| **Moeda & Limites** | `currency: "FCRED"`, `stake_limits_minor_units` (`min>=100, step%100==0`) | `model.Currency` (`"FCRED"`), `ValidateStake` (`model.go:118-123`) | Unidades menores inteiras compatíveis (`100` minor units = `1,00 FCRED`) |

---

## 2. Divergências Identificadas e Resolvidas (`D1`–`D8`)

| ID | Severidade | Divergência Observada (`DIRECTLY_OBSERVED`) | Origem T1 (`02A`) vs T2 | Resolução Aplicada no `Schema v1` e Ação T2 |
|---|---|---|---|---|
| **`D1`** | **Crítica** | Colisão semântica no nome `renderer_kind` | T1 `02A` usou `graphics_metadata.renderer_kind` (`svg_dom`/`pixi_webgl`); T2 (`10-visual-event-contract.md:16,61`) usa `renderer_kind` para domínio (`coin_toss`, `dice_d6`, `european_roulette`, `slots_3x1`) | **Resolvido no schema:** `render_hints.renderer_kind` segue T2; motor gráfico movido para `graphics_metadata.rendering_engine` + `fallback_engine` |
| **`D2`** | **Alta** | Prefixo `"v"` em versão matemática | T1 `02A` usou `"1.0.0"`; T2 (`internal/model/*.go`, `versioning.go:56` `GetPinned`, `10-visual-event-contract.md:58`) exige `"v1.0.0"` | **Resolvido no schema:** regex `^v(0\|[1-9]\d*)\.(0\|[1-9]\d*)\.(0\|[1-9]\d*)$` em `math_version` |
| **`D3`** | **Alta** | Rótulo de `rule_id` vs `Outcome.Label` em `dice` e `roulette_eu` | T2 `PaytableEntry.RuleID` usa `EXACT`/`EVEN_MONEY`/`DOZEN`; `EventBook.highlight_outcome.rule_id` e `Outcome.Label` usam `WIN_EXACT`/`WIN_RED` (`10-visual-event-contract.md:182,261`) | **Resolvido no schema:** adicionado array opcional `outcome_labels` em `possible_outcomes[]` ligando `EVEN_MONEY` -> `["WIN_RED","WIN_BLACK","WIN_EVEN","WIN_ODD"]` |
| **`D4`** | **Média** | Padrão de `spec_digest` sintético vs real | T1 `02A` usou `sha256:synthetic-...`; T2 doc usou `synthetic-spec-digest-...`; `computeSpecDigest` (`model.go:161-162`) gera `64` hex chars sem prefixo | **Resolvido no schema:** regra condicional `if/then/else` em `synthetic` exige 64-hex quando `synthetic=false` e aceita `synthetic-spec-digest-*` quando `true` |
| **`D5`** | **Média** | Vínculo `presentation_version` vs `renderer_hints_version` | T1 exige `presentation_version`; T2 cita `renderer_hints_version` na linha `27` de `10-visual-event-contract.md` mas omite nos `4` exemplos JSON | Schema mantém `presentation_version`; **recomendação T2:** popular `renderer_hints_version` em `stage_prepare` espelhando `presentation_version` |
| **`D6`** | **Média** | Campos de segurança de envelope | T1 `02A` não exigia `experimental_only` nem `synthetic`; T2 (`10-visual-event-contract.md:11-14`) e T3 (`t02-contracts.ts:87-91`) exigem ambos | **Resolvido no schema:** raiz exige `contract_id`, `schema_version: "1.0.0"`, `experimental_only: true`, `real_money_enabled: false`, `synthetic`, `currency: "FCRED"` |
| **`D7`** | **Média** | Cobertura completa de modos em `roulette_eu` | Exemplo `02A` listava apenas `3` dos `8` modos em `modes_stats` | **Resolvido nas fixtures e validador:** `roulette_eu.valid.json` cobre os `8` modos (`STRAIGHT`, `RED`, `BLACK`, `EVEN`, `ODD`, `DOZEN_1..3`) e validador bloqueia enum incompleto |
| **`D8`** | **Média** | `float64` nus em `ModeMetrics` no T2 | T2 (`internal/mathsdk/contract.go:33-42`) serializa `theoretical_rtp`, `house_edge`, `variance`, `std_dev` sem sufixo de unidade | **Resolvido no schema:** `additionalProperties: false` rejeita floats sem unidade (`rtp`, `theoretical_rtp`, etc.); T2 precisa apenas projetar `*_rational` + `*_ppm`/`*_e6` ao expor catálogo v1 |

---

## 3. Verificação Cruzada Automatizada (`T1 <-> T2`)

Executada por [validate_catalog_schema.py](./catalog-fixtures/validate_catalog_schema.py) contra os `4` payloads JSON sintéticos embutidos em [10-visual-event-contract.md](../../../game-mechanics/10-visual-event-contract.md):

- `CROSS_T1_T2_PASS coinflip (v1.0.0 / coin_toss)` — paridade exata de `currency`, `math_version`, `renderer_kind`, `animation_key`, `reduced_motion_policy`, `max_duration_ms` e `mode`.
- `CROSS_T1_T2_PASS dice (v1.0.0 / dice_d6)` — paridade exata confirmada.
- `CROSS_T1_T2_PASS roulette_eu (v1.0.0 / european_roulette)` — paridade exata confirmada.
- `CROSS_T1_T2_PASS slots_3x1 (v1.0.0 / slots_3x1)` — paridade exata confirmada.
