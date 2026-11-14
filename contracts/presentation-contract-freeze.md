# Congelamento Formal de Contratos de Apresentação (`EventBook` v1 / `VisualOp` v1)

> **Status:** `VALIDATED_AND_FROZEN_V1` · **Investigação:** `03B.1` (`Terminal 2`) · **Política:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`.
> Validação definitiva executada localmente offline por **dois validadores Draft 2020-12 independentes** (`Python jsonschema 4.26.0` e `AJV 8.20.0` `strict: true`), sem modificar o Game Engine, RNG, ledger, modelos ou worktree do Terminal 1.

---

## 1. Disponibilidade e Reuso de Validadores Locais (Tarefas 1 e 2)

| Ferramenta | Disponibilidade Offline | Origem / Versão Observada | Uso Executado |
|---|---|---|---|
| **`uv` / `uvx`** | Disponível (`/home/curto-circuito/.local/bin/uv`) | Cache local `~/.cache/uv` | `uv run --offline --with jsonschema python ...` (reuso 100% offline sem tocar a worktree do T1) |
| **Python `jsonschema`** | Disponível offline no cache `uv` | `jsonschema 4.26.0`, `referencing 0.37.0`, `jsonschema-specifications 2025.9.1` | `Draft202012Validator.check_schema` + validação completa com `$ref` (`Registry`) |
| **`AJV` (JavaScript)** | Disponível offline em cache local `.pnpm` | `ajv 8.20.0` (`core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020`) sob Node.js 24 | `new Ajv2020({ strict: true, allErrors: true })` |

---

## 2. Validação Formal Draft 2020-12 (Tarefas 3 e 4)

| Alvo | Python `jsonschema 4.26.0` | `AJV 8.20.0` (`strict: true`) | Camada de Cobertura |
|---|---|---|---|
| `visual-op-v1.schema.json` (meta-schema) | `check_schema`: **OK** | `addSchema` (strict): **OK** | Draft 2020-12 + `additionalProperties: false` |
| `event-book-v1.schema.json` (meta-schema) | `check_schema`: **OK** | `compile` (strict): **OK** | Draft 2020-12 + `$ref` + `if/then` |
| **8 fixtures positivas** (`coinflip`, `dice`, `roulette_eu`, `slots_3x1` — win/loss) | **8 / 8 PASS** (`0` erros) | **8 / 8 PASS** (`0` erros) | Estrutural + Semântica (`8/8 PASS`) |
| `secret_leak` (`server_seed` injetado) | **REJECTED** (`Additional properties`) | **REJECTED** (`must NOT have additional properties`) | Camada A (`JSON_SCHEMA`) |
| `bare_float` (`stake_minor = 10.5`) | **REJECTED** (`3` erros: not `'integer'`) | **REJECTED** (`must be integer`) | Camada A (`JSON_SCHEMA`) |
| `pixi_without_svg_fallback` | **REJECTED** (`'svg_dom' was expected`) | **REJECTED** (`must be equal to constant`) | Camada A (`JSON_SCHEMA`) |
| `real_currency_rejected` (`"USD"`) | **REJECTED** (`'FCRED' was expected`) | **REJECTED** (`must be equal to constant`) | Camada A (`JSON_SCHEMA`) |
| `out_of_order_seq` (`seq = 99`) | Requer Camada B (`AssertionError`) | Requer Camada B (`SEMANTIC_ONLY`) | Camada B (`SEMANTIC` obrigatória no consumidor) |
| `payout_mismatch` (`payout_minor = 9999`) | Requer Camada B (`AssertionError`) | Requer Camada B (`SEMANTIC_ONLY`) | Camada B (`SEMANTIC` obrigatória no consumidor) |

---

## 3. Compatibilidade JavaScript e Segurança `int64` (Tarefa 5)

Executado diretamente em Node.js 24 (`JSON.parse` + `Number.isSafeInteger` + `BigInt`):
- **`8 / 8` fixtures positivas:** `Number.isSafeInteger === true` em todos os campos inteiros (`stake_minor`, `payout_minor`, `multiplier_num`, `multiplier_den`, `max_duration_ms`, `min_touch_target_px`) e paridade exata `(BigInt(stake_minor) / BigInt(multiplier_den)) * BigInt(multiplier_num) === BigInt(payout_minor)`.
- **Margem de segurança nos 4 modelos v1:** maior pagamento possível pelos limites do catálogo T1 (`slots_3x1`, aposta máxima `50_000` minor units × `800x`) = `40_000_000` minor units (`400.000,00 FCRED`), mais de `225 milhões` de vezes abaixo de `Number.MAX_SAFE_INTEGER` (`9007199254740991`, $2^{53}-1$).
- **Limite de precisão comprovado acima de $2^{53}-1$:** o teste `JSON.parse('{"payout_minor": 9007199254740993}').payout_minor` retornou `9007199254740992` (perda de 1 unidade). Por política normativa, qualquer contrato futuro acima de $2^{53}-1$ deverá adotar strings decimais ou `BigInt` serializado; nos contratos `v1`, T3 e T4 devem impor `Number.isSafeInteger(v)` como guarda de entrada.

---

## 4. Correspondência com Contratos e Fixtures do Terminal 1 (`03A`) (Tarefa 6)

Validação cruzada automatizada entre as **8 fixtures** em `contracts/presentation-fixtures/` e `catalog-all-4-models.valid.json` (`03A` do T1): **`8 / 8 CROSS_T1_T2_OK`**.

- Paridade integral verificada em: `currency` (`FCRED`), `currency_decimals` (`2`), `rounding_policy` (`HALF_EVEN`), `real_money_enabled` (`false`), `experimental_only` (`true`), `category`, `spec_digest` vs modelos T2, `asset_bundle_id`, `max_fps_options`, `stake_limits_minor_units`, `modes_stats`, `outcome_labels` / multiplicadores, `default_animation_key`, `reduced_motion_policy`, `max_duration_ms` e requisitos `accessibility`.
- **Equivalências nominais registradas (evolução paralela `03A`/`03B`, mapeadas em [`frontend-handoff.md`](./frontend-handoff.md#L48-L54)):**
  - `R1`: `model.model_version_tag` (`"v1.0.0"`) equivale a `models[].math_version` (`"v1.0.0"`) no T1;
  - `R2`: `presentation.scene_profile` equivale a `render_hints.renderer_kind` no T1, e `presentation.renderer_kind` / `fallback_renderer` equivalem a `graphics_metadata.rendering_engine` / `fallback_engine`;
  - `R3`: `model.presentation_version` (`"1.0.0"`) acompanha `models[].presentation_version` (unificação nominal adiada para eventual `v1.1.0`, preservando imutabilidade do freeze `v1`).

---

## 5. Manifesto de Hashes SHA-256 (Tarefa 7)

### 5.1 Artefatos Congelados do Terminal 2 (`contracts/`)

| Arquivo | SHA-256 |
|---|---|
| `contracts/event-book-v1.schema.json` | `3c01e0ec3fbc6cd9601801ec6ae7b47ec303d303a6795777ad81f62f7139e1f3` |
| `contracts/visual-op-v1.schema.json` | `8f267499d50f5e33d6677bd2f78dbc70eb7b20750f9701d37e5b3dfed0c047cc` |
| `contracts/presentation-fixtures/coinflip-loss.fixture.json` | `78ce045ffc012cbdc3d114cde7888c12116d1180c1833dda6487cdf55d6aea1c` |
| `contracts/presentation-fixtures/coinflip-win.fixture.json` | `695ed739af65427d76f60875863dd436a90c226ad879511a54dea1c21ded927d` |
| `contracts/presentation-fixtures/dice-exact-win.fixture.json` | `d02dcd349b9ae7893c402d2dc2d017fb11af0dbe85854735ef38535d7525aa6c` |
| `contracts/presentation-fixtures/dice-high-loss.fixture.json` | `fbd683619fd4328c2f2c9edcfe39c0ee0929592ae2d94f3520023dafd4b87189` |
| `contracts/presentation-fixtures/roulette-red-win.fixture.json` | `660d414efba090e61c5a604341b8cc7014d8bf2b8220bc5d8311b3c67e69c159` |
| `contracts/presentation-fixtures/roulette-zero-loss.fixture.json` | `69f55a0b359fa8037a48433028aab203db7c39ca13ebb0b8c7194bf4d42fa4d6` |
| `contracts/presentation-fixtures/slots-double-cherry-win.fixture.json` | `721b5869b5df7203371b22d94437bf2fd7b073948c2c5091414a22fec6600810` |
| `contracts/presentation-fixtures/slots-no-win-loss.fixture.json` | `8241b19304af86747aedbbed8be2221ea7ea78735ae4a23b1b40a6e3f3874817` |
| `contracts/presentation-validation-report.md` | `84fe9a74a3440c1b490ae5b42a59887e88c67ecd8ac48ab6de532bb75eeebfa3` |
| `contracts/frontend-handoff.md` | `399786e85a9f0bf8c13bc8fa6de086df042d3462d725deb3e2b152dfa379ab29` |

### 5.2 Referências Consultadas do Terminal 1 (`03A` — Somente Leitura)

| Arquivo (`core-zero-research/7bet-reference/game-architecture/contracts/`) | SHA-256 |
|---|---|
| `game-catalog-v1.schema.json` | `bd4c2f482db1aadb18d23f6e118d7caf799ee448fa1d7870659076c08e4a1642` |
| `catalog-fixtures/valid/catalog-all-4-models.valid.json` | `81fd465f78289fd12155c96345917dadb6ecc885972a39179b7740a03b508cfd` |
| `t1-t2-compatibility.md` | `b2fe533e733141cc3aa46c77ef8ec06864821b2a867fe814bf6c40b4e6781baf` |

---

## 6. Comandos Reproduzíveis Offline e Limitações

- **Revalidação offline:**
  - `uv run --offline --with jsonschema python ...` (Meta-schema Draft 2020-12 + `$ref` sobre as 8 fixtures e 6 negativos).
  - `node` com `ajv@8.20.0` (`ajv/dist/2020`, `strict: true`) + verificação `Number.isSafeInteger` / `BigInt`.
  - Regressão T2 preservada: `go test -race -count=1 ./internal/simservice ./internal/model ./internal/mathsdk` e `sim/.venv/bin/pytest -q sim/tests/test_contracts.py`.
- **Limitações explícitas:** `jsonschema` e `AJV` confirmam 100% da Camada A (`JSON_SCHEMA`), enquanto ordenação contígua (`out_of_order_seq`) e aritmética exata (`payout_mismatch`) exigem execução conjunta da Camada B semântica pelo consumidor (`EventBookSequencer` / testes de contrato). Nenhum projetor operacional ou mudança de runtime foi implementado.
