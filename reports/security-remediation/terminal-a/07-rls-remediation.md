# 07 — Remediação RLS Fail-Closed e Contexto do Ator (Onda 0G)

- **Commit:** `c28c7b3d`
- **Achado:** `AUDIT-A-CRIT-007` (`FIXED_VERIFIED`).

## 1. Causa-Raiz Eliminada

Anteriormente, `dbActorFromContext` e `normalizeDBRole` (`services/financial-core/internal/ledger/rls_context.go`) aplicavam fallback implícito para role `"service"` (`"ledger-internal"`) quando `WithDBActor` não era propagado no `context.Context`, permitindo bypass efetivo das policies RLS em `withTx`.

## 2. Alterações Aplicadas

- **`services/financial-core/internal/ledger/rls_context.go`:**
  - Removido fallback implícito `"service"/"ledger-internal"` em `dbActorFromContext` e `default:` de `normalizeDBRole`.
  - Adicionado `writeActorForLedgerMutation` exigindo ator explícito validado (`system` com ID para liquidação interna ou identidade autenticada).
- **`services/financial-core/internal/ledger/tx.go`:**
  - `withRawTx` valida obrigatoriamente ator, role permitida e `actor.ID` **antes** de `BeginTx` e antes da aplicação de `set_config` local (`SET LOCAL`).
- **Callers de escrita atualizados:** `service.go`, `outbox.go`, `batch_transfer.go`, `audit_regression_test.go`.

## 3. Evidência de Regressão e Invariantes PostgreSQL

- Adicionados `services/financial-core/internal/ledger/rls_context_test.go` e `rls_failclosed_test.go` testando explicitamente:
  - Ausência de ator no contexto -> falha imediata antes da escrita.
  - Identidade/role inválida -> falha imediata fail-closed.
  - `INSERT` / `UPDATE` / `Rollback` e isolamento entre dois usuários sintéticos distintos.
  - Reutilização segura de conexão no pool (`SET LOCAL` escopado à transação).
- **Verificado:** `go test -race -count=1 ./internal/ledger` (**PASS**, `41.298s`) e `go test -race -count=1 ./security-lab/tests` (**PASS**, `2.991s`).
- `FORCE ROW LEVEL SECURITY` preservado em todas as tabelas; `cz_fc_runtime` sem `SUPERUSER`, `BYPASSRLS`, `CREATEDB` ou `CREATEROLE`.
