# Regra Permanente do Projeto — PostgreSQL Nativo, RLS e Operação (`CORE_ZERO` T1)

Regra permanente para qualquer alteração de banco, migration, pool ou script no repositório `core-zero-financial-core` / `core-zero-t01-nextgen`.

## 1. Arquitetura & Limites Invioláveis
- **PostgreSQL 17 nativo em loopback (`127.0.0.1`):** `SUPABASE_ENABLED = FALSE`, `NEON_CLOUD_DATABASE = FALSE`, `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`.
- **Preservar instâncias existentes:** nunca alterar portas/diretórios de `:5432`, `:5433`, `:5435`, `:5436`, `:6379`, `:6380`, `:8080`, `:8180`, `:8181`, `:3000`, `:3001`, `:3002`. A infraestrutura automatizada opera isolada em `.runtime-nextgen/pgdata-15a1` (`5438..5499`).
- **Preservar `CATALOG_V1`, RNG e Ledger:** não modificar `CATALOG_V1`, `PRESENTATION_V1`, `EventBook V1`, SDK `0.2.0` nem as 10 tabelas e 40 políticas `FORCE RLS` do schema `public`. Não armazenar blobs binários no PostgreSQL.

## 2. Segurança Obrigatória
- **Autenticação & Transporte:** `password_encryption = 'scram-sha-256'`, `ssl = on`, `pg_hba.conf` restritivo com `hostssl ... scram-sha-256` (zero `trust` em TCP), TLS `verify-full` via CA local.
- **Roles de menor privilégio:** `cz_fc_owner` (`NOLOGIN`) detém ownership; `cz_fc_migrator` executa DDL; roles de runtime (`cz_fc_runtime`, `cz_fc_auditor`, `cz_fc_reconciler`, `cz_fc_readonly`, `cz_fc_backup`, `cz_fc_monitor`) operam sem `SUPERUSER`, `BYPASSRLS`, `CREATEDB`, `CREATEROLE` ou `REPLICATION`.
- **Contexto transacional & `search_path`:** propagar identidade apenas via backend autenticado e `SET LOCAL` (`fc_sec.set_tx_context`), garantindo limpeza ao fim da transação e rollback. Toda função em `public`/`fc_sec`/`presentation` deve usar `SECURITY INVOKER` (salvo justificativa formal auditada) e `SET search_path = ''`.
- **Migrations seguras:** toda migration `.up.sql` deve ter `.down.sql` coerente, passar em `make db-migrate-check` (lint SQL + `dry-run` + checksum SHA-256) e nunca alterar migration histórica já aplicada.

## 3. Gates Obrigatórios Pré-Commit / Entrega
1. Executar `make db-migrate-check`, `make db-audit` e `make db-test` (`A01..A20` com roles reais).
2. Após mudanças em backup/restore ou schema, validar `make db-backup` e `make db-restore-test` em banco descartável isolado.
3. Antes de cada commit: validar `git diff --cached --numstat` (`<= 400` linhas preferencial, teto `500`), zero segredos (`gitleaks`), e `go test -race ./...`.
