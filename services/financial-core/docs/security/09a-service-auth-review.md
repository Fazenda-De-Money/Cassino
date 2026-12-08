# Revisão de Segurança — Autenticação de Serviços e Rotação de Chaves (09A + 09A.1)

## 1. Matriz de Autorização (Least Privilege)

| Principal / Credencial | `POST /v1/transfers` (`player -> *`) | `POST /v1/transfers` (`system:house -> PLAYER`) | `POST /v1/transfers` (`system:house -> system:*`) | `/v1/wallets`, `/v1/reservations` | `/v1/grants`, `/reverse`, `/reconciliations`, `/audit-events`, `/outbox-events`, `/metrics` |
| --- | --- | --- | --- | --- | --- |
| Anônimo / inválido | `401` | `401` | `401` | `401` | `401` |
| `RolePlayer` (JWT `sub`) | Apenas própria carteira | `403` | `403` | Próprias carteiras | `403` |
| `RoleService` (`CORE_ZERO_CLIENT_API_KEY` / JWT `service`) | Permitido | `403` | `403` | Permitido | `403` |
| **`RolePayoutService` (`CORE_ZERO_PAYOUT_API_KEY`)** | **`403`** | **Permitido (`201`)** | **`403`** | **`403`** | **`403`** |
| `RoleAdmin` (`CORE_ZERO_ADMIN_API_KEY`) | Permitido | Permitido | Rejeita `system:mint` | Permitido | Permitido |

## 2. Evidência e Testes Executados

- `internal/auth/rotation_test.go`: valida `ParseKeySet` (`kid1`, `kid2`, erro em formato inválido e `kid` duplicado), verificação estrita por `kid`, compatibilidade legada sem `kid` e rejeição de `kid` desconhecido ou segredo divergente.
- `internal/api/service_auth_negative_test.go`: valida negativamente que `CORE_ZERO_PAYOUT_API_KEY`:
  - executa `system:house -> PLAYER` (`201`);
  - recebe `403` para `player -> player`, `player -> house` e `house -> system:mint`;
  - recebe `403` em `/v1/wallets`, `/v1/owners/{owner_id}/wallet`, `/v1/wallets/{id}`, `/entries`, `/v1/reservations`, `/v1/grants`, `/v1/reconciliations`, `/v1/audit-events`, `/v1/outbox-events` e `/metrics`;
  - mantém compatibilidade regressiva para `AdminAPIKey` e bloqueio de `ClientAPIKey` ao debitar `system:house`.

## 3. Riscos Residuais

- Enquanto Terminal 2 e Terminal 4 operarem em ambiente local integrado com HS256, o segredo precisa ser compartilhado entre emissor e verificador; a transição para EdDSA conforme [ADR-0002](../adr/0002-service-auth-and-eddsa-migration.md) remove esse segredo compartilhado.
