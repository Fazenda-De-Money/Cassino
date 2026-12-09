# 06 — Completude de Backup e Restauração sob `FORCE RLS` (`AUDIT-A-HIGH-003`)

- **Status final:** `FIXED_VERIFIED` (`500572ab` + `7921f259`).
- **Banco de teste:** PostgreSQL 17.12 descartável em `/tmp` (instância `:5438` preservada intacta).

## 1. Problema Identificado na Auditoria Original

`pg_dump --enable-row-security` termina com exit `0` mesmo quando políticas `SELECT` faltantes silenciosamente retornam `0` linhas sob `FORCE ROW LEVEL SECURITY`. A role `cz_fc_backup` (sem `SUPERUSER` e sem `BYPASSRLS`) precisava de cobertura explícita por `POLICY` para exportar todos os dados sem relaxar o isolamento do runtime.

## 2. Solução & Verificação Completa (`backup_rls_test.go`, `7921f259`)

- Migration `000010_backup_readonly_rls_and_views.up.sql` adicionou políticas `SELECT` granulares para `cz_fc_backup` e `cz_fc_readonly` em todas as 12 tabelas protegidas por `FORCE RLS` (10 em `public`, 2 em `presentation`), preservando `rolsuper = false` e `rolbypassrls = false`.
- Teste `TestBackupAndRestoreUnderForceRLS` (`services/financial-core/migrations/backup_rls_test.go`) comprova:
  1. **Seed multi-identidade:** popula as 12 tabelas com registros distintos para `system:house`, `player-alpha` e `player-beta`.
  2. **Paridade pré vs pós-restore (`pg_dump --enable-row-security` -> `psql`/banco limpo):** compara schemas, tabelas, constraints, índices, sequences, funções, triggers, policies, grants, contagem total por tabela, contagem por identidade (`owner_id`/`actor_id`) e digest **SHA-256 canônico via `to_jsonb`** ordenado — **100% idêntico**.
  3. **Hardening de acesso & segredos:** arquivo de dump criado com permissão `0600`; zero vazamento de credenciais; `cz_fc_runtime` e `cz_fc_readonly` falham ao tentar `pg_dump`; `cz_fc_readonly` sem `SET LOCAL core_zero.actor_id` retorna `0` linhas nas tabelas protegidas por RLS.
- **Resultado (`go test -race -count=1 ./migrations` em HEAD `00865dcc`):** `ok github.com/core-zero/financial-core/migrations 5.842s`.
