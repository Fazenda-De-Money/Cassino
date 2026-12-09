# 06 — Contenção da Autorização de Carteira no Financial Core (Onda 0F)

- **Commit:** `64eb56ca`
- **Achado:** `AUDIT-A-CRIT-006` (`FIXED_VERIFIED`).

## 1. Correção Aplicada (Camada HTTP, Scopes e Service)

| Camada | Arquivo | Alteração Executada |
|---|---|---|
| **HTTP Router / AuthZ** | `services/financial-core/internal/api/server.go` | `POST /v1/reservations/{id}/capture` e `POST /v1/reservations/{id}/release` passaram de `clientRoles` (incluía `RolePlayer`) para `settlementRoles` (`RoleService`, `RoleAdmin` apenas). |
| **RBAC Scopes** | `services/financial-core/internal/auth/scopes.go` | Removidos `ScopeReservationCapture` e `ScopeReservationRelease` de `DefaultScopesForRole(RolePlayer)`. |
| **Ledger Service (Defense-in-Depth)** | `services/financial-core/internal/ledger/service.go` | `CaptureReservation` e `ReleaseReservation` bloqueiam explicitamente `actor.Type == "player"` antes de abrir transação, retornando erro de autorização (`forbidden`). |

## 2. Regressão Verificada

- **Teste adicionado em `hardened_auth_integration_test.go`:** identidade sintética `RolePlayer` tentando `capture` ou `release` em reserva própria recebe `403 forbidden`, enquanto `RoleService` / `RoleAdmin` mantêm o fluxo esperado de liquidação.
- **Execução:** `go test -race -count=1 ./internal/api ./internal/auth ./internal/ledger` -> **PASS** (`14.215s`, `1.017s`, `41.298s`).
- Nenhum pagamento real, depósito ou saque foi adicionado.
