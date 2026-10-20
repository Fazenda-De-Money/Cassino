# Auditoria Independente de PR — CORE_ZERO (Mission 02: Game Engine & RNG)

- **Data:** 2026-12-03
- **Escopo auditado:** `internal/{audit,engine,ledger,model,rng,verifier,wallet}/`, `cmd/{engine-cli,test-vectors}/`, `sim/{simulator,tests}/` e `.semgrep/core-zero-rules.yml`
- **Scanners executados:**
  - Semgrep `1.188.0` (`--no-git-ignore --config .semgrep/core-zero-rules.yml --config p/security-audit --config p/golang --config p/python`): após correção de `AUD-006`, **26 arquivos escaneados, 0 achados, 0 erros**.
  - Bandit (`uvx bandit -r sim/simulator/ -ll -q`): **0 achados**.
  - CodeQL CLI: **indisponível localmente** (e `.github/workflows/ci.yml:87-99` configura CodeQL apenas para `javascript-typescript`).

---

## Achados e Correções

### AUD-001 — Sobrescrita de reserva existente e ausência de validação de ownership/contas no Ledger
- **Severidade:** `P0` (Corrupção financeira / bloqueio e desvio de créditos)
- **Arquivo e linha:** `internal/ledger/ledger.go` (linhas `176-280` antes da correção)
- **Causa raiz:** `Reserve` criava `resID = "res_" + roundID` e inseria no mapa `l.reservations[resID]` sem verificar se já havia reserva anterior para o mesmo `roundID` sob outra `idempotencyKey`. Além disso, `Settle` e `CancelReserve` não verificavam se `res.PlayerID == playerID` e `res.RoundID == roundID`, aceitavam `idemKey == ""` na verificação inicial do cache e `Reserve` aceitava `playerID` com prefixo `system:*`.
- **Impacto:** Uma segunda chamada `Reserve` com outra `idempotencyKey` para o mesmo `roundID` sobrescrevia o ponteiro da reserva, aprisionando permanentemente os créditos da 1ª reserva no estado `reserved`; ou outro `playerID` poderia liquidar/cancelar reserva alheia.
- **Evidência:** Inspeção direta de `Reserve`, `CancelReserve` e `Settle` em `internal/ledger/ledger.go`.
- **Correção implementada:**
  - Adicionados `ErrReservationAlreadyExists`, `ErrReservationOwnerMismatch`, `ErrInvalidOwner`.
  - Validado `validatePlayerID` (rejeita vazio, espaços e prefixo `"system:"`).
  - `Reserve` bloqueia `resID` pré-existente antes de `postLocked`; `Settle` e `CancelReserve` exigem `idemKey != ""` antes de consultar o mapa de idempotência e validam `res.PlayerID == playerID && res.RoundID == roundID`.
- **Teste de regressão:** `TestRegression_AUD001_ReservationOverwriteAndCrossPlayerTheft` em `internal/ledger/ledger_test.go`.
- **Resultado após correção:** `PASS` (`go test -race -count=1 ./internal/ledger/...`).

---

### AUD-002 — Falha silenciosa em retentativa de rodada `CREATED` e recuperação falsa de cancelamento
- **Severidade:** `P0` (Corrupção de estado / perda de reserva ou silenciamento de erro)
- **Arquivo e linha:** `internal/engine/engine.go` (linhas `107`, `159-167`, `289-300` antes da correção)
- **Causa raiz:**
  1. Reenvio de `PlayRound` para rodada travada em `CREATED` ou `RESERVED` retornava `(existing, nil)` em vez de erro explícito.
  2. Se `store.Save(StateReserved)` falhasse após `wallet.Reserve` ter tido sucesso, a reserva ficava órfã.
  3. Em `RecoverPendingRounds`, o caso `StateCreated` marcava a rodada como `StateCancelled` sem verificar se o ledger já havia efetivado uma reserva (`reserve:<round_id>`).
- **Impacto:** Créditos podiam ficar presos em `reserved` após crash entre `wallet.Reserve` e `store.Save(RESERVED)`, ou callers interpretavam `nil` em rodada incompleta como concluída.
- **Evidência:** Inspeção do fluxo de estados em `internal/engine/engine.go`.
- **Correção implementada:**
  - Adicionado `ErrRoundInProgress` retornado em `PlayRound` quando `existing.State` é `CREATED` ou `RESERVED`.
  - Compensação imediata via `wallet.CancelReserve` se `store.Save(RESERVED)` falhar após `wallet.Reserve`.
  - `RecoverPendingRounds` em `StateCreated` executa `wallet.CancelReserve` defensivo; só transiciona para `CANCELLED` se retornar `nil` ou `wallet.ErrReservationNotFound`, mantendo pendente (`ReconciliationPending++`) se ocorrer erro transitório de carteira.
- **Teste de regressão:** `TestRegression_AUD002_CreatedCrashReleasesOrphanedReserveAndRetryReturnsError` em `internal/engine/audit_regression_test.go` (além de `TestRecoverPendingRoundsAuditRegressions` em `adversarial_test.go`).
- **Resultado após correção:** `PASS` (`go test -race -count=1 ./internal/engine/...`).

---

### AUD-003 — Uso de `seedID` entre sessões distintas e ausência de limite em `clientSeed`
- **Severidade:** `P1` (Autorização e segurança)
- **Arquivo e linha:** `internal/rng/provider.go` (linhas `88`, `268`, `333`, `366`, `401` antes da correção) e `internal/engine/engine.go` (linha `170` antes da correção)
- **Causa raiz:** `AllocateRoundStream`, `ClaimSpecificNonce` e `RotateSeed` aceitavam apenas `seedID` sem verificar se pertencia à `sessionID` solicitante, e `clientSeed` não possuía teto de comprimento.
- **Impacto:** Uma sessão atacante conhecendo um `seedID` ativo de outra sessão podia consumir nonces ou rotacionar/revelar a semente alheia; `clientSeed` arbitrariamente grande causava alocação excessiva por HMAC.
- **Evidência:** Assinaturas originais sem parâmetro `sessionID` em `internal/rng/provider.go`.
- **Correção implementada:**
  - Adicionado `sessionID` obrigatório em `ValidateActiveSeedForSession`, `AllocateRoundStream`, `ClaimSpecificNonce` e `RotateSeed`, retornando `ErrSeedSessionMismatch` quando divergente.
  - Adicionado `MaxClientSeedLen = 128` e `ErrClientSeedTooLong` em `NewHMACStream`, `CreateSeedPair` e `RotateSeed`.
  - `Engine.PlayRound` valida `ValidateActiveSeedForSession` antes de reservar créditos.
- **Teste de regressão:** `TestRegression_AUD003_CrossSessionSeedHijackAndClientSeedLimit` (`internal/rng/provider_test.go`) e `TestRegression_AUD003_EngineRejectsCrossSessionSeedWithoutTouchingBalance` (`internal/engine/audit_regression_test.go`).
- **Resultado após correção:** `PASS` com `-race`.

---

### AUD-004 — Delimiter injection na hash-chain de auditoria e bypass na redação de `server_seed`
- **Severidade:** `P1` (Integridade de log de auditoria / vazamento de semente ativa)
- **Arquivo e linha:** `internal/audit/logger.go` (linhas `81-95`, `155-169` antes da correção)
- **Causa raiz:** `computeEntryHash` concatenava campos com `|` sem escape (`fmt.Fprintf(..., "%d|%s|...", ...)`) e `Append` usava apenas `strings.Contains(raw, "\"server_seed\"")` (sensível a maiúsculas/camelCase), além de comparação não-constante em `VerifyEvents`.
- **Impacto:** Campos contendo `|` podiam produzir colisão estrutural de pré-imagem no hash, e payloads usando `"serverSeed"` ou `"Server_Seed"` passavam pelo bloqueio de vazamento de semente ativa.
- **Evidência:** Inspeção de `computeEntryHash`, `Append` e `VerifyEvents` em `internal/audit/logger.go`.
- **Correção implementada:**
  - `computeEntryHash` serializa `canonicalEventHashInput` em JSON estruturado antes de calcular SHA-256.
  - `containsServerSeedField` percorre recursivamente objetos e arrays JSON normalizando chaves (`strings.ToLower`, removendo `_` e `-`) para bloquear qualquer variante de `serverSeed` fora de `SEED_ROTATED_REVEALED`.
  - `VerifyEvents` usa `subtle.ConstantTimeCompare`.
- **Teste de regressão:** `TestRegression_AUD004_HashChainDelimiterCollisionAndSeedRedaction` em `internal/audit/logger_test.go`.
- **Resultado após correção:** `PASS` (`go test -race -count=1 ./internal/audit/...`).

---

### AUD-005 — `verifier.Verify` aceitava `ExpectedSpecDigest` vazio e `Mission01HTTPAdapter` seguia redirects sem validar inputs/corpos vazios
- **Severidade:** `P1` (Autorização e segurança / validação de fronteira)
- **Arquivo e linha:** `internal/verifier/verifier.go` (linhas `41-68`) e `internal/wallet/mission01_http.go` (linhas `57-260`)
- **Causa raiz:** `verifier.Verify` só checava `SpecDigest` se `ExpectedSpecDigest != ""`, aceitava `ModelVersion == ""` e `Nonce == 0`; `Mission01HTTPAdapter` usava `CheckRedirect` padrão do `http.Client`, não validava campos obrigatórios antes de requisições HTTP nem rejeitava corpos 2xx vazios ou IDs ausentes.
- **Impacto:** Auditoria externa podia validar contra versão padrão mutada se `ModelVersion`/`ExpectedSpecDigest` fossem omitidos; cliente HTTP podia seguir redirects inesperados ou aceitar resposta vazia sem `ReservationID`.
- **Evidência:** Inspeção direta de `verifier.go` e `mission01_http.go`.
- **Correção implementada:**
  - `verifier.Verify` exige `reg != nil`, `Nonce >= 1`, `ModelVersion != ""`, `ExpectedSpecDigest != ""` e compara `SpecDigest` em tempo constante.
  - `Mission01HTTPAdapter` bloqueia redirects (`http.ErrUseLastResponse`), valida `PlayerID` não-`system:*`, `IdempotencyKey`, `ReservationID`, `Amount`/`Stake`, e rejeita respostas 2xx vazias ou com `id == ""`.
- **Teste de regressão:** `TestRegression_AUD005_VerifierRejectsEmptyDigestAndZeroNonce` (`internal/verifier/verifier_test.go`) e `TestRegression_AUD005_HTTPAdapterValidationNoRedirectAndEmptyBody` (`internal/wallet/mission01_http_test.go`).
- **Resultado após correção:** `PASS` com `-race`.

---

### AUD-006 — Sintaxe YAML e pattern inválidos em `.semgrep/core-zero-rules.yml` quebravam o gate de SAST
- **Severidade:** `P1` (Segurança / quebra do gate SAST no CI)
- **Arquivo e linha:** `.semgrep/core-zero-rules.yml` (linhas `5-8` e `29`)
- **Causa raiz:** Padrão sem aspas contendo `{ ..., host: "0.0.0.0", ... }` gerava erro de parsing YAML (`mapping values are not allowed here`) e `import ... from "stripe"` causava `Stdlib.Parsing.Parse_error` no `semgrep-core`.
- **Impacto:** O job `semgrep` no CI (`.github/workflows/ci.yml:70-85`) falharia com exit code `7`/`2` antes de executar as regras de segurança.
- **Evidência:** Saída do `uvx --from semgrep semgrep --validate --config .semgrep/core-zero-rules.yml` (exit `2`, `PatternParseError`).
- **Correção implementada:** Aplicadas aspas simples na linha 29 e padrões explícitos `import $X from ...`, `import * as $X from ...`, `import { ... } from ...`.
- **Teste de regressão:** Execução de `semgrep --validate` e `semgrep scan --no-git-ignore --config .semgrep/core-zero-rules.yml`.
- **Resultado após correção:** `Configuration is valid - found 0 configuration error(s), and 5 rule(s)`; scan completo em 26 arquivos retornou `0 findings, 0 errors`.

---

### AUD-007 — `sync.Map` sem limite em `Engine.roundLocks`, invariantes incompletas no WAL e `BetParams` `nil` vs `{}`
- **Severidade:** `P2` (Concorrência, consistência e disponibilidade de memória)
- **Arquivo e linha:** `internal/engine/engine.go` (linhas `50`, `67-72`), `internal/engine/round.go` (linhas `120`, `226-263`)
- **Causa raiz:** `roundLocks` acumulava um `*sync.Mutex` por `round_id` para sempre (crescimento ilimitado de memória); `RoundStore` aceitava registro marcado `SETTLED` com `Outcome == nil`; `BetParams` `nil` vs `map[string]any{}` produzia `ParamsDigest` diferente.
- **Impacto:** Vazamento de memória contínuo sob alto volume de rodadas e aceitação de registros WAL inconsistentes.
- **Evidência:** Inspeção de `engine.go` e `round.go` + `TestRegression_AUD007_*`.
- **Correção implementada:** Substituído `sync.Map` por array fixo de 256 mutexes (*striped locks* FNV-1a), adicionado `validateRecordInvariants` em `Save`/`loadWAL`, e `NormalizeBetParams` com cópia defensiva.
- **Teste de regressão:** `TestRegression_AUD007_WALRejectsForgedSettledWithoutOutcomeAndNilEmptyBetParams` (`internal/engine/audit_regression_test.go`).
- **Resultado após correção:** `PASS` com `-race`.

---

### AUD-008 — Clonagem completa de `Metadata` (paytables e reel strips) no caminho quente de `PlayRound`
- **Severidade:** `P3` (Performance)
- **Arquivo e linha:** `internal/engine/engine.go` (linha `87`), `internal/model/model.go` (linha `110`)
- **Causa raiz:** `PlayRound` chamava `m.Metadata()` apenas para obter `ID`, `Version` e `SpecDigest`, alocando cópias completas de `Paytable`, `Modes` e `ReelStrips` a cada rodada.
- **Impacto:** `pprof` apontou `model.Metadata.Clone` consumindo `8.52%` (`153.07 MB`) do `alloc_space` total.
- **Evidência:** Saída de `go tool pprof -top -alloc_space reports/benchmarks/mem_mem.prof`.
- **Correção implementada:** Adicionado método `Identity() (id, version, specDigest string)` sem alocação em `model.MathModel` e nos 4 modelos, utilizado por `PlayRound` e `verifier.Verify`.
- **Teste de regressão:** `go test -race -count=1 ./internal/model/... ./internal/verifier/...` e `BenchmarkEngine_PlayRound_InMemory`.
- **Resultado após correção:** `PASS`; custo E2E final em memória ficou em `58,705 ns/op` (`29,744 B/op`) incorporando também a validação recursiva de payload em `audit.Append` (`AUD-004`).

---

### AUD-009 — Falha de `geomspace` para `rounds < 1000` e validação frouxa em `verify_go_draws_jsonl`
- **Severidade:** `P3` (Robustez da CLI e do simulador estatístico)
- **Arquivo e linha:** `sim/simulator/models.py:189`, `sim/simulator/cli.py:67-117`, `cmd/engine-cli/main.go`
- **Causa raiz:** `_log_checkpoints` fixava início em `1000` (invertendo faixa se `n_total < 1000`), `verify_go_draws_jsonl` não verificava duplicidade de nonces nem valores inválidos fora de faixa, e `cmd/engine-cli` descartava erros de `GrantCredits`/`Close`/`Append`.
- **Impacto:** Simulações curtas de teste (`N < 1000`) geravam checkpoints decrescentes; arquivo JSONL corrompido com nonce repetido passava sem erro no verificador Python.
- **Evidência:** Inspeção de `sim/simulator/models.py` e `sim/simulator/cli.py`.
- **Correção implementada:** `start = min(1000, n_total)` e `num = min(80, n_total)`; validação estrita de `model_id`, unicidade de `nonce` e faixa válida dos resultados em `verify_go_draws_jsonl`; tratamento explícito de erros em `cmd/engine-cli/main.go`.
- **Teste de regressão:** `test_regression_aud009_small_rounds_checkpoints` e `test_regression_aud009_verify_go_draws_rejects_invalid_and_duplicate_nonce` em `sim/tests/test_simulator.py`.
- **Resultado após correção:** `5 passed` no `pytest`.

---

## Verificação Final Executada

- `mise exec -- go vet ./...` → `exit 0`
- `mise exec -- go test -race -count=1 -v ./...` → todos os pacotes verdes (`audit`, `engine`, `ledger`, `model`, `rng`, `verifier`, `wallet`)
- `mise exec -- go list -deps ./cmd/engine-cli ./internal/engine | grep detrng` → vazio (`DETRNG_ISOLATED_OK`)
- `mise exec -- go run ./cmd/engine-cli demo` e `recover-demo` → `exit 0`
- `cd sim && uv run pytest -v` → `5 passed`
- `uvx --from semgrep semgrep scan --no-git-ignore --config .semgrep/core-zero-rules.yml --config p/security-audit --config p/golang --config p/python --metrics=off internal/ cmd/ sim/simulator/ sim/tests/` → `26` arquivos escaneados, `0` achados, `0` erros

---

## Estado Final

**APPROVED_WITH_LIMITATIONS**

**Limitações registradas:**
1. **CodeQL CLI indisponível localmente** (e o workflow `.github/workflows/ci.yml` analisa apenas `javascript-typescript`, não cobrindo Go/Python).
2. **`Mission01HTTPAdapter` validado via `httptest.Server`:** o contrato REST da Missão 01 (`/v1/*`, `FCRED`, `Idempotency-Key`) foi testado contra servidor mock fiel, sem execução ao vivo contra a instância PostgreSQL de `../core-zero-financial-core`.
