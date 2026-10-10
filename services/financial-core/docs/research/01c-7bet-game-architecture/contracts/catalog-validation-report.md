# Relatório de Validação Formal do Contrato `game-catalog-v1` (`03A`)

> **Escopo:** Formaliza os critérios `V1`–`V6` em [game-catalog-v1.schema.json](./game-catalog-v1.schema.json) (`JSON Schema Draft 2020-12`) + [validate_catalog_schema.py](./catalog-fixtures/validate_catalog_schema.py), valida os `4` modelos existentes (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`) e documenta `5` fixtures positivas + `15` negativas e a compatibilidade cruzada com o T2.

---

## 1. Revisão Integral dos Critérios `V1`–`V6` (Schema vs Semântica)

| Critério | O que o JSON Schema (`Camada A`) Garante | O que a Validação Semântica (`Camada B`) Complementa |
|---|---|---|
| **`V1` — Escopo & Identidade** | `contract_id="game-catalog-v1"`, `schema_version="1.0.0"`, `experimental_only=true`, `real_money_enabled=false`, `currency="FCRED"`, `model_id` e `category` em enums fechados dos `4` modelos | Unicidade de `(model_id, math_version)` dentro de `models[]` |
| **`V2` — Versionamento Desacoplado** | `math_version` (`^vX.Y.Z`), `presentation_version` (`^X.Y.Z`), `if/then/else` sobre `synthetic` travando `spec_digest` (`^[0-9a-f]{64}$` quando `false`) | Separação verificada contra `computeSpecDigest` (`internal/model/model.go:146-163`): campos editoriais, `availability`, `graphics_metadata` e `accessibility` ficam fora do hash |
| **`V3` — Unidades & Zero Bare Floats** | `additionalProperties: false` bloqueia qualquer campo `"rtp"`/`float` sem unidade; regex de frações; faixas `0..1_000_000` (`*_ppm`) e `0..10_000` (`rtp_bps`); `paytable_scope` condicional (`"1/1"` vs `null`) | Irredutibilidade (`gcd(num, den) == 1`, `den > 0`); `rtp_rational + house_edge_rational == 1`; `rtp_ppm + house_edge_ppm == 1_000_000`; arredondamento exato `HALF_EVEN` de `*_ppm`, `rtp_bps`, `variance_e6` e `std_dev_e6`; partição `sum(possible_outcomes) == 1` |
| **`V4` — Disponibilidade & Limites** | `catalog_status` fechado (`ACTIVE\|MAINTENANCE\|DEPRECATED`), condicional exigindo `deprecated_reason` se `DEPRECATED`, `stake_limits_minor_units` múltiplos inteiros de `100` (`<= 100_000_000`) | Coerência `min <= max` e `min % step == 0` |
| **`V5` — Acessibilidade & Fallback** | `min_touch_target_px >= 44`, `prefers_reduced_motion_supported=true`, `keyboard_operable=true`, `aria_live_outcome_announcements=true`, `audio_required=false`; se `rendering_engine="pixi_webgl"`, exige `fallback_engine="svg_dom"` | Coerência entre `render_hints.renderer_kind` (domínio T2) e `graphics_metadata.rendering_engine` (tecnologia T3) |
| **`V6` — Segurança de Fronteira** | `param_schema.allow_unknown_keys=false`; bloqueio por `not.enum` de chaves operacionais/financeiras (`player_id`, `balance`, `stake`, `server_seed`, `rtp_override`, `force_win`, etc.) | Cobertura completa de modos: `default_mode` e todo `mode` em `param_schema.fields[].enum` existem em `modes_stats[]` |

---

## 2. Unidades Numéricas, Versionamento e Campos Obrigatórios

- **Unidades numéricas (`Zero Bare Floats`):** toda proporção parte de `*_rational` (`"num/den"` irredutível) e é espelhada em inteiros `int64` escalados (`*_ppm` em `10^-6`, `rtp_bps` em `10^-4`, `variance_e6` e `std_dev_e6` em `10^6`) sob política `HALF_EVEN`. Limites financeiros usam `minor_units` inteiras (`100` = `1,00 FCRED`).
- **Versionamento duplo:** `math_version` (`"v1.0.0"`, compatível com `Registry.GetPinned` do T2) evolui apenas quando mudam espaço amostral, paytable ou regras matemáticas (`spec_digest`); `presentation_version` (`"1.0.0"`, ligada a `renderer_hints_version`) evolui livremente para UX, PixiJS/SVG e acessibilidade.
- **Campos obrigatórios por entrada de modelo:** `model_id`, `category`, `name`, `description`, `math_version`, `spec_digest`, `presentation_version`, `availability`, `render_hints`, `graphics_metadata`, `param_schema`, `documented_distributions`, `accessibility`.

---

## 3. Resultados Executados (`Draft 2020-12` + Semântica + T2 Cross-Check)

Comando executado: `uvx --from jsonschema python contracts/catalog-fixtures/validate_catalog_schema.py`

### 3.1 Meta-Schema e Fixtures Positivas (`5 / 5 PASS`)

| Alvo Testado | Camada A (`JSON_SCHEMA`) | Camada B (`SEMANTIC_V3`) | Resultado |
|---|---|---|---|
| `game-catalog-v1.schema.json` (`check_schema`) | `OK` | — | `META_SCHEMA_CHECK: OK` |
| `valid/coinflip.valid.json` (`1` modelo, `2` regras) | `PASS` | `PASS` | `OK` |
| `valid/dice.valid.json` (`4` modos) | `PASS` | `PASS` | `OK` |
| `valid/roulette_eu.valid.json` (`8` modos completos) | `PASS` | `PASS` | `OK` |
| `valid/slots_3x1.valid.json` (`8` regras, `32768`) | `PASS` | `PASS` | `OK` |
| `valid/catalog-all-4-models.valid.json` (`4` modelos) | `PASS` | `PASS` | `OK` |

### 3.2 Fixtures Negativas (`15 / 15 REJECTED`)

| Fixture Negativa | Regra | Camada de Rejeição | Motivo Verificado |
|---|---|---|---|
| `v1-real-money-true.invalid.json` | `V1` | `JSON_SCHEMA` | `real_money_enabled: False was expected` |
| `v1-commercial-category.invalid.json` | `V1` | `JSON_SCHEMA` | `category: 'video_slot' is not one of ['coinflip', 'dice', 'roulette', 'slots']` |
| `v2-math-version-missing-v-prefix.invalid.json` | `V2` | `JSON_SCHEMA` | `math_version: '1.0.0' does not match '^v...'` |
| `v2-synthetic-digest-when-live.invalid.json` | `V2` | `JSON_SCHEMA` | `spec_digest: 'synthetic-spec-digest-coinflip-v1' does not match '^[0-9a-f]{64}$'` |
| `v3-bare-rtp-float.invalid.json` | `V3` | `JSON_SCHEMA` | `modes_stats.0: Additional properties are not allowed ('rtp'...)` |
| `v3-non-irreducible-rational.invalid.json` | `V3` | `SEMANTIC_V3` | `fracao nao irredutivel ('98/100')` |
| `v3-ppm-sum-mismatch.invalid.json` | `V3` | `SEMANTIC_V3` | `rtp_ppm + house_edge_ppm != 1_000_000` |
| `v3-partition-sum-mismatch.invalid.json` | `V3` | `SEMANTIC_V3` | `soma de particao 3/4 != 1 em coinflip` |
| `v4-deprecated-without-reason.invalid.json` | `V4` | `JSON_SCHEMA` | `deprecated_reason: None is not of type 'string'` |
| `v4-stake-step-not-multiple-100.invalid.json` | `V4` | `JSON_SCHEMA` | `step: 50 is less than the minimum of 100` |
| `v5-touch-target-under-44px.invalid.json` | `V5` | `JSON_SCHEMA` | `min_touch_target_px: 32 is less than the minimum of 44` |
| `v5-webgl-without-fallback.invalid.json` | `V5` | `JSON_SCHEMA` | `fallback_engine: None is not one of ['svg_dom']` |
| `v6-allow-unknown-keys-true.invalid.json` | `V6` | `JSON_SCHEMA` | `allow_unknown_keys: False was expected` |
| `v6-forbidden-operational-param.invalid.json` | `V6` | `JSON_SCHEMA` | `fields.2.name: 'rtp_override' should not be valid` |
| `t2-renderer-kind-collision.invalid.json` | `D1/T2` | `JSON_SCHEMA` | `render_hints.renderer_kind: 'pixi_webgl' is not one of ['coin_toss', ...]` |

- **Paridade T1 <-> T2 (`4 / 4 PASS`):** detalhes e resolução das divergências `D1`–`D8` documentados em [t1-t2-compatibility.md](./t1-t2-compatibility.md).
