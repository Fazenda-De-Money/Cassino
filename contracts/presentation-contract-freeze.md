# Ata Técnica de Patch e Validação Pós-`D9`–`D11` (`EventBook` v1 / `VisualOp` v1)

> **Status:** `AWAITING_T1_CROSS_CONFIRMATION` · **Missão:** `03B.2` (`Terminal 2`) · **Política:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`.
> **Aviso:** Este documento **não** declara congelamento definitivo; aguarda confirmação cruzada do Terminal 1 sobre os novos hashes pós-patch `D9`–`D11`. Nenhum código de projetor, Game Engine, RNG, ledger, modelos ou frontend foi alterado.

---

## 1. Correções Aplicadas (`D9`, `D10`, `D11`)

| Divergência | Arquivo(s) Patchados | Alteração Implementada |
|---|---|---|
| **`D9` (Accessibility)** | `event-book-v1.schema.json` | `aria_live_announcement` endurecido de `type: "boolean"` para `const: true` (`aria_live_outcome_announcements` mantido como nota nominal para `v2`). |
| **`D10` (Numeric Safety)** | `event-book-v1.schema.json`, `visual-op-v1.schema.json` | Adicionado `"maximum": 9007199254740991` (`Number.MAX_SAFE_INTEGER`) em todos os inteiros sem teto (`payout_minor`, `multiplier_num`, `multiplier_den`, `min_touch_target_px`, `seq`, `draw_index`) e `"maximum": 100000000` (`model.MaxStake`) em `stake_minor`; varredura programática confirmou `0` inteiros sem teto. |
| **`D11` (Schema Strictness)** | `event-book-v1.schema.json`, `visual-op-v1.schema.json` | Substituído `[0-9]+` por `(0\|[1-9][0-9]*)` em `math_version`, `model_version_tag`, `presentation_version` e `multiplier_rational`; incluído `"required": ["renderer_kind"]` no bloco `if` de `presentation`; formalizada a fronteira entre **Camada A (Sintática)** e **Camada B (Semântica)**. |

---

## 2. Separação Sintática (`Camada A`) vs Semântica (`Camada B`) e Resultados

- **Camada A (Estrutural/Sintática — `Python jsonschema 4.26.0` Draft 2020-12 & `AJV 8.20.0` `strict: true`):** valida tipos estritos (`int` vs `float`), `additionalProperties: false`, tetos `<= 9007199254740991` e `stake_minor <= 100000000`, `aria_live_announcement: true`, regex SemVer/racionais sem zeros à esquerda, `spec_digest` 64-hex e condicional `if` com `required: ["renderer_kind"]`.
- **Camada B (Semântica — consumidor / testes de contrato):** valida `seq` contíguo (`0..N-1`), `payout_minor == (stake_minor // multiplier_den) * multiplier_num`, `gcd(num, den) == 1` nos racionais e teto específico por modelo do catálogo T1 (`100_000` em `coinflip`/`dice`/`roulette_eu`; `50_000` em `slots_3x1`).

| Suíte Executada Offline | `jsonschema 4.26.0` | `AJV 8.20.0` (`strict`) | Cobertura / Resultado |
|---|---|---|---|
| Meta-schemas (`check_schema` / `compile`) + `0` inteiros sem teto | **PASS** | **PASS** | Draft 2020-12 válido; `UNBOUNDED_INTEGERS_CHECK: 0` |
| **8 fixtures positivas preservadas** (SHA-256 inalterado) | **8 / 8 PASS** | **8 / 8 PASS** | Camada A + Camada B + `CROSS_T1_T2_OK` (`03A.1`) |
| **6 casos negativos anteriores** (`03B` / `03B.1`) | **6 / 6 REJECTED** | **6 / 6 REJECTED** | `4` Camada A + `2` Camada B (`out_of_order_seq`, `payout_mismatch`) |
| **Novos negativos `D9`** (`aria_live: false` / `"polite"`) | **2 / 2 REJECTED** | **REJECTED** (`false`) | Camada A (`const: true`) |
| **Novos negativos `D10`** (`payout` / `mult > 2^53-1`, `stake > 10^8`, `slots > 50k`) | **6 / 6 REJECTED** | **REJECTED** (`payout`/`stake`) | `5` Camada A + `1` Camada B (`slots_3x1` `60000 > 50000`) |
| **Novos negativos `D11`** (zeros à esquerda SemVer/racional, `if` sem `renderer_kind`, `200/100`) | **7 / 7 REJECTED** | **REJECTED** (`SemVer`/`rat`/`if`) | `6` Camada A (`presentation` sem `renderer_kind` falha só em `required`) + `1` Camada B (`gcd != 1`) |

---

## 3. Precisão JavaScript, Regressão T2 e Scanners Locais

- **JavaScript (Node.js 24):** `8/8` fixtures passam `Number.isSafeInteger` e `BigInt`; `Number.isSafeInteger(9007199254740991) === true`, `Number.isSafeInteger(9007199254740992) === false`; `JSON.parse('{"v":9007199254740993}').v` corrompe para `9007199254740992` (provando necessidade do teto `D10`).
- **Regressão T2:** `go test -race -count=1 ./internal/simservice ./internal/model ./internal/mathsdk` **PASS**; `sim/.venv/bin/pytest -q sim/tests/test_contracts.py` (`1 passed`).
- **Scanners locais (`./scripts/t02/security-scan.sh`):** `go vet` **OK**, `NO_DETRNG` **OK**, `govulncheck` (`0` vulnerabilidades), `gosec` (`0` achados), `semgrep` (`0` achados em 41 alvos / 11 regras), `bandit` (`0` achados em 1.333 linhas), `codeql` CLI ausente localmente (limitação registrada).

---

## 4. Novos Hashes `SHA-256` (`sha256sum`)

### 4.1 Artefatos do Terminal 2 (`contracts/`)

| Arquivo | Status em `03B.2` | SHA-256 |
|---|---|---|
| `contracts/event-book-v1.schema.json` | **Atualizado (`D9`–`D11`)** | `2d99f5c57212ec85771e8539203cda5756b7e5e391f36d115979f4c38e2f2498` |
| `contracts/visual-op-v1.schema.json` | **Atualizado (`D10`–`D11`)** | `0b3d96c5f37e9129bd82d6470f753b21135575d6df594d3cfca590201b8b58d1` |
| `contracts/frontend-handoff.md` | **Atualizado (`D9`–`D11`)** | `b3569a7ed65f024b6e6d7164dbe120cbe11b5a5993a5d6f28a46aeae23617e08` |
| `contracts/presentation-validation-report.md` | Preservado | `84fe9a74a3440c1b490ae5b42a59887e88c67ecd8ac48ab6de532bb75eeebfa3` |
| `contracts/presentation-fixtures/coinflip-loss.fixture.json` | Preservado | `78ce045ffc012cbdc3d114cde7888c12116d1180c1833dda6487cdf55d6aea1c` |
| `contracts/presentation-fixtures/coinflip-win.fixture.json` | Preservado | `695ed739af65427d76f60875863dd436a90c226ad879511a54dea1c21ded927d` |
| `contracts/presentation-fixtures/dice-exact-win.fixture.json` | Preservado | `d02dcd349b9ae7893c402d2dc2d017fb11af0dbe85854735ef38535d7525aa6c` |
| `contracts/presentation-fixtures/dice-high-loss.fixture.json` | Preservado | `fbd683619fd4328c2f2c9edcfe39c0ee0929592ae2d94f3520023dafd4b87189` |
| `contracts/presentation-fixtures/roulette-red-win.fixture.json` | Preservado | `660d414efba090e61c5a604341b8cc7014d8bf2b8220bc5d8311b3c67e69c159` |
| `contracts/presentation-fixtures/roulette-zero-loss.fixture.json` | Preservado | `69f55a0b359fa8037a48433028aab203db7c39ca13ebb0b8c7194bf4d42fa4d6` |
| `contracts/presentation-fixtures/slots-double-cherry-win.fixture.json` | Preservado | `721b5869b5df7203371b22d94437bf2fd7b073948c2c5091414a22fec6600810` |
| `contracts/presentation-fixtures/slots-no-win-loss.fixture.json` | Preservado | `8241b19304af86747aedbbed8be2221ea7ea78735ae4a23b1b40a6e3f3874817` |

### 4.2 Referências Consultadas do Terminal 1 (`03A.1` — Somente Leitura)

| Arquivo (`core-zero-research/7bet-reference/game-architecture/contracts/`) | SHA-256 |
|---|---|
| `game-catalog-v1.schema.json` | `09d39cd2acb4e5a23373280db6089f8a0f49f75e37c917a378b4066ed8f7fdbc` |
| `catalog-fixtures/valid/catalog-all-4-models.valid.json` | `d825c70662c7417df20a965aabfa75b68cdf2ae521e629360c1a0c5ca31bbb74` |
| `t1-t2-compatibility.md` | `ba5477baea15b92d1a451e4a3b26e11fed05caadb6eef6b8b743f720eedd0669` |
| `catalog-contract-freeze.md` | `0bb498df01bdb86863226aced5d07c7c02e91bd13579048b5dd731b437c881ed` |

---

## 5. Limitações e Próximo Marco

- **Sem congelamento unilateral:** status mantido em `AWAITING_T1_CROSS_CONFIRMATION` até que o Terminal 1 valide os novos hashes de `event-book-v1.schema.json` e `visual-op-v1.schema.json`.
- **Ferramenta indisponível:** `codeql` CLI não instalada neste host (`security-scan.sh`).
