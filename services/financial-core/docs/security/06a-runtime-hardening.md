# Hardening de Runtime do Financial Core (`CORE_ZERO` — Missão `06A`)

- **Worktree experimental:** `/home/curto-circuito/Documentos/DEV/core-zero-t01-nextgen` (base `2b6250c`, `PR-T01-039..044`).
- **Preservação do ambiente estável:** `127.0.0.1:8080`, PostgreSQL `:5432` e Redis `:6379` não foram migrados (`healthz={"status":"ok"}`, `readyz={"postgres":"up","redis":"up","status":"ready"}`, `roles=1`, `policies=0`, `rls_enabled=0`).

## 1. Inventário Real (Etapa 1): Estável `:5432` vs Hardened `:5436`

| Dimensão | Estável (`127.0.0.1:5432`) | Experimental Hardened (`127.0.0.1:5436` / `corezero_06a`) |
| --- | --- | --- |
| Roles de aplicação | `1` (`postgres`, `super/bypassrls/createrole/createdb = t/t/t/t`) | `5` roles `cz_fc_*` com `f/f/f/f` (`NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`) |
| Owner das tabelas | `postgres` nas `10` tabelas | `cz_fc_owner` (`NOLOGIN`) em `11` tabelas (`10` domínio + `schema_migrations`) + schema `fc_sec` |
| `ENABLE` / `FORCE RLS` | `0` tabelas (`rowsecurity=f`, `forcerowsecurity=f`) | `10/10` tabelas de domínio com `t/t` (`schema_migrations` em `f/f`) |
| Policies RLS | `0` policies | `40` policies granulares sobre `cz_fc_runtime`, `cz_fc_auditor`, `cz_fc_reconciler` |
| Funções e `search_path` | `3` funções sem `search_path` explícito | `7` funções `SECURITY INVOKER` com `SET search_path = ''` |

## 2. Separação de Papéis PostgreSQL e Menor Privilégio (`000004`)

| Role | `LOGIN` | Responsabilidade | Limites Impostos no Banco (`000004`) |
| --- | --- | --- | --- |
| `cz_fc_owner` | `NOLOGIN` | Dona de tabelas, sequências, triggers e `fc_sec` | Sem login direto; impede DDL por sessões de runtime |
| `cz_fc_migrator` | `LOGIN` | Execução de `migrations.Apply` e `RollbackVersion` | Membra `cz_fc_owner WITH INHERIT TRUE`; uso exclusivo de `MIGRATION_DATABASE_URL` |
| `cz_fc_runtime` | `LOGIN` | Operação transacional da API Financial Core | `SELECT/INSERT` + `UPDATE` restrito por coluna (`wallets`, `accounts`, `wallet_reservations`, `outbox_events`, `revoked_tokens`, `idempotency_keys`); zero `DELETE` em ledger/audit; zero acesso a `schema_migrations` |
| `cz_fc_auditor` | `LOGIN` | Leitura de trilhas de auditoria e reconciliação | `SELECT` em `accounts`, `wallets`, `ledger_*`, `reconciliation_runs`, `audit_events`, `outbox_events`, `revoked_tokens` |
| `cz_fc_reconciler` | `LOGIN` | Leituras contábeis + registro de reconciliação | `SELECT` contábil + `INSERT` apenas em `reconciliation_runs`, `outbox_events`, `audit_events` |

## 3. Hardening no Binário (`cmd/core-zero` e `internal/ledger`)

1. **`MIGRATION_DATABASE_URL` & Flags de Inicialização (`cmd/core-zero/main.go`):**
   - `MIGRATION_DATABASE_URL`: conecta exclusivamente como `cz_fc_migrator` para aplicar migrations quando `CORE_ZERO_SKIP_MIGRATIONS` não está ativa e fecha o pool imediatamente após `migrations.Apply`.
   - `CORE_ZERO_SKIP_MIGRATIONS`: impede tentativa de DDL pelo pool de runtime (`cz_fc_runtime`).
   - `CORE_ZERO_REQUIRE_HARDENED_DB_ROLE`: exige `ledger.VerifyRuntimeRoleHardened` no startup, abortando caso `current_user` possua `rolsuper`, `rolbypassrls`, `rolcreaterole` ou `rolcreatedb`.
2. **Triggers e Proteção de Schema (`000004`):**
   - `SET search_path = ''` aplicado nas 3 funções de trigger legadas (`forbid_mutation`, `enforce_same_xact_entry`, `verify_ledger_transaction_balanced`) e nas 4 novas funções (`guard_wallet_identity`, `fc_sec.current_actor_role`, `fc_sec.current_actor_id`, `fc_sec.set_tx_context`).
   - `REVOKE CREATE ON SCHEMA public FROM PUBLIC` e `REVOKE ALL ON ALL TABLES/SEQUENCES IN SCHEMA public FROM PUBLIC`.
   - `guard_wallet_identity()` impede mutação de `wallets.owner_id`, `wallets.owner_type` e `wallets.currency` (`ERRCODE '42501'`).

## 4. Comparativo Baseline vs Hardened (`N = 120` Transferências HTTP)

Medido em `TestHardenedFinancialIntegrityAndBaselineComparison` (`internal/api/hardened_auth_integration_test.go`) contra PG17 local com `synchronous_commit=on`:

| Perfil | `p50` | `p95` | Vazão (`ops/s`) | Overhead de Segurança Incluído |
| --- | --- | --- | --- | --- |
| **Baseline** (`postgres`, API key) | `3.537 ms` | `4.188 ms` | `273.5 ops/s` | Sem `FORCE RLS`, sem `SET LOCAL`, sem lookup em `revoked_tokens` |
| **Hardened** (`cz_fc_runtime`, JWT + `FORCE RLS` + revogação PG) | `5.859 ms` | `6.759 ms` | `166.9 ops/s` | Validação `iss`/`aud`/`nbf`/`jti`/scopes + `IsRevoked` + `fc_sec.set_tx_context` + `40` policies RLS |

- O custo adicional observado (`+2.32 ms` no `p50`, dentro da faixa sub-10ms local) mantém todas as garantias ACID, idempotência, concorrência (`20/20` goroutines) e `RunReconciliation` (`PASSED`, `DiscrepancyCount=0`).
