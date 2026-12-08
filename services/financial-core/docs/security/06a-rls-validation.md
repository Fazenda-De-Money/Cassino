# Validação de RLS, Contexto Transacional e Isolamento de Pool (`CORE_ZERO` — Missão `06A`)

- **Migrations avaliadas:** `000004_security_hardening_roles_and_triggers` e `000005_enable_force_rls_policies`.
- **Escopo:** runtime `cz_fc_runtime`, auditor `cz_fc_auditor`, reconciler `cz_fc_reconciler` sob PostgreSQL 17 real (`ENABLE` + `FORCE ROW LEVEL SECURITY`).

## 1. Cobertura de `FORCE RLS` nas 10 Tabelas de Domínio

Inventário confirmado via `./scripts/nextgen/hardened-pg.sh inventory` (`corezero_06a` em `127.0.0.1:5436`):

| Tabela (`public.*`) | Owner | `ENABLE` / `FORCE` | Regra Central das Policies (`40` no total) |
| --- | --- | --- | --- |
| `accounts` | `cz_fc_owner` | `t` / `t` | Runtime lê por `owner_id` (via `wallets`) ou papéis internos; `INSERT/UPDATE` apenas `service`/`admin`/`system` |
| `wallets` | `cz_fc_owner` | `t` / `t` | `player` lê somente carteiras cujo `owner_id = fc_sec.current_actor_id()`; mutações restritas a `service`/`payout_service`/`admin`/`system` |
| `ledger_transactions` | `cz_fc_owner` | `t` / `t` | Append-only; `player` enxerga transações associadas a suas carteiras via `ledger_entries -> wallets` |
| `ledger_entries` | `cz_fc_owner` | `t` / `t` | Append-only; filtro por titularidade de `wallet_id` para `player` |
| `wallet_reservations` | `cz_fc_owner` | `t` / `t` | `player` enxerga origem/destino próprios; captura/release por papéis de serviço (`cz_fc_reconciler` só leitura) |
| `idempotency_keys` | `cz_fc_owner` | `t` / `t` | Exclusiva para `service`, `payout_service`, `admin`, `system` (`0` acesso para `player`) |
| `outbox_events` | `cz_fc_owner` | `t` / `t` | Leituras de runtime/auditor/reconciler; `INSERT` inclui `reconciler` e papéis de serviço |
| `audit_events` | `cz_fc_owner` | `t` / `t` | Append-only; bloqueada para `player`; `INSERT` de runtime inclui `reconciler` e papéis de serviço |
| `reconciliation_runs` | `cz_fc_owner` | `t` / `t` | Leitura para auditor/reconciler/admin/service; escrita para `reconciler`/`admin`/`service`/`system` |
| `revoked_tokens` | `cz_fc_owner` | `t` / `t` | Lookup por `service`/`admin`/`auditor`/`system`; `INSERT`/`UPDATE`/`DELETE` restritos a `admin`/`service`/`system` |

## 2. Propagação Segura em `pgxpool` (`SET LOCAL` + `fc_sec.set_tx_context`)

- **Mecanismo (`internal/ledger/rls_context.go` & `internal/ledger/tx.go`):**
  1. `WithDBActor(ctx, actor)` injeta `app.actor_role` e `app.actor_id` no `context.Context`.
  2. Toda transação (`withTx`, `withRawTx`, `withActorReadTx`) executa `SELECT fc_sec.set_tx_context($1, $2)`, que valida a role permitida (`player`, `service`, `payout_service`, `admin`, `auditor`, `reconciler`, `system`), valida tamanho/presença de `actor_id` e aplica `pg_catalog.set_config(..., ..., true)` (`is_local = true`).
  3. As 14 leituras e queries diretas legadas em `service.go`, `reconciliation.go` e `outbox.go` foram migradas para transações com contexto explícito (sem queries fora de transação no pool `cz_fc_runtime`).
  4. Falhas de RLS/permissão (`SQLSTATE 42501`) no banco são convertidas em `domain.ErrUnauthorizedOwnership` (`403 forbidden`).

## 3. Evidências Executadas em PG17 Real

| Teste / Rotina | O que Prova | Resultado Verificado |
| --- | --- | --- |
| `TestHardenedRuntimeRolePrivilegesAndSchemaAudit` (`internal/ledger`) | `VerifyRuntimeRoleHardened` rejeita `postgres` e aprova `cz_fc_runtime`; `cz_fc_runtime` sem acesso a `schema_migrations` e sem DDL; triggers com `search_path=""`; `auditor` negado em escrita | `PASS` |
| `TestHardenedRLSPlayerIsolationAndTampering` (`internal/ledger`) | Contexto `player` A bloqueia leitura/escrita em `player` B (`ErrWalletNotFound` / `0` linhas); transação sem `fc_sec.set_tx_context` lê `0` linhas (`FAIL CLOSED`); adulteração direta de `wallets.owner_id`, `UPDATE ledger_entries` e `DELETE audit_events` bloqueados (`42501`/`55000`) | `PASS` |
| `TestHardenedPoolContextIsolationAndRollback` (`internal/ledger`) | 24 alternâncias concorrentes em pool `MaxConns=1` entre `player` A, `player` B e transação anônima sem vazamento de GUCs (`current_setting(..., true)` vazio após commit/rollback) | `PASS` (`-race`) |
| `TestHardenedMigrationRollbackAndBackupRestore` (`internal/ledger`) | `pg_dump -Fc` + `pg_restore` preserva `FORCE RLS` e saldos sob `cz_fc_runtime`; `RollbackVersion` `000005` -> `000004` -> `Apply` limpa | `PASS` |
| `./scripts/nextgen/hardened-pg.sh backup` & `restore-verify` | Dump SHA-256 + restore em `corezero_06a_restored` confirma `10 tabelas FORCE RLS` | `PASS` |
| `./security-lab/rls/lab_lifecycle.sh` + `go test -race -count=1 ./security-lab/...` | Não regressão da matriz de 8 identidades e pool do laboratório `05B` | `PASS` (`1.905s`) |
