# Handoff de Integração Local Controlada — Financial Core Endurecido (`:8180`, Missão `07A`)

- **Alvo experimental:** `core-zero-t01-nextgen` via `scripts/nextgen/hardened-runtime.sh`.
- **Ambiente estável preservado:** `127.0.0.1:8080`, PostgreSQL `:5432` e Redis `:6379` permanecem isolados e intactos (não reutilizar suas portas nem suas credenciais).
- **Documentos cruzados validados:**
  - Terminal 2 (`core-zero-t02-game-engine/docs/integration/06b-service-auth-handoff.md`): `:8081` exige `aud="core-zero-game-engine"` e removeu Confused Deputy (chama Financial Core apenas com credenciais próprias de serviço, sem encaminhar JWT de jogador).
  - Terminal 3 (`core-zero-t03-shell-04a/docs/security/06c-security-validation-summary.md`): BFF `player.localhost:3302` e `admin.localhost:3310` mantêm isolamento estrito de audiência (`FINANCIAL_CORE_AUDIENCE_FORBIDDEN` ao validar fronteira `:8081`).

## 1. URLs e Portas Loopback Autorizadas

| Serviço Experimental | Endereço Loopback | Papel DB / Config | Observação |
| --- | --- | --- | --- |
| API Financial Core Hardened | `http://127.0.0.1:8180` | `CORE_ZERO_REQUIRE_HARDENED_DB_ROLE=true` | Bind exclusivamente `127.0.0.1` |
| Health / Readiness | `GET http://127.0.0.1:8180/healthz` e `/readyz` | Públicos (`200 ok` / `ready`) | Não expor fora do host |
| PostgreSQL 17 Hardened | `127.0.0.1:5436` (`corezero_06a`) | Runtime `cz_fc_runtime` (`NOBYPASSRLS`) | Migrations via `cz_fc_migrator`; proibido `:5432` |
| Redis Experimental | `127.0.0.1:6380` | Fail-open para cache de metadados não financeiros | Proibido `:6379` |

## 2. Contrato de Autenticação, `aud`, Scopes e Revogação (`:8180`)

- **Issuer obrigatório (`iss`):** `core-zero-pam` (`CORE_ZERO_TOKEN_ISSUER=core-zero-pam`).
- **Audience estrita (`aud`):** `core-zero-financial-core` (`CORE_ZERO_TOKEN_AUDIENCE=core-zero-financial-core`). Tokens emitidos para T2 (`aud="core-zero-game-engine"`) ou qualquer outro serviço são rejeitados com `401 unauthorized`.
- **Claims obrigatórias:** `sub` (identidade usada em RLS e auditoria; headers `X-Actor-ID` ignorados), `exp` futuro, `nbf` válido (se presente), `jti` obrigatório (`CORE_ZERO_REQUIRE_JTI=true`), `role` e `scopes` (`CORE_ZERO_ENFORCE_SCOPES=true`).
- **Scopes de leitura e operação:**
  - `player` / `service`: leitura `wallet:read`, `wallet:entries:read`, `ledger:tx:read`, `reservation:read`; escrita `wallet:create`, `ledger:transfer`, `reservation:create/capture/release` (com `FORCE RLS` por `owner_id = sub`).
  - `payout_service`: exclusivamente `ledger:payout` em `POST /v1/transfers` (saída de `system:house`).
  - `auditor` / `reconciler`: leitura somente via `audit:read`, `reconcile:read`, `outbox:read` (`reconciler` adiciona `reconcile:run` em `POST /v1/reconciliations`).
  - `admin`: `admin:grant`, `admin:reverse`, `admin:reservation:expire`, `metrics:read`, `admin:token:revoke`.
- **Requisitos de revogação:** todo JWT deve conter `jti` único. Administradores revogam via `POST /v1/auth/revocations` (`201`, escopo `admin:token:revoke`), persistido em `public.revoked_tokens` (PostgreSQL).
- **Segredos locais:** nunca versionar nem enviar segredos em documentação ou chat; em execuções locais, `hardened-runtime.sh` gera material sintético efêmero em `.runtime-nextgen/hardened-8180.env` (`chmod 0600`, fora do Git).

## 3. Comportamento em Falhas

| Condição | HTTP | Código JSON | Semântica |
| --- |---:|---|---|
| Token ausente, `iss`/`aud` errado (ex. `core-zero-game-engine`), expirado, `nbf` futuro ou sem `jti` | `401` | `unauthorized` | Rejeição imediata na borda HTTP |
| `jti` presente em `public.revoked_tokens` válido | `401` | `token_revoked` | Bloqueio autoritativo em Postgres |
| `RevocationStore` / PG indisponível na checagem de `jti` | `503` | `revocation_unavailable` | **Fail-closed estrito** (nunca aprova token sem validar revogação) |
| Role sem permissão ou acesso cross-player (BOLA / `FORCE RLS` `42501`) | `403` | `forbidden` | Zero vazamento de existência de carteira |
| Role válida sem scope requerido na rota | `403` | `insufficient_scope` | Requer scope explícito na claim `scopes` |
| Conflito de payload em `Idempotency-Key` / dupla reversão | `409` | `idempotency_conflict` / `state_conflict` | Preserva linearizabilidade do ledger |
| Saldo insuficiente ou violação contábil | `422` | `insufficient_funds` | Bloqueado no domínio e `CHECK` SQL |

## 4. Inicialização, Saúde e Encerramento

```bash
cd /home/curto-circuito/Documentos/DEV/core-zero-t01-nextgen
./scripts/nextgen/hardened-runtime.sh start   # Sobe PG :5436 (cz_fc_runtime), Redis :6380 e API :8180
./scripts/nextgen/hardened-runtime.sh health  # Valida synchronous_commit=on, rolsuper/rolbypassrls=f, PONG, /healthz e /readyz
./scripts/nextgen/hardened-runtime.sh status  # UP ou DOWN
./scripts/nextgen/hardened-runtime.sh stop    # Encerra :8180, :6380 e :5436 preservando :8080/:5432/:6379
```
