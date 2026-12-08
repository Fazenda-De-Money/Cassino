# Especificação Conceitual: `game-catalog-v1.md`

> **Status:** `CONCEPTUAL_SPECIFICATION_ONLY` (`INVESTIGATION 02A`, Terminal 1) · **Moeda:** `FCRED` (créditos fictícios, `REAL_MONEY_ENABLED = FALSE`) · **Escopo:** apenas os `4` modelos educacionais `dice`, `coinflip`, `roulette_eu` e `slots_3x1`. Não cria endpoints nem modifica o Financial Core.

---

## 1. Princípios e Classificação de Evidências

- **Independência matemática (`DIRECTLY_OBSERVED` em T2):** `internal/mathsdk/contract.go` mistura `RenderHints` no `ModelSpec` e usa `float64` em `ModeMetrics`; este contrato separa apresentação, disponibilidade e acessibilidade sem alterar a matemática.
- **Unidades explícitas (`DIRECTLY_OBSERVED` na `7bet.lt`):** `/api/games/all` mistura escala `0.6495` (`[0..1]`) e `99.67` (`[0..100]`) com `194` nulos. No `CORE_ZERO`, **todo valor estatístico tem unidade explícita no nome do campo e fonte racional exata**.
- **Alinhamento ao Player T3 (`DIRECTLY_OBSERVED`):** `apps/player` usa `pixi.js ^8.23.0` (`PixiSlotsCanvas`, `PixiRouletteCanvas`), SVG/DOM (`CoinFlipRenderer`, `DiceRenderer`), fallback `onFallbackToSvg` em `webglcontextlost`, `reducedMotion` e controles `>= 44px` (`min-h-11`).
- **Separação conceitual (`OPEN_SOURCE_REFERENCE`):** `open-rgs` (`7e932ff`) separa manifest/math (`Blind Math`) de cliente/carteira; `math-sdk` (`141b4e8`) isola distribuição estatística da camada visual.
- **Hipótese de evolução (`TECHNICAL_HYPOTHESIS`):** manter `presentation_version` e blocos editoriais fora do cálculo do `spec_digest` permite evoluir UX/a11y no T3 sem quebrar `Registry.GetPinned` no T2.

---

## 2. Separação Arquitetural das 10 Dimensões

```mermaid
flowchart TB
    CAT["Entrada no Catálogo (game-catalog-v1)"]
    CAT --> ID["Identidade & Editorial<br/>model_id · category · name · description"]
    CAT --> MATH["Núcleo Matemático Imutável (T2)<br/>math_version · spec_digest · documented_distributions"]
    CAT --> OPS["Disponibilidade & Limites<br/>availability · stake_limits (FCRED minor_units)"]
    CAT --> UI["Apresentação & A11y (T3)<br/>presentation_version · graphics_metadata · accessibility"]
```

| # | Dimensão Obrigatória | Campos Canônicos | Entra no `spec_digest`? | Dono Primário | Pode Mudar Sem Nova `math_version`? |
|---:|---|---|---|---|---|
| 1 | **Identificador do modelo** | `model_id` (slug imutável) | **Sim** | T2 (Math Registry) | Não |
| 2 | **Categoria** | `category` (`dice \| coinflip \| roulette \| slots`) | Não (taxonomia de catálogo) | T1/T3 Catálogo | Sim (compatível) |
| 3 | **Nome** | `name` (rótulo legível) | Não | Editorial / T3 | Sim |
| 4 | **Descrição** | `description` (explicação didática) | Não | Editorial / T3 | Sim |
| 5 | **Versão matemática** | `math_version` + `spec_digest` | **Sim** (âncora) | T2 (Math Engine) | — (define a versão math) |
| 6 | **Versão de apresentação** | `presentation_version` (`semver`) | **Não** | T3 (Player UI) | **Sim** (evolução visual independente) |
| 7 | **Disponibilidade** | `availability` (`catalog_status`, `educational_demo_enabled`, `live_simulation_enabled`, `visibility`, `deprecated_reason`) | **Não** | Control Plane / T3 | **Sim** |
| 8 | **Metadados gráficos** | `graphics_metadata` (`renderer_kind`, `fallback_renderer`, `asset_bundle_id`, `max_fps_options`, `dpr_cap`, `aspect_ratio`, `visual_tokens`) | **Não** | T3 (Renderer) | **Sim** (acompanha `presentation_version`) |
| 9 | **Distribuições documentadas** | `documented_distributions` (`outcome_space_size`, `paytable_scope`, `possible_outcomes`, `modes_stats` em racional + ppm/bps/e6) | **Sim** (regras/probabilidades) | T2 (Math SDK) | Não |
| 10 | **Recursos de acessibilidade** | `accessibility` (`min_touch_target_px`, `prefers_reduced_motion_supported`, `non_webgl_fallback`, `keyboard_operable`, `aria_live_outcome_announcements`, `high_contrast_compatible`, `color_only_meaning_avoided`, `audio_required`) | **Não** | T3 (Player UI) | **Sim** |

---

## 3. Inconsistência Numérica e Padrão de Unidades Explícitas

### 3.1 Diagnóstico do Problema
- Na `7bet.lt`, `rtp` varia em `2` ordens de grandeza (`0.6495` a `99.67`) no mesmo campo JSON e é nulo em `194` jogos.
- No T2 atual (`ModeAnalytics` / `ModeMetrics`), `theoretical_rtp`, `house_edge`, `variance`, `std_dev` e `hit_frequency` usam `float64` sem sufixo de escala e perdem representação exata de `36/37` (`roulette_eu`) ou `125597/131072` (`slots_3x1`).

### 3.2 Convenção Normativa ("Zero Bare Floats")
1. **Fonte de verdade racional (`*_rational`):** strings irredutíveis `"num/den"` (`den > 0`, `gcd(num, den) = 1`), como `"36/37"` ou `"125597/131072"`.
2. **Proporções adimensionais em PPM (`*_ppm`, `int64`, base `1_000_000 = 100%`):** `rtp_ppm`, `house_edge_ppm`, `hit_frequency_ppm`. Ex.: `972973` = `97,2973%`.
3. **Atalho de exibição em BPS (`rtp_bps`, `int64`, base `10_000 = 100%`):** campo derivado **apenas para exibição tabular**, sempre arredondado de `rtp_rational` por `HALF_EVEN`. Ex.: `36/37 -> 9730` bps (`97,30%`).
4. **Momentos escalados em `10^6` (`*_e6`, `int64`):** `variance_e6` (unidade² × `10^6`) e `std_dev_e6` (unidade × `10^6`), evitando erros binários IEEE-754 em comparações contratuais.
5. **Apostas em `minor_units` (`int64`):** `currency: "FCRED"`, `currency_decimals: 2` (`100` = `1.00 FCRED`).
6. **Regra de arredondamento:** `rounding_policy: "HALF_EVEN"` explícito no envelope do catálogo.

---

## 4. Exemplos JSON Sintéticos (4 Modelos Existentes)

> **Aviso de sinteticidade:** os valores matemáticos abaixo derivam das frações exatas de `internal/model/*.go` no T2; os hashes `spec_digest` com prefixo `sha256:synthetic-` são marcadores sintéticos ilustrativos deste documento conceitual.

```json
{
  "schema_version": "game-catalog-v1",
  "real_money_enabled": false,
  "currency": "FCRED",
  "currency_decimals": 2,
  "rounding_policy": "HALF_EVEN",
  "generated_at_utc": "2026-12-03T23:25:00Z",
  "models": [
    {
      "model_id": "coinflip",
      "category": "coinflip",
      "name": "Cara ou Coroa Experimental",
      "description": "Sorteio uniforme binário entre CARA e COROA com multiplicador 1.96x para estudo de Bernoulli p = 1/2.",
      "math_version": "1.0.0",
      "spec_digest": "sha256:synthetic-coinflip-v1-0-0",
      "presentation_version": "1.0.0",
      "availability": {
        "catalog_status": "ACTIVE",
        "educational_demo_enabled": true,
        "live_simulation_enabled": true,
        "visibility": "PUBLIC_LAB",
        "deprecated_reason": null,
        "stake_limits_minor_units": { "min": 100, "max": 100000, "step": 100 }
      },
      "graphics_metadata": {
        "renderer_kind": "svg_dom",
        "fallback_renderer": "text_summary",
        "asset_bundle_id": "core-zero-coin-svg-v1",
        "max_fps_options": [30, 60],
        "dpr_cap": 2,
        "aspect_ratio": "16:9",
        "visual_tokens": { "faces": ["CARA", "COROA"] }
      },
      "param_schema": {
        "allow_unknown_keys": false,
        "fields": [
          { "name": "mode", "type": "string", "required": false, "enum": ["STANDARD"] },
          { "name": "choice", "type": "string", "required": true, "enum": ["CARA", "COROA"] }
        ]
      },
      "documented_distributions": {
        "family": "DISCRETE_UNIFORM_BERNOULLI",
        "summary": "Uniforme discreta em {CARA, COROA}; p = 1/2 por face.",
        "outcome_space_size": 2,
        "atom_probability_rational": "1/2",
        "paytable_scope": "FULL_SPACE_PARTITION",
        "paytable_sum_rational": "1/1",
        "default_mode": "STANDARD",
        "possible_outcomes": [
          { "rule_id": "WIN_MATCH", "probability_rational": "1/2", "multiplier_num": 196, "multiplier_den": 100 },
          { "rule_id": "LOSS", "probability_rational": "1/2", "multiplier_num": 0, "multiplier_den": 100 }
        ],
        "modes_stats": [
          {
            "mode": "STANDARD",
            "rtp_rational": "49/50", "rtp_ppm": 980000, "rtp_bps": 9800,
            "house_edge_rational": "1/50", "house_edge_ppm": 20000,
            "hit_frequency_rational": "1/2", "hit_frequency_ppm": 500000,
            "variance_rational": "2401/2500", "variance_e6": 960400, "std_dev_e6": 980000
          }
        ]
      },
      "accessibility": {
        "min_touch_target_px": 44,
        "prefers_reduced_motion_supported": true,
        "non_webgl_fallback": "svg_dom",
        "keyboard_operable": true,
        "aria_live_outcome_announcements": true,
        "high_contrast_compatible": true,
        "color_only_meaning_avoided": true,
        "audio_required": false
      }
    },
    {
      "model_id": "dice",
      "category": "dice",
      "name": "Dado Experimental D6",
      "description": "Lançamento uniforme discreto de dado de 6 faces (1..6) com 4 modos de aposta e RTP racional exato 24/25.",
      "math_version": "1.0.0",
      "spec_digest": "sha256:synthetic-dice-v1-0-0",
      "presentation_version": "1.0.0",
      "availability": {
        "catalog_status": "ACTIVE",
        "educational_demo_enabled": true,
        "live_simulation_enabled": true,
        "visibility": "PUBLIC_LAB",
        "deprecated_reason": null,
        "stake_limits_minor_units": { "min": 100, "max": 100000, "step": 100 }
      },
      "graphics_metadata": {
        "renderer_kind": "svg_dom",
        "fallback_renderer": "text_summary",
        "asset_bundle_id": "core-zero-dice-svg-v1",
        "max_fps_options": [30, 60],
        "dpr_cap": 2,
        "aspect_ratio": "16:9",
        "visual_tokens": { "sides": 6 }
      },
      "param_schema": {
        "allow_unknown_keys": false,
        "fields": [
          { "name": "mode", "type": "string", "required": true, "enum": ["EXACT", "HIGH", "LOW", "OVER_4"] },
          { "name": "target", "type": "integer", "required": false, "required_for": ["EXACT"], "min_int": 1, "max_int": 6 }
        ]
      },
      "documented_distributions": {
        "family": "DISCRETE_UNIFORM",
        "summary": "Uniforme discreta em {1..6}; p = 1/6 por face.",
        "outcome_space_size": 6,
        "atom_probability_rational": "1/6",
        "paytable_scope": "PER_MODE_WIN_RULES",
        "paytable_sum_rational": null,
        "default_mode": "EXACT",
        "possible_outcomes": [
          { "rule_id": "EXACT", "probability_rational": "1/6", "multiplier_num": 576, "multiplier_den": 100 },
          { "rule_id": "HIGH", "probability_rational": "1/2", "multiplier_num": 192, "multiplier_den": 100 },
          { "rule_id": "LOW", "probability_rational": "1/2", "multiplier_num": 192, "multiplier_den": 100 },
          { "rule_id": "OVER_4", "probability_rational": "1/3", "multiplier_num": 288, "multiplier_den": 100 }
        ],
        "modes_stats": [
          {
            "mode": "EXACT",
            "rtp_rational": "24/25", "rtp_ppm": 960000, "rtp_bps": 9600,
            "house_edge_rational": "1/25", "house_edge_ppm": 40000,
            "hit_frequency_rational": "1/6", "hit_frequency_ppm": 166667,
            "variance_rational": "576/125", "variance_e6": 4608000, "std_dev_e6": 2146625
          },
          {
            "mode": "HIGH",
            "rtp_rational": "24/25", "rtp_ppm": 960000, "rtp_bps": 9600,
            "house_edge_rational": "1/25", "house_edge_ppm": 40000,
            "hit_frequency_rational": "1/2", "hit_frequency_ppm": 500000,
            "variance_rational": "576/625", "variance_e6": 921600, "std_dev_e6": 960000
          },
          {
            "mode": "LOW",
            "rtp_rational": "24/25", "rtp_ppm": 960000, "rtp_bps": 9600,
            "house_edge_rational": "1/25", "house_edge_ppm": 40000,
            "hit_frequency_rational": "1/2", "hit_frequency_ppm": 500000,
            "variance_rational": "576/625", "variance_e6": 921600, "std_dev_e6": 960000
          },
          {
            "mode": "OVER_4",
            "rtp_rational": "24/25", "rtp_ppm": 960000, "rtp_bps": 9600,
            "house_edge_rational": "1/25", "house_edge_ppm": 40000,
            "hit_frequency_rational": "1/3", "hit_frequency_ppm": 333333,
            "variance_rational": "1152/625", "variance_e6": 1843200, "std_dev_e6": 1357645
          }
        ]
      },
      "accessibility": {
        "min_touch_target_px": 44,
        "prefers_reduced_motion_supported": true,
        "non_webgl_fallback": "svg_dom",
        "keyboard_operable": true,
        "aria_live_outcome_announcements": true,
        "high_contrast_compatible": true,
        "color_only_meaning_avoided": true,
        "audio_required": false
      }
    },
    {
      "model_id": "roulette_eu",
      "category": "roulette",
      "name": "Roleta Europeia Experimental",
      "description": "Roleta single-zero uniforme em 37 casas (0..36) com RTP exato 36/37 e contraste explícito de risco por modo.",
      "math_version": "1.0.0",
      "spec_digest": "sha256:synthetic-roulette-eu-v1-0-0",
      "presentation_version": "1.0.0",
      "availability": {
        "catalog_status": "ACTIVE",
        "educational_demo_enabled": true,
        "live_simulation_enabled": true,
        "visibility": "PUBLIC_LAB",
        "deprecated_reason": null,
        "stake_limits_minor_units": { "min": 100, "max": 100000, "step": 100 }
      },
      "graphics_metadata": {
        "renderer_kind": "pixi_webgl",
        "fallback_renderer": "svg_dom",
        "asset_bundle_id": "core-zero-roulette-pixi-v1",
        "max_fps_options": [30, 60],
        "dpr_cap": 2,
        "aspect_ratio": "1:1",
        "visual_tokens": { "pockets": 37, "colors": ["GREEN", "RED", "BLACK"] }
      },
      "param_schema": {
        "allow_unknown_keys": false,
        "fields": [
          { "name": "mode", "type": "string", "required": true, "enum": ["STRAIGHT", "RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3"] },
          { "name": "number", "type": "integer", "required": false, "required_for": ["STRAIGHT"], "min_int": 0, "max_int": 36 }
        ]
      },
      "documented_distributions": {
        "family": "DISCRETE_UNIFORM",
        "summary": "Uniforme discreta em {0..36} (18 RED, 18 BLACK, 1 GREEN).",
        "outcome_space_size": 37,
        "atom_probability_rational": "1/37",
        "paytable_scope": "PER_MODE_WIN_RULES",
        "paytable_sum_rational": null,
        "default_mode": "STRAIGHT",
        "possible_outcomes": [
          { "rule_id": "STRAIGHT", "probability_rational": "1/37", "multiplier_num": 3600, "multiplier_den": 100 },
          { "rule_id": "EVEN_MONEY", "probability_rational": "18/37", "multiplier_num": 200, "multiplier_den": 100 },
          { "rule_id": "DOZEN", "probability_rational": "12/37", "multiplier_num": 300, "multiplier_den": 100 }
        ],
        "modes_stats": [
          {
            "mode": "STRAIGHT",
            "rtp_rational": "36/37", "rtp_ppm": 972973, "rtp_bps": 9730,
            "house_edge_rational": "1/37", "house_edge_ppm": 27027,
            "hit_frequency_rational": "1/37", "hit_frequency_ppm": 27027,
            "variance_rational": "46656/1369", "variance_e6": 34080351, "std_dev_e6": 5837838
          },
          {
            "mode": "RED",
            "rtp_rational": "36/37", "rtp_ppm": 972973, "rtp_bps": 9730,
            "house_edge_rational": "1/37", "house_edge_ppm": 27027,
            "hit_frequency_rational": "18/37", "hit_frequency_ppm": 486486,
            "variance_rational": "1368/1369", "variance_e6": 999270, "std_dev_e6": 999635
          },
          {
            "mode": "DOZEN_1",
            "rtp_rational": "36/37", "rtp_ppm": 972973, "rtp_bps": 9730,
            "house_edge_rational": "1/37", "house_edge_ppm": 27027,
            "hit_frequency_rational": "12/37", "hit_frequency_ppm": 324324,
            "variance_rational": "2700/1369", "variance_e6": 1972243, "std_dev_e6": 1404366
          }
        ]
      },
      "accessibility": {
        "min_touch_target_px": 44,
        "prefers_reduced_motion_supported": true,
        "non_webgl_fallback": "svg_dom",
        "keyboard_operable": true,
        "aria_live_outcome_announcements": true,
        "high_contrast_compatible": true,
        "color_only_meaning_avoided": true,
        "audio_required": false
      }
    },
    {
      "model_id": "slots_3x1",
      "category": "slots",
      "name": "Máquina de Símbolos 3x1 Experimental",
      "description": "3 rolos virtuais independentes com 32 paradas por rolo e paytable fixa sem near-miss artificial.",
      "math_version": "1.0.0",
      "spec_digest": "sha256:synthetic-slots-3x1-v1-0-0",
      "presentation_version": "1.0.0",
      "availability": {
        "catalog_status": "ACTIVE",
        "educational_demo_enabled": true,
        "live_simulation_enabled": true,
        "visibility": "PUBLIC_LAB",
        "deprecated_reason": null,
        "stake_limits_minor_units": { "min": 100, "max": 50000, "step": 100 }
      },
      "graphics_metadata": {
        "renderer_kind": "pixi_webgl",
        "fallback_renderer": "svg_dom",
        "asset_bundle_id": "core-zero-slots3x1-pixi-v1",
        "max_fps_options": [30, 60],
        "dpr_cap": 2,
        "aspect_ratio": "16:9",
        "visual_tokens": { "reels": 3, "stops_per_reel": 32, "symbols": ["SEVEN", "DIAMOND", "BELL", "BAR", "LEMON", "CHERRY"] }
      },
      "param_schema": {
        "allow_unknown_keys": false,
        "fields": [
          { "name": "mode", "type": "string", "required": false, "enum": ["STANDARD"] }
        ]
      },
      "documented_distributions": {
        "family": "INDEPENDENT_REEL_PRODUCT",
        "summary": "3 sorteios independentes uniformes em {0..31}; 32^3 = 32.768 combinações.",
        "outcome_space_size": 32768,
        "atom_probability_rational": "1/32768",
        "paytable_scope": "FULL_SPACE_PARTITION",
        "paytable_sum_rational": "1/1",
        "default_mode": "STANDARD",
        "possible_outcomes": [
          { "rule_id": "TRIPLE_SEVEN", "probability_rational": "1/32768", "multiplier_num": 80000, "multiplier_den": 100 },
          { "rule_id": "TRIPLE_DIAMOND", "probability_rational": "1/4096", "multiplier_num": 10000, "multiplier_den": 100 },
          { "rule_id": "TRIPLE_BELL", "probability_rational": "27/32768", "multiplier_num": 5000, "multiplier_den": 100 },
          { "rule_id": "TRIPLE_BAR", "probability_rational": "125/32768", "multiplier_num": 2000, "multiplier_den": 100 },
          { "rule_id": "TRIPLE_LEMON", "probability_rational": "1/64", "multiplier_num": 1000, "multiplier_den": 100 },
          { "rule_id": "TRIPLE_CHERRY", "probability_rational": "2197/32768", "multiplier_num": 400, "multiplier_den": 100 },
          { "rule_id": "DOUBLE_CHERRY", "probability_rational": "9633/32768", "multiplier_num": 125, "multiplier_den": 100 },
          { "rule_id": "NO_WIN", "probability_rational": "20265/32768", "multiplier_num": 0, "multiplier_den": 100 }
        ],
        "modes_stats": [
          {
            "mode": "STANDARD",
            "rtp_rational": "125597/131072", "rtp_ppm": 958229, "rtp_bps": 9582,
            "house_edge_rational": "5475/131072", "house_edge_ppm": 41771,
            "hit_frequency_rational": "12503/32768", "hit_frequency_ppm": 381561,
            "variance_rational": "476481264567/17179869184", "variance_e6": 27734860, "std_dev_e6": 5266390
          }
        ]
      },
      "accessibility": {
        "min_touch_target_px": 44,
        "prefers_reduced_motion_supported": true,
        "non_webgl_fallback": "svg_dom",
        "keyboard_operable": true,
        "aria_live_outcome_announcements": true,
        "high_contrast_compatible": true,
        "color_only_meaning_avoided": true,
        "audio_required": false
      }
    }
  ]
}
```
> *Nota para `roulette_eu`*: os modos `BLACK`, `EVEN`, `ODD` compartilham os mesmos valores de `RED`; `DOZEN_2` e `DOZEN_3` compartilham os mesmos valores de `DOZEN_1` (omitidos no JSON ilustrativo para legibilidade, obrigatórios em runtime completo).

---

## 5. Critérios de Validação Normativos (`V1`–`V6`)

| Regra | Critério Verificável (Pass / Fail) |
|---|---|
| `V1` — Escopo & Identidade | `real_money_enabled === false`; `currency === "FCRED"`; `models` contém apenas `category` no enum fechado `["dice", "coinflip", "roulette", "slots"]`; cada `(model_id, math_version)` é único |
| `V2` — Versionamento Desacoplado | `math_version` e `presentation_version` respeitam SemVer; alterar `name`, `description`, `availability`, `graphics_metadata` ou `accessibility` **não** altera `spec_digest`; mudanças matemáticas exigem novo `math_version` + novo `spec_digest` (`Registry.GetPinned`) |
| `V3` — Integridade Estatística & Zero Bare Floats | Rejeitar qualquer campo genérico `"rtp"` ou float sem sufixo; exigir `*_rational` em formato `"num/den"` irredutível (`den > 0`), `rtp_ppm + house_edge_ppm == 1_000_000`, coerência `HALF_EVEN` com `*_rational`, e `sum(possible_outcomes) == 1/1` quando `paytable_scope === "FULL_SPACE_PARTITION"` |
| `V4` — Disponibilidade & Limites | Se `catalog_status === "DEPRECATED"`, `deprecated_reason` deve ser string não vazia; `stake_limits_minor_units` inteiros positivos com `min <= max` e `min % step === 0` |
| `V5` — Acessibilidade & Fallback | `min_touch_target_px >= 44`; se `renderer_kind === "pixi_webgl"`, `fallback_renderer` e `non_webgl_fallback` não podem ser nulos; `prefers_reduced_motion_supported === true`; `keyboard_operable === true`; `audio_required === false` |
| `V6` — Segurança de Fronteira | `param_schema.allow_unknown_keys === false`; proibido declarar parâmetros de entrada operacionais (`player_id`, `balance`, `server_seed`, `rtp_override`); catálogo é exclusivamente de leitura |
