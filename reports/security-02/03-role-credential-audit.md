# 03 — Auditoria de Roles PostgreSQL e Rotação de Credenciais (`cz_fc_monitor`)

## 1. Inventário Completo das 8 Roles `cz_fc_*`

Verificado em instância descartável PostgreSQL `17.12` (após migrations `000001..000010`):

| Role | `rolcanlogin` | `rolsuper` | `rolbypassrls` | `rolcreatedb` | `rolcreaterole` | Escopo Operacional |
| --- | --- | --- | --- | --- | --- | --- |
| `cz_fc_owner` | `false` (`NOLOGIN`) | `false` | `false` | `false` | `false` | Dono dos objetos (`public`, `presentation`); jamais autentica diretamente |
| `cz_fc_runtime` | `true` | `false` | `false` | `false` | `false` | Runtime da API Financial Core sob contexto `fc_sec.set_tx_context` |
| `cz_fc_migrator` | `true` | `false` | `false` | `false` | `false` | Execução controlada de migrations e DDL |
| `cz_fc_backup` | `true` | `false` | `false` | `false` | `false` | Backup lógico via `pg_dump --enable-row-security` (policies SELECT dedicadas) |
| `cz_fc_readonly` | `true` | `false` | `false` | `false` | `false` | Leitura restrita sob contexto `app.actor_role` válido |
| `cz_fc_auditor` | `true` | `false` | `false` | `false` | `false` | Auditoria transacional read-only sob contexto `fc_sec` |
| `cz_fc_reconciler` | `true` | `false` | `false` | `false` | `false` | Reconciliação periódica do ledger sob contexto `fc_sec` |
| `cz_fc_monitor` | `true` | `false` | `false` | `false` | `false` | Telemetria e observabilidade com associação `pg_monitor` (`NOINHERIT`) |

## 2. Correção Implementada (`1eabb16d`)
- `services/financial-core/migrations/rotate.go:47-113`: `RotateRolePasswordsWithOptions(..., RotateOptions{RequireAllLoginRoles: true})` consulta `pg_roles` em busca de qualquer role gerenciada existente com `rolcanlogin = true` cuja variável `CZ_FC_*_PASSWORD` esteja ausente e aborta antes de iniciar transação.
- `services/financial-core/cmd/migrate/main.go:22,103-105`: o subcomando `-action=rotate-passwords` força `RequireAllLoginRoles: true` por padrão (opt-out explícito via `-allow-partial`).
- Validação em PostgreSQL 17.12 descartável (`:19438`):
  - Sem `CZ_FC_MONITOR_PASSWORD`: `exit = 1` (`ROTATE_MISSING_MONITOR_EXIT=1`), nenhuma senha alterada.
  - Com todas as 7 variáveis efêmeras (`>= 24` chars): `exit = 0`; todas as 7 senhas estáticas antigas (`dev_*_pass` / `cz-fc-*-local-scram`) foram rejeitadas por `SCRAM-SHA-256` e todas as 7 senhas novas foram aceitas.

## 3. Notas e Ressalvas Técnicas
- **DDL em logs do Postgres:** `ALTER ROLE ... WITH PASSWORD '...'` (`rotate.go:130`) pode aparecer nos logs caso o servidor esteja com `log_statement = 'ddl'` ou `'all'`. O binário Go não loga o segredo, mas o runbook exige desabilitar/filtrar log DDL durante janela de rotação ou usar `SCRAM-SHA-256` pré-derivado (`pg_authid` digest) em evolução futura.
- **Role `cz_fc_monitor` (`NOINHERIT`):** em PG 17, estatísticas privilegiadas de `pg_monitor` exigem `SET ROLE pg_monitor` na sessão quando a role foi criada com `NOINHERIT`.
- **Chamada Go direta:** `RotateRolePasswordsFromEnv` preserva `RequireAllLoginRoles: false` por compatibilidade com chamadores de biblioteca; usar `RotateRolePasswordsWithOptions` com `RequireAllLoginRoles: true` em automações.

## 4. Runbook para Instância Compartilhada `:5438` (Não Modificada Nesta Missão)
1. **Pré-condição:** coordenar janela com todos os consumidores ativos (`core-zero`, reconciler, backups, monitoramento) e confirmar `log_statement = 'none'` ou rotação de logs restrita.
2. Gerar 7 senhas distintas com `>= 24` caracteres sem espaços (`openssl rand -hex 24`) e exportar `CZ_FC_RUNTIME_PASSWORD`, `CZ_FC_MIGRATOR_PASSWORD`, `CZ_FC_BACKUP_PASSWORD`, `CZ_FC_READONLY_PASSWORD`, `CZ_FC_AUDITOR_PASSWORD`, `CZ_FC_RECONCILER_PASSWORD`, `CZ_FC_MONITOR_PASSWORD` via KeyHybrid/cofre autorizado.
3. Executar `cmd/migrate -action=rotate-passwords` apontando `MIGRATION_DATABASE_URL` para `:5438`.
4. Reiniciar serviços consumidores com as novas variáveis de ambiente e validar falha da credencial anterior em todas as 7 roles `LOGIN`.
