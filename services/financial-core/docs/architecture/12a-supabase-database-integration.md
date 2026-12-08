# Integração Experimental Database-Only com Supabase PostgreSQL (`CORE_ZERO` — Missão `12A`)

- **Escopo:** `SUPABASE_DATABASE_ONLY = TRUE`, `FRONTEND_DEPLOYMENT = FALSE`, `BACKEND_DEPLOYMENT = FALSE`, `REMOTE_CODE_PUBLICATION = FALSE`, `REAL_MONEY_ENABLED = FALSE`.
- **Projeto alvo (aguardando criação/confirmação explícita):** organização `nwuoaknmmrlgxkzdzunv`, projeto `core-zero-db`, plano `FREE`.
- **Serviços locais preservados intactos:** estável (`:8080`, PG `:5432`, Redis `:6379`) e experimental endurecido (`:8180`, PG `:5436`, Redis `:6380`).

## 1. Inventário Real de Persistência (`T1` / `T2` / `T3`)

| Módulo / Worktree | Engine / Persistência Atual | Objetos / Escopo | Estratégia `12A` |
|---|---|---|---|
| **T1 (`core-zero-t01-nextgen`)** | PostgreSQL 17 (`pgx/v5`) | Schemas `public` (`10` tabelas `FORCE RLS` + `schema_migrations`, `3` sequences, `40` policies, `6` triggers) e `fc_sec` (`3` funções `SECURITY INVOKER`, `SET search_path = ''`); `5` roles `cz_fc_*`; `0` extensões exigidas | **Alvo único do `core-zero-db`** (migrations `000001..000007`) |
| **T2 (`core-zero-t02-game-engine`)** | Go stdlib + WAL local em disco (`internal/ledger`, `internal/engine`) | Sem PostgreSQL nem dependências SQL externas | Permanece local (zero alterações) |
| **T3 (`core-zero-t03-unified-07c`)** | `apps/player`: stateless BFF; `apps/backoffice`: `node:sqlite` (`apps/backoffice/src/db/schema.ts`) | `23` tabelas SQLite (`users`, `sessions`, `ledger_entries` local PAM etc.) | Permanece em SQLite local; PAM **não** é substituído por Supabase Auth (e evita colisão de `ledger_entries` em `public`) |

### Tabelas PostgreSQL em `T1` (`public`)
1. `accounts`, `wallets`, `ledger_transactions`, `ledger_entries`, `wallet_reservations`, `idempotency_keys`, `outbox_events`, `reconciliation_runs`, `audit_events`, `revoked_tokens` (todas com `ENABLE` + `FORCE ROW LEVEL SECURITY` e `40` políticas para `cz_fc_runtime`, `cz_fc_auditor` e `cz_fc_reconciler`).
2. Controle de versão: `public.schema_migrations` (restrita a `cz_fc_migrator` / `cz_fc_owner`; bloqueada a `cz_fc_runtime`, `PUBLIC`, `anon` e `authenticated`).
3. Schemas nativos gerenciados preservados intactos: `auth`, `storage`, `realtime`, `extensions`, `pgbouncer`.

## 2. Análise de Compatibilidade e Limitações de Segurança (Supabase Managed)

- **Extensões obrigatórias:** nenhuma (`0`). O schema usa `UUID`, `JSONB`, `TIMESTAMPTZ`, `BIGSERIAL`, `pg_catalog.now()`, `pg_catalog.current_xact_id()` e `pg_catalog.set_config()` nativos do PostgreSQL 17.
- **Role `postgres` gerenciada:** não possui `SUPERUSER` (`rolsuper = false`), embora tenha `CREATEROLE`, `CREATEDB` e `BYPASSRLS`.
  - Consequência em `migrations/000004`: sem `rolsuper`, `REVOKE CREATE ON SCHEMA public FROM PUBLIC` (linha 236) é ignorado se executado pelo `cz_fc_migrator` e a transferência `OWNER TO cz_fc_owner` exige previamente `GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_owner, cz_fc_migrator`.
  - Solução implementada: `scripts/supabase/preprovision-roles.sql` (executado 1× pela role administrativa `postgres` do Supabase) + `migrations/000007_supabase_compatibility_hardening.up.sql`.
- **Exposição PostgREST (`anon` / `authenticated`):** por padrão, o Supabase concede privilégios em `public` para `anon` e `authenticated`. A migration `000007` revoga `ALL` em tabelas, sequences e funções de `public` e `fc_sec` para `anon`/`authenticated`, além de `ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner`, bloqueando acesso direto via PostgREST/navegador.
- **Bloqueio de roles privilegiadas em runtime:** `internal/db/pool.go` (`CORE_ZERO_FORBID_POSTGRES_ROLE=true`) e `internal/ledger/rls_context.go` rejeitam `postgres`, `supabase_admin` e `service_role` (inclusive no formato Supavisor `<role>.<project_ref>`).
- **Supavisor Pooler:**
  - **Preferido (Session Pooler, porta `5432`):** preserva 100% `prepared statements` de `pgx/v5`, `SET LOCAL` via `fc_sec.set_tx_context` dentro das transações, `advisory locks` e `pg_current_xact_id()`.
  - **Transaction Pooler (porta `6543`, contingência):** `internal/db/pool.go` aceita `DB_QUERY_EXEC_MODE=simple_protocol` para desabilitar prepared statements em cache de sessão; não usar `:6543` para `MIGRATION_DATABASE_URL` por causa de `pg_advisory_lock`.
- **TLS obrigatório:** `CORE_ZERO_REQUIRE_TLS=true` exige `sslmode=verify-full` ou `verify-ca` e suporta `DB_SSL_ROOT_CERT` com TLS mínimo `1.2`.

## 3. Adequação ao Plano Free (`500 MB`, CPU compartilhada, pausa)

| Parâmetro | Local (`:5436`) | Supabase Free (`core-zero-db`) | Motivo |
|---|---|---|---|
| `DB_MAX_CONNS` / `DB_MIN_CONNS` | `64` / `4` | `8` / `1` | Evitar exaustão do limite de conexões do plano Free |
| `DB_CONNECT_TIMEOUT` | `5s` | `10s` | Latência TLS + Supavisor |
| `DB_STATEMENT_TIMEOUT_MS` / `LOCK` / `IDLE_IN_TX` | `0` | `15000` / `5000` / `15000` | Evitar travamento de pool e queries presas |
| `DB_STARTUP_PING_RETRIES` / `CORE_ZERO_READYZ_TIMEOUT_MS` | `0` / `500` | `5` / `2500` | Tolerar wakeup pós-pausa por inatividade |
| `CORE_ZERO_OUTBOX_POLL_MS` / `EXPIRY` / `PRUNE` | `500` / `2000` / `60000` | `5000` / `30000` / `300000` | Reduzir carga contínua em CPU compartilhada |

## 4. Plano Incremental de Migração & Retorno ao Banco Local

1. **Pré-condição (não executada nesta missão):** usuário cria/confirma projeto vazio `core-zero-db` na org `nwuoaknmmrlgxkzdzunv`.
2. **Inspeção prévia somente leitura:** definir `SUPABASE_CHECK_URL` (`postgres` com `sslmode=verify-full`) e rodar `./scripts/supabase/validate-supabase-compat.sh check-remote` confirmando `public_tables=0`.
3. **Bootstrap único de roles:** executar `scripts/supabase/preprovision-roles.sql` via `psql "$SUPABASE_ADMIN_URL"` passando senhas fortes geradas localmente (`openssl rand -hex 24`, URL-encoded na DSN).
4. **Aplicar migrations `000001..000007` como `cz_fc_migrator`:** subir `MIGRATION_DATABASE_URL` (`cz_fc_migrator`, `sslmode=verify-full`) com `CORE_ZERO_SKIP_MIGRATIONS=false` (ou via `psql`), depois fixar `CORE_ZERO_SKIP_MIGRATIONS=true`.
5. **Executar API local apontando para `core-zero-db`:** carregar cópia `.env` restrita (`chmod 600`, fora do Git) baseada em `scripts/supabase/supabase-db.env.example` usando `DATABASE_URL` com `cz_fc_runtime.<project_ref>` e `HTTP_ADDR=127.0.0.1:8180`.
6. **Rollback instantâneo para o PostgreSQL local:** desligar a sessão apontada ao Supabase e religar `systemctl --user start core-zero-hardened-8180.service` (que aponta para `127.0.0.1:5436/corezero_06a`) ou manter `:8080`/`:5432` ativo. Zero dados do ambiente local são alterados.

## 5. Validação Executada (PG17 Efêmero TLS `:5437` Simulando Supabase Non-Superuser)
- `go test -race ./internal/db/... ./internal/auth/... ./internal/domain/... ./internal/telemetry/...`: `PASS`.
- `./scripts/supabase/validate-supabase-compat.sh simulate-local`: `SIMULATE_LOCAL=PASS` (`force_rls=10/10`, `policies=40`, `bad_roles=0`, `migrations=7`, reversão `000007.down -> up`, `runtime_schema_migrations_blocked=PASS`, `postgrest_roles_blocked=PASS` para `anon` e `authenticated`, `rls_acid_ledger_revocation=PASS`, `binary_rejects_privileged_role=PASS`, `binary_tls_readyz=PASS` via `sslmode=verify-full` + `DB_SSL_ROOT_CERT`).
