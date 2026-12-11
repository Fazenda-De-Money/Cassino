# 10 — PostgreSQL 17.12, Contexto de Ator e RLS (`FORCE RLS`)

Executado em instância PostgreSQL `17.12` descartável (`127.0.0.1:19438`, `scram-sha-256`), sem tocar na instância compartilhada `:5438`.

## 1. Inventário de Tabelas, RLS e Roles
Aplicadas as 10 migrations (`000001` a `000010`) via `cmd/migrate -action=apply` (10/10 checksums SHA-256 confirmados):

| Métrica | Valor Medido (`PG 17.12`) | Observação Técnica |
| --- | --- | --- |
| Total de tabelas (`public` + `presentation`) | **13** | 11 em `public`, 2 em `presentation` |
| Tabelas com `ENABLE + FORCE ROW LEVEL SECURITY` | **12** | `accounts`, `wallets`, `ledger_transactions`, `ledger_entries`, `wallet_reservations`, `idempotency_keys`, `outbox_events`, `reconciliation_runs`, `audit_events`, `revoked_tokens`, `presentation.demo_catalog_entries`, `presentation.asset_references` |
| Tabela sem RLS | **1** (`public.schema_migrations`) | Metadado interno do controle de migrations. `has_table_privilege('cz_fc_runtime', 'public.schema_migrations', 'SELECT') = false` |
| Políticas RLS totais | **67** | `57` em `public` + `10` em `presentation` (evolução do baseline 48 com migrations `000008` e `000010`) |
| Roles `cz_fc_*` | **8** | `0` com `rolsuper`, `rolbypassrls`, `rolcreatedb` ou `rolcreaterole` (`PRIV_ESC_ROLES=0`); `cz_fc_owner` com `rolcanlogin=false` |

## 2. Testes de Isolamento de Identidades e Contexto `fc_sec` (`cz_fc_runtime`)
Validado por SQL direto em PostgreSQL `17.12` (`:19438`) e pela suíte Go `-race` (`./internal/...`, `./migrations`, `./security-lab/tests`):
1. **Sem contexto (`app.actor_role` / `app.actor_id` vazios):** `SELECT count(*) FROM public.wallets` = **0** (comportamento *fail-closed*).
2. **Ator sintético A (`fc_sec.set_tx_context('player', 'syn_identity_a')`):** `wallets = 1` (apenas `syn_identity_a`), `ledger_entries = 1` (apenas lançamentos da conta A).
3. **Troca de ator dentro da transação (`syn_identity_b`):** `wallets = 1` (apenas `syn_identity_b`).
4. **Após `ROLLBACK` / reuso de conexão:** `SELECT count(*) FROM public.wallets` = **0** (sem vazamento de GUC entre transações reutilizadas no pool).
5. **`CORE_ZERO_REQUIRE_HARDENED_DB_ROLE=true`:** impede inicialização com role `postgres` ou `BYPASSRLS` (comprovado no `core-zero` na porta `:19080` conectado como `cz_fc_runtime`).
