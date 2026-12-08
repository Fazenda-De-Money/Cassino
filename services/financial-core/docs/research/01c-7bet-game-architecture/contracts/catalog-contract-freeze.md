# Ata de Congelamento: `Game Catalog v1` (`03A.1 CONTRACT FREEZE`)

> **Status:** `FROZEN_SPEC_READY` · **Moeda:** `FCRED` (`REAL_MONEY_ENABLED = FALSE`) · **Política:** `LOCAL_ONLY = TRUE`, `REMOTE_PUBLICATION_ALLOWED = FALSE` · **Escopo fechado:** `coinflip`, `dice`, `roulette_eu`, `slots_3x1`. Nenhum arquivo do Terminal 2, do Financial Core ou de endpoints operacionais foi modificado.

---

## 1. Declaração de Congelamento (`v1.0.0`)

O contrato [game-catalog-v1.schema.json](./game-catalog-v1.schema.json) (`Draft 2020-12`) está congelado após convergência bidirecional com os contratos efetivos do Terminal 2 (`event-book-v1.schema.json`, `visual-op-v1.schema.json`, `8` `presentation-fixtures/*.fixture.json` e `frontend-handoff.md`), preservando imutabilidade matemática em `spec_digest`, segregação de apresentação/acessibilidade e compatibilidade numérica segura entre Go, Python e JavaScript.

---

## 2. Revisão Final das Divergências (`D1`–`D11`)

- **Resolvidas em `03A.1` (`D1`, `D2`, `D4`, `D5`, `D7`):**
  - `D1`: `graphics_metadata.renderer_kind` (`"svg_dom" | "pixi_webgl"`) + `fallback_renderer` e `render_hints.scene_profile` (`"coin_toss" | "dice_d6" | "european_roulette" | "slots_3x1"`).
  - `D2`: `math_version` (`"1.0.0"`) e `model_version_tag` (`"v1.0.0"`) obrigatórios com invariante `model_version_tag == "v" + math_version`.
  - `D4`: `spec_digest` endurecido para `^[0-9a-f]{64}$` em todos os casos usando os `4` digests reais de `go_python_test_vectors.json`.
  - `D5` / `D7`: `presentation_version` alinhado a `EventBook.model.presentation_version`; `max_duration_ms` alinhado a `[150, 5000]`; `roulette_eu` completo (`8` modos).
- **Residuais e Incompatibilidades Identificadas no T2 (`D3`, `D6`, `D8`, `D9`–`D11`):** documentadas integralmente na Seção 7 para ação exclusiva do Terminal 2.

---

## 3. Validação das `8` Fixtures Efetivas do Terminal 2 (`8 / 8 PASS`)

Validadas em `Draft 2020-12` contra os schemas do T2 e comparadas por igualdade estrita de `model_id`, `math_version` (`"1.0.0"`), `model_version_tag` (`"v1.0.0"`), `presentation_version` (`"1.0.0"`), `spec_digest` e `render_hints`/`scene_profile`:

| Fixture T2 (`presentation-fixtures/`) | `model_id` / `mode` | `spec_digest` Verificado (`SHA-256`) | `scene_profile` / `renderer_kind` -> `fallback` | Resultado |
|---|---|---|---|---|
| `coinflip-win.fixture.json` & `coinflip-loss.fixture.json` | `coinflip` / `STANDARD` | `19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8` | `coin_toss` / `svg_dom` -> `text_summary` | `T2_FIXTURE_CROSS_PASS` |
| `dice-exact-win.fixture.json` & `dice-high-loss.fixture.json` | `dice` / `EXACT`, `HIGH` | `b891f4020cc8b057ae0a5de42c1d894b633733db8e4162c2a33a5f0b9c922626` | `dice_d6` / `svg_dom` -> `text_summary` | `T2_FIXTURE_CROSS_PASS` |
| `roulette-red-win.fixture.json` & `roulette-zero-loss.fixture.json` | `roulette_eu` / `RED`, `EVEN` | `6c78a05cff7d36a7104742beaf7c3e4b7d952c53c75ded1dc84ecc5dbd972779` | `european_roulette` / `pixi_webgl` -> `svg_dom` | `T2_FIXTURE_CROSS_PASS` |
| `slots-double-cherry-win.fixture.json` & `slots-no-win-loss.fixture.json` | `slots_3x1` / `STANDARD` | `7347f4ac808c659794791d41241f99b089208732b0a7d730caea3a273fb29062` | `slots_3x1` / `pixi_webgl` -> `svg_dom` | `T2_FIXTURE_CROSS_PASS` |

---

## 4. Compatibilidade Numérica Go / Python / JavaScript (`<= Number.MAX_SAFE_INTEGER`)

- **Risco em `int64` -> JS IEEE-754 `float64`:** `Number.MAX_SAFE_INTEGER` no JavaScript é `9007199254740991` (`2^53 - 1`), inferior a `math.MaxInt64` (`9223372036854775807`). Teste executado localmente em `node` com `JSON.parse('{"v":9007199254740993}')` retornou `9007199254740992` (`corrupted=true`).
- **Drift em `float64` observado:** em `go_python_test_vectors.json`, `coinflip` serializa `"house_edge": 0.020000000000000018` em vez de `0.02`.
- **Regra congelada do Catálogo v1:**
  1. Todos os campos `integer` do schema v1 têm `"maximum": 9007199254740991` (e `"minimum": -9007199254740991` nos limites com sinal); `validate_catalog_schema.py` executa varredura recursiva em T1 e T2 (`abs(int) <= 2^53 - 1`).
  2. Frações de precisão arbitrária permanecem como strings `"num/den"` irredutíveis (Go `math/big.Rat`, Python `fractions.Fraction`, JS `BigInt`).
  3. Valores em moeda virtual `FCRED` operam em `minor_units` (`int64`, teto `100_000_000` << `2^53 - 1`).

---

## 5. Validação Estrutural (`Camada A`) vs Semântica (`Camada B`)

- **Camada A — Estrutural (`Draft 2020-12`, `13/13` negativos rejeitados):** tipos, `additionalProperties: false` (bloqueia `"rtp"` nu), enums fechados, regex SemVer/64-hex/racional, condicionais (`pixi_webgl => svg_dom`, `DEPRECATED => deprecated_reason`), e tetos `<= 9007199254740991` (inclui `v3-int64-exceeds-js-safe-integer.invalid.json`).
- **Camada B — Semântica (`validate_catalog_schema.py`, `4/4` negativos rejeitados):** unicidade `(model_id, math_version)`, `model_version_tag == "v" + math_version` (`v2-version-tag-mismatch.invalid.json`), `gcd(num, den) == 1` (`v3-non-irreducible-rational`), `rtp_ppm + house_edge_ppm == 1_000_000` (`v3-ppm-sum-mismatch`), partição `1/1` (`v3-partition-sum-mismatch`), `HALF_EVEN` em `*_ppm`/`rtp_bps`/`*_e6`, cobertura total de modos e varredura recursiva `JS_MAX_SAFE_INTEGER`.

---

## 6. Registro de Hashes `SHA-256` Aprovados (`sha256sum`)

### 6.1 Contratos, Validador e Relatórios T1 (`game-architecture/contracts/`)

| Arquivo | SHA-256 |
|---|---|
| `game-catalog-v1.schema.json` | `09d39cd2acb4e5a23373280db6089f8a0f49f75e37c917a378b4066ed8f7fdbc` |
| `game-catalog-v1.md` | `15cdc9e6ef52d4444bdd1e6a3f8bd4465cbbad2bd1907dab28922870930f108c` |
| `t1-t2-compatibility.md` | `ba5477baea15b92d1a451e4a3b26e11fed05caadb6eef6b8b743f720eedd0669` |
| `catalog-validation-report.md` | `9d1669c719a20497ad87391d02cd1fa7cfd2751c67312aff90f12ec8a913e130` |
| `catalog-fixtures/validate_catalog_schema.py` | `5b32b501fbb5db07db00789b6ceb8f78f890af72cdb070a65d2b7fb969293aab` |

### 6.2 Fixtures Positivas (`5/5`) e Negativas (`17/17`) T1 (`catalog-fixtures/`)

| Arquivo | SHA-256 |
|---|---|
| `valid/catalog-all-4-models.valid.json` | `d825c70662c7417df20a965aabfa75b68cdf2ae521e629360c1a0c5ca31bbb74` |
| `valid/coinflip.valid.json` | `842e0c2bf0027f55b1875627e56fa754cf143e85a98e07d61367ea12791644d0` |
| `valid/dice.valid.json` | `b9471c8b82d60b5a77b8ac72b57b0b28f43f33eb54e39889cf87c86895bbcead` |
| `valid/roulette_eu.valid.json` | `08c978d6d4cf3519e4f7b551c3a4c0cf1d9ff70a307a5e060cb218fd5a73aecd` |
| `valid/slots_3x1.valid.json` | `4a76ebaffc11479ac8e5b7be4ceb5503c72480ded9d09e8e6bafdce60ee4b084` |
| `invalid/t2-renderer-kind-collision.invalid.json` | `67b18e7173c8f4147e61a7608c4c3255428049ae1dde61a6b6444d8a9e0db936` |
| `invalid/v1-commercial-category.invalid.json` | `75db70fbd3f49f6cb3fc659132b563621249867bdced266c2abcfa53c694833e` |
| `invalid/v1-real-money-true.invalid.json` | `1246668f02e83b5e6f9448bbbf2185e6af79be790c28917202b6f8e4cb1326ca` |
| `invalid/v2-math-version-missing-v-prefix.invalid.json` | `aabb7bf147b8b599ebf0048fe1449be6a64c1615c48dc017bf1a828630742549` |
| `invalid/v2-synthetic-digest-when-live.invalid.json` | `5c5c39237d63961a49e3ea32b22cdb450ab7c2d22a65f8b48aa42a3123fcffc5` |
| `invalid/v2-version-tag-mismatch.invalid.json` | `f9572677891fd68fff58fa2cbb28c5218d1839294faefd1824c81b781eca4254` |
| `invalid/v3-bare-rtp-float.invalid.json` | `ef9fd18d1bc394acf8427fb554fc8e875b1427679278eefe641493dd7c99489f` |
| `invalid/v3-int64-exceeds-js-safe-integer.invalid.json` | `5c6e350a475941ec91c65d412c695bf115f182f15dab5418107d698c74b3475e` |
| `invalid/v3-non-irreducible-rational.invalid.json` | `ad62f94f2fc33d5682b7660bd4e478ef2a3d7758aba8f5ee075594ecff11d7ad` |
| `invalid/v3-partition-sum-mismatch.invalid.json` | `1c66d0ba48718ac10c951ebfc5ca0c78dbdcdcd5c097649295bef3f62634a6df` |
| `invalid/v3-ppm-sum-mismatch.invalid.json` | `99e1536052b870c65ed4c9a08378ae84b3b367532142f6372e1487c2010f59d4` |
| `invalid/v4-deprecated-without-reason.invalid.json` | `171b3d50697bb14e3a79bc11ff5b932ac098cafe9f02625814fd74cec7a0cd20` |
| `invalid/v4-stake-step-not-multiple-100.invalid.json` | `d70896bcdd1cdfedf0ad6391d278f7afc433866b5a8a14736505c643c8e30514` |
| `invalid/v5-touch-target-under-44px.invalid.json` | `9e219af6689ed7736cf3e93e55cf8962e082afdce144fd9550b9bcb92b91fa75` |
| `invalid/v5-webgl-without-fallback.invalid.json` | `6d20e76b5bbb7042af955a457d6f0565dcf801930fb64a07e8bfa424588307f5` |
| `invalid/v6-allow-unknown-keys-true.invalid.json` | `9f6b978f5463673f4fb2ddc3d0972ca52f6bc62ca59f648ef3e7793c862ad914` |
| `invalid/v6-forbidden-operational-param.invalid.json` | `eb0ceaeb990ea066cc6ebe82488b5c19a65eb2d7ca4c370c2506b3e2de2bb2b6` |

### 6.3 Referência Read-Only dos Artefatos T2 Inspecionados (`core-zero-t02-game-engine/contracts/`)

| Arquivo T2 (Somente Leitura) | SHA-256 |
|---|---|
| `event-book-v1.schema.json` | `3c01e0ec3fbc6cd9601801ec6ae7b47ec303d303a6795777ad81f62f7139e1f3` |
| `visual-op-v1.schema.json` | `8f267499d50f5e33d6677bd2f78dbc70eb7b20750f9701d37e5b3dfed0c047cc` |
| `frontend-handoff.md` | `7680699381cab598bd18a8bf5dc9d2229ac09a24b78718a38570418d52a651c2` |
| `presentation-fixtures/coinflip-loss.fixture.json` | `78ce045ffc012cbdc3d114cde7888c12116d1180c1833dda6487cdf55d6aea1c` |
| `presentation-fixtures/coinflip-win.fixture.json` | `695ed739af65427d76f60875863dd436a90c226ad879511a54dea1c21ded927d` |
| `presentation-fixtures/dice-exact-win.fixture.json` | `d02dcd349b9ae7893c402d2dc2d017fb11af0dbe85854735ef38535d7525aa6c` |
| `presentation-fixtures/dice-high-loss.fixture.json` | `fbd683619fd4328c2f2c9edcfe39c0ee0929592ae2d94f3520023dafd4b87189` |
| `presentation-fixtures/roulette-red-win.fixture.json` | `660d414efba090e61c5a604341b8cc7014d8bf2b8220bc5d8311b3c67e69c159` |
| `presentation-fixtures/roulette-zero-loss.fixture.json` | `69f55a0b359fa8037a48433028aab203db7c39ca13ebb0b8c7194bf4d42fa4d6` |
| `presentation-fixtures/slots-double-cherry-win.fixture.json` | `721b5869b5df7203371b22d94437bf2fd7b073948c2c5091414a22fec6600810` |
| `presentation-fixtures/slots-no-win-loss.fixture.json` | `8241b19304af86747aedbbed8be2221ea7ea78735ae4a23b1b40a6e3f3874817` |

---

## 7. Encaminhamento Formal ao Terminal 2 (`Read-Only Handoff`)

1. **`D9` (`event-book-v1.schema.json:84,93`):** alinhar `aria_live_announcement` para `const: true` (e avaliar padronização do plural `aria_live_outcome_announcements` em revisão conjunta).
2. **`D10` (`event-book-v1.schema.json:126-129`, `visual-op-v1.schema.json:118-119,133-134`):** adicionar `"maximum": 9007199254740991` nos inteiros sem teto e `"maximum": 100000000` (`model.MaxStake`) em `stake_minor` para blindar parsing no JavaScript.
3. **`D11` (`event-book-v1.schema.json:47-49,99-104,130`, `visual-op-v1.schema.json:135`):** substituir `[0-9]+` por `(0|[1-9][0-9]*)` em SemVer/racionais e incluir `"required": ["renderer_kind"]` no `if` do bloco `presentation`.
4. **Notas evolutivas (`D3`/`D6`/`D8`):** preservar `outcome_labels` para `dice`/`roulette_eu` (`WIN_EXACT`, `WIN_RED`), alinhar `contract_id` na v2 e projetar `*_rational`/`*_ppm`/`*_e6` em `/v1/models` substituindo `float64` nus.
