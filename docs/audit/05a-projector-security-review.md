# Relatório de Scanners e Dupla Revisão de Código — `internal/projector` (Missão 05A)

> **Escopo revisado:** diff completo `59da9e3..HEAD` (`internal/projector`, `contracts/projector-fixtures`, `scripts/t02/validate-projector-*`, `docs/`), com referência às regras de [`semgrep/semgrep`](https://github.com/semgrep/semgrep) e [`github/codeql`](https://github.com/github/codeql). `LOCAL_ONLY = TRUE`.

---

## 1. Resultados Literais dos Scanners Locais

| Ferramenta | Alvo | Resultado Observado | Status |
|---|---|---|---|
| `mise exec -- go vet ./...` | Todo o módulo Go | `0` alertas | `PASS` |
| `detrng` isolation check | Inclui `./internal/projector` | `OK: NO_DETRNG` | `PASS` |
| `govulncheck ./...` | Dependências e stdlib (`go 1.26.11`) | `No vulnerabilities found.` | `PASS` |
| `gosec -fmt=text -quiet ./...` | Todo o código Go | `0` achados (exit `0`) | `PASS` |
| `semgrep --config .semgrep/t02-security-rules.yml` | `internal/`, `cmd/`, `sim/`, `load/` (`50` alvos, `11` regras) | `0 findings` (`100.0%` parsed lines) | `PASS` |
| `bandit -r sim/simulator` | `1.333` linhas Python | `0 issues identified` (`0` skips) | `PASS` |
| `codeql` CLI | — | `UNAVAILABLE: codeql CLI ausente localmente` | `UNAVAILABLE` |
| `validate-projector-contracts.py` (`jsonschema 4.26.0`) | Draft 2020-12 (`8` congeladas + `7` novas + `8` rejeitadas) | `15/15` positivas OK; `5/5` Camada A rejeitadas; `3/3` Camada B isoladas | `PASS` |
| `validate-projector-ajv.mjs` (`AJV 8.20.0 strict` + `BigInt`) | Draft 2020-12 strict + `MAX_SAFE_INTEGER` | `15/15` positivas OK; `5/5` rejeitadas; `BigInt` OK | `PASS` |
| `mise exec -- go test -race -count=1 ./...` | Todos os pacotes Go | `100% PASS`, `0` data races (`internal/projector` `2.299s`) | `PASS` |
| `sim/.venv/bin/pytest -q sim/tests/test_contracts.py` | Contratos `sim` | `1 passed in 0.12s` | `PASS` |

---

## 2. Primeira Revisão — Segurança, Entradas Não Confiáveis, Segredos e Padrões Inseguros

1. **Superfície JSON não confiável (`internal/projector/decode.go`):**
   - Limite estrito de payload (`MaxEventBookBytes = 64 KiB`) e profundidade (`MaxJSONDepth = 16`).
   - Bloqueio de chaves duplicadas (`ErrDuplicateKey`), campos extras (`DisallowUnknownFields` -> `ErrUnknownField`), `kind` desconhecido (`ErrUnknownOp`), bare floats (`ErrNumericSafety`) e inteiros acima de `9007199254740991` (`MaxJSSafeInt`).
   - **Achado corrigido no hardening (`3d9db2b`):** `scanValue` aceitava o token `nil` (`null` JSON) em campos opcionais como `"bet_params": {"target": null}`. Passou a rejeitar qualquer literal `null` explicitamente com `ErrSchemaViolation`.
2. **Isolamento de segredos e moeda:**
   - Bloqueio de chaves internas (`server_seed`, `revealed_server_seed`, `seed_id`, `params_digest`, `reservation_id`, `token_hash`, `wallet_balance`, `balance`, `jwt`, `password`, `api_key`, etc.) e tokens monetários proibidos (`BRL`, `USD`, `EUR`, `PTS`).
   - `TestProjectorASTPurityGate` confirma zero imports de `internal/rng`, `internal/rng/detrng`, `internal/model`, `internal/ledger`, `internal/wallet`, `internal/engine`, `math/rand`, `crypto/rand`, `net/http`, `os`, `time` no pacote de produção.

---

## 3. Segunda Revisão — Fluxo de Dados, Integridade, Concorrência, Erros e Regressões

1. **Fluxo de dados e imutabilidade:**
   - `Project` aplica `outcome.Clone()` na entrada (`types.go:98`), clonando ponteiros (`Target`, `Number`, `DrawIndex`) e slices (`Symbols`, `ReelStops`); `BuildHighlightOutcome` e `BuildRevealResult` também clonam slices.
2. **Integridade de erros e contratos:**
   - Corrigida durante a construção de `PR-T02-039` (`87c918d`) a preservação dos erros sentinela (`ErrUnknownOp`, `ErrUnknownField`, etc.) em `decodeStrictObject` quando `VisualOpList.UnmarshalJSON` retorna erro tipado.
   - **Achado corrigido no hardening (`3d9db2b`):** `resolvePresentationConfig` agora falha em fail-closed (`ErrInvalidOption`) se `Mode == PresentationReplay` for combinado com `Replayable == false`.
   - Adicionado `./internal/projector` à lista de isolamento `detrng` em `scripts/t02/security-scan.sh`.
3. **Concorrência e regressões:**
   - Estado totalmente imutável (zero variáveis mutáveis exportadas, zero estado compartilhado); `6.400` projeções paralelas com `-race` tiveram zero races.
   - Todos os arquivos congelados (`event-book-v1.schema.json`, `visual-op-v1.schema.json`, 8 fixtures originais, `presentation-contract-freeze.md`, `frontend-handoff.md`) e pacotes protegidos (`internal/{rng,ledger,wallet,engine,mathsdk,model}`) possuem `git diff 59da9e3..HEAD` vazio.

---

## 4. Riscos Residuais

1. `codeql` CLI não está instalado localmente (`CodeQL = UNAVAILABLE`); a análise SAST foi coberta por `Semgrep` + `gosec` + `govulncheck` + `go vet` + `bandit`.
2. `contracts/projector-fixtures/` foi validado offline contra os schemas congelados, porém a renderização visual real no navegador depende da execução da suíte dos Terminais 3 e 4.
