# 11 — Validação de Backup e Restauração sob `FORCE RLS`

- **Commit:** `500572ab`
- **Achado:** `AUDIT-A-HIGH-003` (`FIXED_VERIFIED`).

## 1. Diagnóstico do Bloqueio Original

1. A role `cz_fc_backup` não possuía `GRANT SELECT ON public.schema_migrations` na migration `000008`.
2. Tabelas protegidas por `FORCE ROW LEVEL SECURITY` não possuíam política `SELECT` permitindo leitura consistente para `cz_fc_backup` (pois `pg_dump` executa `SET row_security = off` e falha sem `BYPASSRLS` se `--enable-row-security` não for usado ou se as policies negarem linhas).
3. A role `cz_fc_readonly` também carecia de políticas `SELECT` explícitas compatíveis com contexto `app.actor_role`.

## 2. Solução Auditável Implementada (Sem `BYPASSRLS` / Sem `SUPERUSER`)

- Criada migration `services/financial-core/migrations/000010_backup_readonly_rls_policies.{up,down}.sql`:
  - `GRANT SELECT ON public.schema_migrations TO cz_fc_backup;`
  - Políticas `SELECT` dedicadas `(SELECT current_user) = 'cz_fc_backup'` nas `12` tabelas protegidas por `FORCE RLS` (`10` em `public` + `2` em `presentation`), preservando `FORCE RLS`, `NOBYPASSRLS` e privilégio mínimo.
  - `7` políticas `SELECT` com escopo estrito de `app.actor_role` para `cz_fc_readonly` (zero `USING (true)`).

## 3. Evidência Executada em PostgreSQL Descartável (`17.12`)

- **Teste automatizado (`services/financial-core/migrations/backup_rls_test.go`):**
  1. Sobe instância PostgreSQL `17.12` descartável com `SCRAM-SHA-256`, aplica todas as `10` migrations (`embed_test.go`), insere registros sintéticos em `public` e `presentation`.
  2. Rotaciona dinamicamente a senha de `cz_fc_backup` em teste e executa `pg_dump -U cz_fc_backup --enable-row-security`.
  3. Restaura o dump em banco limpo com `pg_restore`, valida contagem exata de linhas, constraints, triggers e `FORCE RLS` (`10/10` tabelas `public` + `2/2` tabelas `presentation`).
  4. Confirma que `cz_fc_readonly` sem contexto `app.actor_role` recebe `0` linhas (`default-deny`).
- **Resultado:** `go test -race -count=1 ./migrations` -> **`ok github.com/core-zero/financial-core/migrations 3.620s`**.
