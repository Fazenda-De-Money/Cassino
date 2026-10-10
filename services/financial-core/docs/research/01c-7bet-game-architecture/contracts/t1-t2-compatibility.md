# Compatibilidade e Divergências `T1 <-> T2` (`game-catalog-v1` Congelado vs `EventBook v1`)

> **Escopo:** Mapeia a convergência final do contrato de catálogo T1 ([game-catalog-v1.schema.json](./game-catalog-v1.schema.json)) frente aos artefatos efetivos entregues pelo T2 em `core-zero-t02-game-engine/contracts/` (`event-book-v1.schema.json`, `visual-op-v1.schema.json`, `8` `presentation-fixtures/*.fixture.json`, `frontend-handoff.md`), **sem** editar nenhum arquivo do Terminal 2.

---

## 1. Mapeamento Congelado Campo-a-Campo (`8 / 8` Fixtures T2 Validadas)

| Dimensão | Catálogo T1 (`game-catalog-v1.schema.json`) | Contrato Efetivo T2 (`event-book-v1.schema.json` + Fixtures) | Status |
|---|---|---|---|
| **Identificador & Família** | `models[].model_id`, `models[].category` | `model.model_id`, `model.category` | **100% Alinhado** |
| **Versão Matemática** | `math_version` (`1.0.0`) + `model_version_tag` (`v1.0.0`) | `model.math_version` (`1.0.0`) + `model.model_version_tag` (`v1.0.0`) | **100% Alinhado** |
| **Versão Visual** | `models[].presentation_version` (`1.0.0`) | `model.presentation_version` (`1.0.0`) | **100% Alinhado** |
| **Digest Matemático** | `models[].spec_digest` (`^[0-9a-f]{64}$`) | `model.spec_digest` (`^[0-9a-f]{64}$`, igual a `go_python_test_vectors.json`) | **100% Alinhado** |
| **Perfil de Cena & Animação** | `render_hints.scene_profile`, `default_animation_key`, `reduced_motion_policy`, `max_duration_ms` (`150..5000`) | `presentation.scene_profile`, `motion_start.animation_key`, `playback.reduced_motion_policy`, `playback.max_duration_ms` | **100% Alinhado** |
| **Motor Gráfico & Fallback** | `graphics_metadata.renderer_kind` (`svg_dom\|pixi_webgl`), `fallback_renderer`, `asset_bundle_id`, `max_fps_options` | `presentation.renderer_kind`, `presentation.fallback_renderer`, `presentation.asset_bundle_id`, `presentation.max_fps_options` | **100% Alinhado** |
| **Moeda & Limites** | `currency: "FCRED"`, `currency_decimals: 2`, `rounding_policy: "HALF_EVEN"`, `stake_limits_minor_units` | `currency`, `currency_decimals`, `rounding_policy`, `authoritative_summary.stake_minor` | **100% Alinhado** |

---

## 2. Revisão Consolidada das Divergências (`D1`–`D8` + Residuais `D9`–`D11`)

| ID | Severidade | Situação no Congelamento `03A.1` | Ação / Encaminhamento |
|---|---|---|---|
| **`D1`** | **Resolvida** | T2 `03B` unificou `presentation.renderer_kind` (`svg_dom\|pixi_webgl`) e `presentation.scene_profile`; T1 convergiu em `graphics_metadata.renderer_kind` e `render_hints.scene_profile` | Convergência bidirecional concluída em `03A.1` |
| **`D2`** | **Resolvida** | T2 adotou ambos `math_version` (`"1.0.0"`) e `model_version_tag` (`"v1.0.0"`); T1 exige ambos + regra semântica `model_version_tag == "v" + math_version` | Convergência bidirecional concluída em `03A.1` |
| **`D3`** | **Residual (`T2`)** | `coinflip` e `slots_3x1` igualam `PaytableEntry.RuleID` == `highlight_outcome.rule_id`; `dice` (`WIN_EXACT`) e `roulette_eu` (`WIN_RED`) usam `Outcome.Label` no `EventBook` | Catálogo T1 aceita via `outcome_labels`; documentado para consistência futura do T2 |
| **`D4`** | **Resolvida** | T1 removeu prefixos sintéticos e endureceu `spec_digest` para `^[0-9a-f]{64}$` usando os `4` digests reais do T2 (`19d804a1...`, `b891f402...`, `6c78a05c...`, `7347f4ac...`) | Convergência concluída em `03A.1` |
| **`D5`** | **Resolvida** | T2 moveu `presentation_version: "1.0.0"` para `EventBook.model.presentation_version`, alinhando diretamente com `catalog.presentation_version` | Convergência concluída em `03A.1` |
| **`D6`** | **Residual menor** | T1 usa `contract_id: "game-catalog-v1"` + `schema_version: "1.0.0"`; T2 usa `schema_version: "event-book-v1"` (com `experimental_only`, `real_money_enabled`, `synthetic` alinhados) | Compatível por envelope; manter na revisão v2 |
| **`D7`** | **Resolvida** | `roulette_eu` cobre todos os `8` modos; `max_duration_ms` converge para `[150, 5000]`; `stake_limits` limitado a `100..100000000` | Convergência concluída em `03A.1` |
| **`D8`** | **Residual (`T2`)** | `go_python_test_vectors.json` e `ModeMetrics` no T2 ainda serializam `float64` nus (ex.: `"house_edge": 0.020000000000000018`) | T1 bloqueia bare floats por `additionalProperties: false`; T2 deve projetar `*_rational`/`*_ppm`/`*_e6` em implementação futura |
| **`D9`** | **Incompatibilidade (`T2`)** | `event-book-v1.schema.json:84,93` exige `aria_live_announcement` (singular, `boolean` permitindo `false`), enquanto catálogo T1 exige `aria_live_outcome_announcements: true` | **Encaminhada ao T2** (manter `aria-live` obrigatório `true`) |
| **`D10`** | **Incompatibilidade (`T2`)** | `event-book-v1.schema.json:126-129` e `visual-op-v1.schema.json:118-119,133-134` não limitam inteiros a `Number.MAX_SAFE_INTEGER` (`9007199254740991`) nem limitam `stake_minor` a `model.MaxStake` (`100000000`) | **Encaminhada ao T2** (risco de truncamento silencioso em `JSON.parse` JS) |
| **`D11`** | **Incompatibilidade (`T2`)** | `event-book-v1.schema.json:47-49,130` e `visual-op-v1.schema.json:135` permitem zeros à esquerda (`"01.00.0"`, `"00/100"`); `if` em `event-book-v1.schema.json:99-104` omite `"required": ["renderer_kind"]` | **Encaminhada ao T2** (endurecer regex e guarda do condicional) |
