# Aceite Cruzado Final T1–T2 (`game-catalog-v1` × `presentation-v1`)

```text
CROSS_CONTRACT_STATUS = APPROVED
D9 = RESOLVED
D10 = RESOLVED
D11 = RESOLVED
CATALOG_V1 = FROZEN
PRESENTATION_V1 = FROZEN
```

- **Missão:** `CORE_ZERO` — Missão `03A.2` (Confirmação Cruzada Final, somente leitura nos artefatos T2)
- **Origem T2 validada:** `core-zero-t02-game-engine`, branch `fix/t02-pr-035-contract-compat-d9-d11`, HEAD `59da9e3`
- **Política:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`, `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Hashes SHA-256 Verificados em Disco

### 1.1 Artefatos T2 (`core-zero-t02-game-engine/contracts/`)

| Artefato | SHA-256 | Conferência |
| --- | --- | --- |
| `event-book-v1.schema.json` | `2d99f5c57212ec85771e8539203cda5756b7e5e391f36d115979f4c38e2f2498` | Match exato com T2 |
| `visual-op-v1.schema.json` | `0b3d96c5f37e9129bd82d6470f753b21135575d6df594d3cfca590201b8b58d1` | Match exato com T2 |
| `frontend-handoff.md` | `b3569a7ed65f024b6e6d7164dbe120cbe11b5a5993a5d6f28a46aeae23617e08` | Match exato com T2 |
| `presentation-contract-freeze.md` | `1d41a74c2aa45d7fb313813035d44d55198d7634d8ef1777377119c3a6e35701` | Preservado |
| `presentation-fixtures/coinflip-loss.fixture.json` | `78ce045ffc012cbdc3d114cde7888c12116d1180c1833dda6487cdf55d6aea1c` | Inalterada (`PASS`) |
| `presentation-fixtures/coinflip-win.fixture.json` | `695ed739af65427d76f60875863dd436a90c226ad879511a54dea1c21ded927d` | Inalterada (`PASS`) |
| `presentation-fixtures/dice-exact-win.fixture.json` | `d02dcd349b9ae7893c402d2dc2d017fb11af0dbe85854735ef38535d7525aa6c` | Inalterada (`PASS`) |
| `presentation-fixtures/dice-high-loss.fixture.json` | `fbd683619fd4328c2f2c9edcfe39c0ee0929592ae2d94f3520023dafd4b87189` | Inalterada (`PASS`) |
| `presentation-fixtures/roulette-red-win.fixture.json` | `660d414efba090e61c5a604341b8cc7014d8bf2b8220bc5d8311b3c67e69c159` | Inalterada (`PASS`) |
| `presentation-fixtures/roulette-zero-loss.fixture.json` | `69f55a0b359fa8037a48433028aab203db7c39ca13ebb0b8c7194bf4d42fa4d6` | Inalterada (`PASS`) |
| `presentation-fixtures/slots-double-cherry-win.fixture.json` | `721b5869b5df7203371b22d94437bf2fd7b073948c2c5091414a22fec6600810` | Inalterada (`PASS`) |
| `presentation-fixtures/slots-no-win-loss.fixture.json` | `8241b19304af86747aedbbed8be2221ea7ea78735ae4a23b1b40a6e3f3874817` | Inalterada (`PASS`) |

### 1.2 Artefatos T1 Congelados (`game-architecture/contracts/`)

| Artefato | SHA-256 | Status |
| --- | --- | --- |
| `game-catalog-v1.schema.json` | `09d39cd2acb4e5a23373280db6089f8a0f49f75e37c917a378b4066ed8f7fdbc` | Intacto |
| `catalog-fixtures/valid/catalog-all-4-models.valid.json` | `d825c70662c7417df20a965aabfa75b68cdf2ae521e629360c1a0c5ca31bbb74` | Intacto |
| `t1-t2-compatibility.md` | `ba5477baea15b92d1a451e4a3b26e11fed05caadb6eef6b8b743f720eedd0669` | Intacto |
| `catalog-contract-freeze.md` | `0bb498df01bdb86863226aced5d07c7c02e91bd13579048b5dd731b437c881ed` | Intacto |

## 2. Verificação `D9`–`D11` e Fronteira Estrutural vs Semântica

- **D9 (`aria_live_announcement`):** `event-book-v1.schema.json` exige `"const": true` e propriedade obrigatória; `false` e campo ausente são rejeitados na Camada A.
- **D10 (`int64` / limites em JS):** `UNBOUNDED_INTS[event-book-v1] = 0` e `UNBOUNDED_INTS[visual-op-v1] = 0` (`maximum: 9007199254740991` em `int64` gerais e `maximum: 100000000` em `stake_minor`).
- **D11 (Regexes e `if/then`):** SemVer, `version_tag` e `multiplier_rational` usam `(0|[1-9][0-9]*)` sem zero à esquerda; bloco `"if"` exige `"required": ["renderer_kind"]`, retornando erro limpo quando `renderer_kind` falta.

| Camada | Escopo Validado | Resultado Observado |
| --- | --- | --- |
| **Camada A (Python `jsonschema 4.26.0`)** | Meta-schemas + `5/5` T1 válidos + `17/17` T1 inválidos + `8/8` T2 cross-check + `12/12` regressões `D9`–`D11` | `PASS` / `REJECTED` conforme esperado (`T2_FIXTURE_CROSS_PASS`) |
| **Camada A (Node `AJV 8.18.0`, `strict: true`)** | Compilação strict T1/T2 + `5/5` T1 válidos + `13` estruturais / `4` semânticos T1 + `8/8` T2 + `12/12` negativas `D9`–`D11` | `AJV_STRICT_COMPILE: T1=OK T2=OK`, `12/12` rejeitadas |
| **Camada B (Semântica / Catálogo)** | Limite `stake_minor` por modelo (`slots_3x1: 50000` vs `60000`), `gcd(num, den) == 1` (`200/100`), continuidade de `seq`, aritmética exata e `HALF_EVEN` | Obrigatória; `60000 > 50000` e `200/100` (`gcd=100`) passam na Camada A e falham na Camada B |

> **Observação não bloqueante:** `game-catalog-v1.schema.json` mantém `1` inteiro sem `"maximum"` no schema (`$defs.Accessibility.properties.min_touch_target_px`), já protegido na Camada B por `check_js_safe_integers` e preservado sem edição para manter o hash congelado `09d39cd2...`.
