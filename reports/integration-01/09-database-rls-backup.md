# 09 — Banco, RLS e backup

- Instância descartável: `127.0.0.1:15540`, banco `corezero_integration`, `listen_addresses=127.0.0.1`, `scram-sha-256`.
- A instância `:5438` e os bancos de outros agentes não foram tocados.
- Migrations 000001–000010 aplicadas; seguida de `-action=rotate-passwords`.

| Verificação | Resultado |
|---|---|
| FORCE RLS | 12/13 tabelas. `schema_migrations` sem RLS: só migrator/owner escrevem; backup lê |
| Roles `cz_fc_*` | 8; nenhuma SUPERUSER, BYPASSRLS, CREATEROLE ou CREATEDB |
| FC conecta como `cz_fc_runtime` (FORBID_POSTGRES_ROLE, REQUIRE_HARDENED_DB_ROLE) | `/readyz` 200 |
| `cz_fc_monitor` com senha estática | **corrigido** (INT-HIGH-01, `ca5ecf7c`); senhas estáticas recusadas após rotação |
| Backup como `cz_fc_backup` | `pg_dump --enable-row-security` → `pg_restore` em banco de drill |
| Paridade | contagem 13/13 idêntica; md5 de conteúdo idêntico em 6 tabelas do ledger |

- Sem `--enable-row-security`, o dump falha (comportamento esperado do PostgreSQL para role NOBYPASSRLS), conforme o runbook de A (`06-backup-completeness.md`).
- O banco de drill e o dump foram apagados após a verificação.
- Evidências: `evidence/pg-rls-roles.txt`, `pg-roles-passwords.txt`, `pg-backup-restore-drill.txt`.
