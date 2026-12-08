# Contrato de Autenticação entre Serviços, Escopos e Revogação (`CORE_ZERO` — Missão `06A`)

- **Escopo:** API Financial Core (`internal/auth`, `internal/api`, `cmd/core-zero`) em `core-zero-t01-nextgen`.
- **Modo local:** zero dinheiro real (`REAL_MONEY_ENABLED = FALSE`), somente loopback.

## 1. Contrato Obrigatório de Claims JWT (`Verifier`)

| Claim | Exigência | Rejeição Aplicada |
| --- | --- | --- |
| `iss` | Igual ao emissor configurado (`DefaultIssuer`) | `401 unauthorized` (`ErrInvalidToken`) |
| `aud` | Igual a `core-zero-financial-core` em modo endurecido | Tokens com `aud="core-zero-game-engine"` são explicitamente rejeitados (`401`) |
| `sub` | Obrigatório, não vazio, usado como `Actor.ID` (headers `X-Actor-ID` ignorados) | `401 unauthorized` |
| `exp` | Obrigatório e futuro (`exp > now`) | `401 unauthorized` |
| `nbf` | Se presente ou exigido, deve satisfazer `now >= nbf` (`ErrTokenNotYetValid`) | `401 unauthorized` |
| `jti` | Obrigatório quando `RequireJTI = true` (`ErrMissingJTI`) | `401 unauthorized` |
| `role` | Um de `player`, `service`, `payout_service`, `admin`, `auditor`, `reconciler` | `403 forbidden` fora das roles permitidas na rota |
| `scopes` | Lista explícita validada contra o escopo da rota quando `EnforceScopes = true` ou `len(scopes) > 0` | `403 insufficient_scope` |

## 2. Matriz de Papéis e Escopos Mínimos (`internal/auth/scopes.go` + `internal/api/server.go`)

| Papel | Escopos Padrão (`DefaultScopesForRole`) | Rotas Permitidas / Restrições |
| --- | --- | --- |
| `player` / `service` | `wallet:create`, `wallet:read`, `wallet:entries:read`, `ledger:transfer`, `ledger:tx:read`, `reservation:*` (`create/read/capture/release`) | Acesso restrito às próprias carteiras (BOLA + `FORCE RLS` via `owner_id = sub`) |
| `payout_service` | `ledger:payout` | Exclusivo para `POST /v1/transfers` de saída da casa (`RolePayoutService`) |
| `auditor` | `audit:read`, `reconcile:read`, `outbox:read` | Apenas `GET /v1/audit-events`, `GET /v1/reconciliations`, `GET /v1/reconciliations/{run_id}`, `GET /v1/outbox-events` (`403` em escritas) |
| `reconciler` | `reconcile:run`, `reconcile:read` | Apenas `POST /v1/reconciliations`, `GET /v1/reconciliations`, `GET /v1/reconciliations/{run_id}` (`403` em `/v1/audit-events` e `/v1/grants`) |
| `admin` | Todos os `19` escopos, incluindo `admin:grant`, `admin:reverse`, `admin:reservation:expire`, `metrics:read`, `admin:token:revoke` | Operações administrativas, `GET /metrics` e `POST /v1/auth/revocations` |

## 3. Revogação Autoritativa em PostgreSQL (`revoked_tokens`) e Fail-Closed

- **Persistência (`PGRevocationStore`):** consultas e gravações executam sob `fc_sec.set_tx_context` em `public.revoked_tokens` (sem depender exclusivamente de cache Redis).
- **Endpoint administrativo:** `POST /v1/auth/revocations` (requer `admin` + scope `admin:token:revoke`) persiste `jti`, `subject`, `reason`, `revoked_by`, `expires_at` e responde `201 {"status":"revoked","jti":...}`.
- **Comportamento Fail-Closed (`server.go:requireAccess`):**
  - `IsRevoked == true` -> `401 token_revoked`.
  - Erro no `RevocationStore` / indisponibilidade do banco -> **`503 revocation_unavailable`** (bloqueio estrito; validado em `TestHardenedTokenValidationScopesAndRevocation`).
- **Flags de ambiente em `cmd/core-zero/main.go`:**
  - `CORE_ZERO_REQUIRE_JTI`: ativa exigência de `jti` no `Verifier`.
  - `CORE_ZERO_ENFORCE_SCOPES`: exige `scopes` compatível com a rota mesmo sem scopes no payload.
  - `CORE_ZERO_ENABLE_REVOCATION_STORE`: conecta `PGRevocationStore` no runtime para checagem fail-closed por requisição.
- **Sigilo de logs:** teste `TestHardenedTokenValidationScopesAndRevocation` captura o stream JSON de `slog` e confirma zero vazamento de segredos JWT, API keys ou tokens brutos.
