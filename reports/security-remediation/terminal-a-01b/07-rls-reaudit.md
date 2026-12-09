# 07 — Reauditoria de RLS e Contexto de Ator (`AUDIT-A-CRIT-007`)

- **Status final:** `FIXED_VERIFIED` (`c28c7b3d` + `e3181578`).
- **Severidade:** `CRITICAL` (P0).

## 1. Falha Adicional Descoberta Durante a Reauditoria `01B`

Embora `withRawTx` (`tx.go:75-105`) tivesse substituído a atribuição automática do antigo `withTx` (`c28c7b3d`), a inspeção profunda em `SECURITY-01B` revelou um **atalho residual crítico**:
- `services/financial-core/internal/ledger/types.go` (`normalizeActor` e `authorizeOwner`) convertia `Actor{}` vazio em `{Type: "api", ID: "system"}`.
- Em seguida, `services/financial-core/internal/ledger/rls_context.go` elevava `Type: "api"` para `{Type: "service", ID: "internal:system"}`.
- Qualquer transação iniciada com `Actor{}` omitido recuperava acesso administrativo de serviço sobre o banco.

## 2. Correção Fail-Closed (`e3181578`)

1. `normalizeActor` agora apenas normaliza `strings.TrimSpace` sem injetar `"api"` ou `"system"`; exige `actor.ID` não vazio.
2. `authorizeOwner` removeu a aceitação implícita de `"api"`.
3. `rls_context.go` removeu o caso `case "api":` — contexto de ator inválido/vazio agora **falha fechado** antes de abrir transação ou definir `SET LOCAL app.*` / `core_zero.*`.
4. Todas as suítes legadas e benchmarks internos passaram a declarar `Actor{Type: "service", ID: "..."}` explícito e documentado.

## 3. Matriz de Testes Executados em PostgreSQL 17.12 Real (`rls_failclosed_test.go`, `security-lab/tests`)

| Cenário testado | Resultado | Evidência |
| --- | --- | --- |
| `INSERT`/`UPDATE`/`DELETE`/leitura sem ator ou com `Actor{}` vazio | Bloqueado (erro fail-closed) | `internal/ledger` (`42.100s`, `-race`) PASS |
| Identidade inválida / troca de ator entre tenants (`alpha` vs `beta`) | `0` linhas e erro RLS `WITH CHECK` | `internal/ledger` + `security-lab/tests` (`4.121s`) PASS |
| Rollback & reutilização de conexão no pool `pgxpool` | Sem vazamento de `SET LOCAL` residual entre txs | `rls_failclosed_test.go` + `rls-portable-matrix.sql` PASS |
| Concorrência sob `-race` | `0` data races | `go test -race -count=1 ./...` PASS |
