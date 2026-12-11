# 05 — Hardening de Migrations e Senhas Fixas (`AUDIT-A-HIGH-004`)

- **Migrations investigadas:** `000004_security_hardening_roles_and_triggers.up.sql`, `000008_native_pg_hardening_and_presentation.up.sql`, `000010_backup_readonly_rls_and_views.up.sql` em `services/financial-core/migrations/`.
- **Status final:** `PARTIALLY_FIXED` (código/CLI e novas implantações corrigidos e verificados em PG 17.12 descartável; instância compartilhada `:5438` e flags opcionais em `pool.go` ainda exigem ativação/rotação operacional).

## 1. Preservação de Checksums & Estratégia Incremental

- As migrations `000004` e `000008` já aplicadas **não foram editadas**, preservando integralmente seus checksums SHA-256 em `schema_migrations` e compatibilidade com bancos existentes.
- Em `d587064a`, foi implementado:
  1. `services/financial-core/migrations/rotate.go` (`RotateRolePasswordsFromEnv`): rotaciona em transação as senhas das 6 roles (`cz_fc_runtime`, `cz_fc_migrator`, `cz_fc_backup`, `cz_fc_readonly`, `cz_fc_auditor`, `cz_fc_reconciler`) lidas de variáveis `CZ_FC_*_PASSWORD` (>= 24 caracteres, proibindo `cz-fc-*-local-scram`, sem expor valores em erros).
  2. `services/financial-core/cmd/migrate/main.go`: novo subcomando `-action=rotate-passwords` (`cmd/migrate/main_test.go`).
  3. `services/financial-core/internal/db/pool.go:92-96`: bloqueia conexões cujo password ainda possua padrão `cz-fc-*-local-scram` quando `CORE_ZERO_FORBID_POSTGRES_ROLE=true` ou `CORE_ZERO_REQUIRE_TLS=true` (ativos no `compose.staging.yml:111`). **Ressalva registrada pelo revisor (`5415037b`):** fora do compose, se ambas as env vars ficarem omissas, o default de `PoolOptionsFromEnv()` mantém `false`.

## 2. Evidência Reproduzível em PG 17.12 Descartável (`migration_hardening_test.go`)

Executado via `TMPDIR=/tmp go test -race -count=1 ./migrations ./cmd/migrate ./internal/db` (com `initdb --auth=scram-sha-256 --pwfile=...` em diretório temporário, sem tocar `:5438`):
- **Instalação limpa (`000001`..`000010`):** PASS.
- **Upgrade incremental (`000001`..`000009` -> `000010`):** PASS.
- **Execução repetida idempotente (`Apply` 2x):** PASS.
- **Rollback e reaplicação (`000010.down` -> `000010.up`):** PASS.
- **Rotação + autenticação SCRAM real:** senha antiga `cz-fc-runtime-local-scram` rejeitada pelo PostgreSQL pós-rotação e bloqueada previamente por `BuildPoolConfig` com `ForbidPostgresRole=true`; nova senha rotacionada (>= 24 chars) conectou com sucesso.
