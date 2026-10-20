# Reconciliação de Auditorias — Terminal 2 vs Terminal 4

- **Worktree T2:** `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine` (`feat/t02-pr-001-audit-reconciliation`)
- **Referências comparadas:**
  - Auditoria T2: `docs/audit/02-pr-audit.md` (`AUD-001`..`AUD-009`)
  - Auditoria T4: `/home/curto-circuito/Documentos/DEV/core-zero/docs/security/independent-pr-audit-report.md` (`AUD-001`..`AUD-018`)
- **Política aplicada:** Nenhum `git merge` ou `git cherry-pick` automático foi executado sobre branches de outros terminais. Todas as versões permanecem preservadas localmente para revisão integrada.

---

## 1. Mapa de Sobreposição (`internal/ledger/ledger.go` e `internal/engine/engine.go`)

| Tema | Achado T2 (`02-pr-audit.md`) | Achado T4 (`independent-pr-audit-report.md`) | Classificação |
| --- | --- | --- | --- |
| **Reserva duplicada por `round_id` e cross-player em `internal/ledger/ledger.go`** | `AUD-001` (`P0`): `ErrReservationAlreadyExists`, `ErrReservationOwnerMismatch`, `ErrInvalidOwner`, checagem prévia de `idemKey != ""` e bloqueio de `system:*` | `AUD-001` (`P0`): `ErrReservationMismatch`, rejeição de `roundID` duplicado com `ErrIdempotencyConflict`, checagem de `res.PlayerID != playerID \|\| res.RoundID != roundID` | **Parcialmente equivalente + Conflitante em sentinelas** |
| **Crash recovery em `StateCreated` e falha em `CancelReserve` (`internal/engine/engine.go`)** | `AUD-002` (`P0`): `ErrRoundInProgress` no reenvio `CREATED`/`RESERVED`, compensação se `Save(RESERVED)` falhar, `CancelReserve` defensivo no recovery de `StateCreated` tolerando `wallet.ErrReservationNotFound` | `AUD-002` (`P0`): propagação de erro em `cancelReservedRound` quando `CancelReserve` falha, recovery de `StateCreated` tolerando `ledger.ErrReservationNotFound` ou `wallet.ErrRemoteNotFound`, escalando falhas para `StateReconciliationRequired` | **Complementar + Conflitante na estratégia de transição de `StateCreated`** |
| **Sintaxe YAML e patterns do `.semgrep/core-zero-rules.yml`** | `AUD-006` (`P1`): aspas simples na linha do `listen` e patterns `import $X / * as $X / { ... }` | `AUD-006` (`P1`): mesma correção + ajuste de regex de comparação não-constante | **Equivalente / Complementar** |
| **Segurança do RNG, AuditLog, Verifier, HTTPAdapter, Striped Locks, `Identity()`, Simulador** | `AUD-003`..`AUD-005`, `AUD-007`..`AUD-009` (exclusivos do escopo Go/Python T2) | `AUD-003`..`AUD-005`, `AUD-007`..`AUD-018` (foco TS/SQLite/Backoffice `src/`, `apps/backoffice/`) | **Disjunto / Complementar** |

---

## 2. Análise Detalhada das Diferenças e Riscos de Regressão

### 2.1 `internal/ledger/ledger.go` (T2 `AUD-001` vs T4 `AUD-001`)
- **Divergência 1 (Erros sentinelas):**
  - T2 define `ErrReservationAlreadyExists` (para segunda reserva no mesmo `roundID` com outra chave) e `ErrReservationOwnerMismatch` (para troca de `playerID` ou `roundID`).
  - T4 esperava `ErrIdempotencyConflict` (sobrepondo semântica de colisão de chave com colisão de `roundID`) e `ErrReservationMismatch`.
  - **Estratégia de consolidação:** Manter `ErrReservationAlreadyExists` e `ErrReservationOwnerMismatch` (semanticamente precisos; `ErrIdempotencyConflict` deve ficar reservado à reutilização da *mesma* `idempotencyKey` com payload diferente). Na consolidação final da repo raiz, alias `var ErrReservationMismatch = ErrReservationOwnerMismatch` pode ser adicionado se algum teste T4 externo ainda referenciar esse nome.
- **Divergência 2 (`system:*` e `idemKey == ""`):**
  - Correção exclusiva T2: `validatePlayerID` impede abertura/uso de reserva com `owner_id` de sistema (`system:house`, `system:mint`) e valida `idemKey != ""` antes do cache. Deve ser preservada integralmente.

### 2.2 `internal/engine/engine.go` (T2 `AUD-002` vs T4 `AUD-002`)
- **Testes presentes na baseline:**
  - `TestRegression_AUD002_CreatedCrashReleasesOrphanedReserveAndRetryReturnsError` (em `internal/engine/audit_regression_test.go`, linha 39)
  - `TestRecoverPendingRoundsAuditRegressions` (em `internal/engine/adversarial_recovery_test.go`, linha 255 — preservado do trabalho conjunto com T4)
  - **Nota sobre duplicidade funcional:** Ambos testam recuperação de `StateCreated` com reserva órfã no ledger em memória, porém `audit_regression_test.go` testa também `ErrRoundInProgress` no reenvio síncrono de `PlayRound`, enquanto `adversarial_recovery_test.go` testa falha de `CancelReserve` sobre `StateReserved`. Mantidos ambos até revisão integrada porque cobrem asserções complementares sem conflito.
- **Diferença de comportamento no `StateCreated` quando `CancelReserve` falha:**
  - Na versão T2 inicial (`engine.go:304-308`), o registro permanecia em `StateCreated` com `LastError` preenchido e `rep.ReconciliationPending++`.
  - Na revisão T4 (`02-pr-audit` vs `independent-pr-audit-report.md`), o registro escalava de `StateCreated` para `StateReconciliationRequired`.
  - **Estratégia adotada na PR-T02-006:** Unificar de forma segura: permitir `StateCreated -> StateReconciliationRequired` e `StateReserved -> StateReconciliationRequired` na máquina de estados, e permitir `StateReconciliationRequired -> StateCancelled` **exclusivamente quando `Outcome == nil`** (bloqueando estritamente `Outcome != nil -> StateCancelled`). Assim, falhas de cancelamento em `StateCreated`/`StateReserved` ficam visíveis em `RECONCILIATION_REQUIRED` sem jamais permitir cancelamento de rodada já sorteada.

### 2.3 `Mission01HTTPAdapter` e `ErrRemoteNotFound`
- T4 observou que `StateCreated` recovery também deve tolerar `wallet.ErrRemoteNotFound` (404 no endpoint `/release` caso a reserva não tenha sido criada remotamente). A PR-T02-003 e a PR-T02-006 incorporam essa tolerância de forma explícita usando `wallet.ErrReservationNotFound` e `wallet.ErrRemoteNotFound`.
