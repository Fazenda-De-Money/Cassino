# Relatório de Validação Formal do Contrato `game-catalog-v1` (`03A.1 Freeze`)

> **Escopo:** Registra a validação estrutural (`Camada A — JSON Schema Draft 2020-12`) e semântica (`Camada B — Invariantes Racionais, Versão Cruzada e Limite Seguro JS`) sobre [game-catalog-v1.schema.json](./game-catalog-v1.schema.json), `5` fixtures positivas, `17` fixtures negativas e as `8` fixtures efetivas do Terminal 2.

---

## 1. Fronteira Estrutural vs Semântica (`V1`–`V6`)

| Critério | Camada A — Estrutural (`Draft 2020-12`) | Camada B — Semântica (`validate_catalog_schema.py`) |
|---|---|---|
| **`V1` — Escopo & Identidade** | `contract_id`, `schema_version`, `experimental_only=true`, `real_money_enabled=false`, `currency="FCRED"`, `model_id` e `category` fechados nos `4` modelos | Unicidade de `(model_id, math_version)` |
| **`V2` — Versão & Digest** | `math_version` (`X.Y.Z`), `model_version_tag` (`vX.Y.Z`), `presentation_version` (`X.Y.Z`), `spec_digest` (`^[0-9a-f]{64}$`) | Paridade estrita `model_version_tag == "v" + math_version`; escopo imutável de `computeSpecDigest` |
| **`V3` — Numérico Go/Py/JS** | `additionalProperties: false` bloqueia bare floats; regex `"num/den"`; tetos `0..1_000_000` (`*_ppm`), `0..10_000` (`rtp_bps`), e `<= 9007199254740991` (`Number.MAX_SAFE_INTEGER`) | Irredutibilidade (`gcd == 1`), `rtp + house_edge == 1`, `HALF_EVEN` exato em `*_ppm`/`rtp_bps`/`*_e6`, partição `1/1` e varredura recursiva `abs(int) <= 2^53 - 1` |
| **`V4` — Disponibilidade** | `catalog_status`, `deprecated_reason` obrigatório se `DEPRECATED`, `stake_limits_minor_units` `100..100000000` (`multipleOf: 100`) | Coerência `min <= max` e `min % step == 0` |
| **`V5` — A11y & Fallback** | `min_touch_target_px >= 44`, `prefers_reduced_motion_supported=true`, `audio_required=false`, `pixi_webgl => fallback_renderer == "svg_dom"` | Paridade entre `render_hints.scene_profile` e `graphics_metadata.renderer_kind` / `fallback_renderer` no T2 |
| **`V6` — Fronteira Segura** | `allow_unknown_keys=false`; bloqueio de parâmetros operacionais (`player_id`, `server_seed`, `rtp_override`, etc.) | Todo modo em `param_schema.fields[name=mode].enum` e `default_mode` presentes em `modes_stats[]` |

---

## 2. Resultados Executados (`5/5` Positivas · `17/17` Negativas · `8/8` Fixtures T2)

Comando: `uvx --from jsonschema python contracts/catalog-fixtures/validate_catalog_schema.py`

1. **Meta-schemas Draft 2020-12:** `META_SCHEMA_CHECK: OK` (`game-catalog-v1.schema.json`) e `T2_META_SCHEMAS: OK` (`event-book-v1.schema.json` + `visual-op-v1.schema.json`).
2. **Fixtures positivas do catálogo (`5 / 5 PASS`):** `coinflip.valid.json`, `dice.valid.json`, `roulette_eu.valid.json` (`8` modos), `slots_3x1.valid.json` (`8` regras), `catalog-all-4-models.valid.json`.
3. **Fixtures negativas do catálogo (`17 / 17 REJECTED`):**
   - `13` rejeitadas pela **Camada A (`JSON_SCHEMA`)**: `v1-real-money-true`, `v1-commercial-category`, `v2-math-version-missing-v-prefix`, `v2-synthetic-digest-when-live`, `v3-bare-rtp-float`, `v3-int64-exceeds-js-safe-integer`, `v4-deprecated-without-reason`, `v4-stake-step-not-multiple-100`, `v5-touch-target-under-44px`, `v5-webgl-without-fallback`, `v6-allow-unknown-keys-true`, `v6-forbidden-operational-param`, `t2-renderer-kind-collision`.
   - `4` rejeitadas pela **Camada B (`SEMANTIC`)**: `v2-version-tag-mismatch` (`v2.0.0 != v1.0.0`), `v3-non-irreducible-rational` (`98/100`), `v3-ppm-sum-mismatch` (`990000 != 1_000_000`), `v3-partition-sum-mismatch` (`3/4 != 1`).
4. **Validação cruzada das `8` fixtures reais do Terminal 2 (`8 / 8 T2_FIXTURE_CROSS_PASS`):** todos os pares `win`/`loss` de `coinflip`, `dice`, `roulette_eu` e `slots_3x1` passaram contra o schema T2 e igualaram `model_id`, `math_version`, `model_version_tag`, `presentation_version`, `spec_digest`, `scene_profile`, `renderer_kind`, `fallback_renderer`, `asset_bundle_id`, `animation_key`, `max_duration_ms`, `stake_minor` e limites `JS_MAX_SAFE_INTEGER`.
5. **Documentação consolidada de congelamento, hashes SHA-256 e encaminhamento ao T2:** ver [catalog-contract-freeze.md](./catalog-contract-freeze.md).
