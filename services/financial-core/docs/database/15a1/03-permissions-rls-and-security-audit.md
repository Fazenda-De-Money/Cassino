# Matriz de Permissões, Políticas RLS e Auditoria de Segurança — Missão 15A.1

- **Evidências reais:** `.runtime-nextgen/pgdata-15a1/reports/security-audit.json` (`11/11 PASS`) e `.runtime-nextgen/pgdata-15a1/reports/rls-matrix.json` (`20/20 PASS`, `tls_sql_failed=0`).

---

## 1. Matriz de Roles (`cz_fc_*`)

Todas as 8 roles `cz_fc_*` possuem `rolsuper = false`, `rolbypassrls = false`, `rolcreatedb = false`, `rolcreaterole = false`, `rolreplication = false` (`V01 PASS`) e zero memberships transitivas indevidas (`V02 PASS`).

| Role | Tipo / Flags | Escopo e Privilégios Mínimos |
|---|---|---|
| `cz_fc_owner` | `NOLOGIN`, `NOINHERIT` | Owner das 13 tabelas, 3 sequências, 7 funções e schemas `fc_sec`/`presentation`. |
| `cz_fc_migrator` | `LOGIN`, `INHERIT`, membro de `cz_fc_owner` | Único executor de `cmd/migrate` e DDL via `MIGRATION_DATABASE_URL` (`verify-full`). |
| `cz_fc_runtime` | `LOGIN`, `NOINHERIT` | `SELECT`/`INSERT` em contábeis/audit, `UPDATE` restrito por coluna, `presentation.*` via RLS. Bloqueado de `schema_migrations` e DDL. |
| `cz_fc_auditor` | `LOGIN`, `NOINHERIT` | `SELECT` read-only em tabelas auditadas + `presentation.*` com contexto RLS `auditor`. |
| `cz_fc_reconciler` | `LOGIN`, `NOINHERIT` | `SELECT` contábil + `INSERT` apenas em `reconciliation_runs`, `outbox_events`, `audit_events`. |
| `cz_fc_readonly` | `LOGIN`, `NOINHERIT` | `SELECT` em tabelas de leitura `public` (sem `revoked_tokens`/`idempotency_keys`) + `presentation.*`. |
| `cz_fc_backup` | `LOGIN`, `NOINHERIT` | `CONNECT` + `USAGE` + `SELECT` (tabelas/sequências de dados) para backup lógico dedicado. |
| `cz_fc_monitor` | `LOGIN`, `NOINHERIT`, membro de `pg_monitor` | Apenas telemetria do sistema (`pg_stat_*`); **negado (`42501`)** em tabelas de dados e `fc_sec.*`. |

---

## 2. Inventário RLS (`12/12` `FORCE RLS` · `48` Policies), Funções e `DEFAULT PRIVILEGES`

- **Schema `public` (`10` tabelas `FORCE RLS`, `40` policies preservadas intactas):**
  - `accounts` (4), `wallets` (4), `ledger_entries` (3), `ledger_transactions` (3), `wallet_reservations` (4), `idempotency_keys` (4), `outbox_events` (5), `audit_events` (4), `reconciliation_runs` (4), `revoked_tokens` (5).
- **Schema `presentation` (`2` tabelas `FORCE RLS`, `8` policies inline via `000008`):**
  - `demo_catalog_entries` (`SELECT` para runtime/auditor/readonly; `INSERT`/`UPDATE`/`DELETE` apenas `cz_fc_runtime` com `app.actor_role IN ('service','admin','system')`).
  - `asset_references` (4 policies idênticas separadas por operação).
- **Funções (`V06 PASS`):** `7` funções próprias (`forbid_mutation`, `enforce_same_xact_entry`, `guard_wallet_identity`, `verify_ledger_transaction_balanced`, `fc_sec.current_actor_role`, `fc_sec.current_actor_id`, `fc_sec.set_tx_context`), **0 `SECURITY DEFINER`**, **7/7 com `search_path=""`**, e `EXECUTE` de `PUBLIC` explicitamente revogado na `000009` (`V07 PASS`).
- **Default Privileges (`V08 PASS`):** 2 regras globais (`defaclnamespace = 0`, `defaclobjtype = 'f'`) para `cz_fc_owner` e `cz_fc_migrator` revogando `EXECUTE` de `PUBLIC`, comprovado no teste `TestNativePGDefaultPrivilegesAndPresentationSchema` (`sel=42501 ins=42501`).

---

## 3. Auditoria de Segurança (`V01`–`V11`) e Matriz Real (`A01`–`A20`)

### Resultado do `make db-audit` (`security-audit.sh`)
- `V01`..`V11`: **11/11 `PASS`** (`V01` roles `8/8`, `V02` sem memberships transitivas, `V03` `10/10` + `2/2` `FORCE RLS`, `V04` `40` + `8` policies sem `true`/`public`, `V05` owner `cz_fc_owner`, `V06` 0 `SECURITY DEFINER`, `V07` `PUBLIC` bloqueado, `V08` 2 entradas globais `pg_default_acl`, `V09` 0 views/matviews/foreign tables inseguros, `V10` 0 `TRUNCATE`/`TRIGGER`/`REFERENCES`, `V11` zero `trust` em `pg_hba.conf`, `ssl=on`, `SCRAM-SHA-256`, probe TLS `verify-full` `cz_fc_monitor|true`).

### Matriz Executada (`make db-test` -> `go test -race` + probes TLS `verify-full`)

| Caso | Escopo Validado (Roles Reais) | Resultado Medido (`rls-matrix.json`) | Status |
|---|---|---|---|
| `A01`–`A03` | Sem JWT (`401`), sem contexto (`rt=0 ro=0`), role/id inválidos (`22023`) | Rejeitados (`tls_sql=PASS`) | `PASS` |
| `A04`–`A06` | Isolamento horizontal Player A vs Player B (`wallets`) | `A->A` OK; `A->B`/`B->A` `ErrWalletNotFound` | `PASS` |
| `A07`–`A10` | Bloqueio `owner_id`, `SET ROLE`, `cz_fc_monitor`/`backup`, view/`schema_migrations` | Todos negados com `SQLSTATE 42501` | `PASS` |
| `A11`–`A13` | `INSERT`/`UPDATE`/`DELETE` indevidos em `wallets`/`ledger`/`audit`/`presentation` | Bloqueados (`42501` / 0 linhas) | `PASS` |
| `A14`–`A15` | `MaxConns=1` alternância concorrente (`errs=0`) + cancel/rollback | `guc=""` (zero vazamento entre sessões) | `PASS` |
| `A16`–`A20` | Revogação `503`/`401`, JWT expirado, `aud`, escopo `403`, pool fechado | Fail-closed (`503 revocation_unavailable`) | `PASS` |
