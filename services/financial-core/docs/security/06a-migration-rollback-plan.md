# Plano de Migração, Rollback e Auditoria Final (`CORE_ZERO` — Missão `06A`)

- **Escopo:** aplicação segura e reversão das migrations `000004` e `000005` exclusivamente no ambiente experimental (`core-zero-t01-nextgen`).
- **Ambiente estável preservado:** `127.0.0.1:8080`, PostgreSQL `:5432` (`roles=1`, `policies=0`, `rls_enabled=0`) e Redis `:6379` permanecem intactos (`health.sh` validado).

## 1. Runbook de Aplicação e Rollback (`migrations/000004` e `000005`)

1. **Pré-requisito de backup (obrigatório antes de migrar ou reverter):**
   - Executar `./scripts/nextgen/hardened-pg.sh backup` (gera `corezero_06a.dump` em formato custom `-Fc` + `roles.sql` + hashes SHA-256).
   - Validar integridade restaurando em banco paralelo via `./scripts/nextgen/hardened-pg.sh restore-verify`.
2. **Ordem de aplicação (`Forward`):**
   - Usar `MIGRATION_DATABASE_URL` apontando para `cz_fc_migrator` (membra `cz_fc_owner WITH INHERIT TRUE`) mantendo `CORE_ZERO_SKIP_MIGRATIONS=true` no runtime `cz_fc_runtime` (`CORE_ZERO_REQUIRE_HARDENED_DB_ROLE=true`).
   - Aplicar `000004_security_hardening_roles_and_triggers.up.sql` (schema `fc_sec`, funções com `search_path=''`, `guard_wallet_identity`, `revoked_tokens`, roles `cz_fc_*` e GRANTs mínimos).
   - Aplicar `000005_enable_force_rls_policies.up.sql` (`ENABLE` + `FORCE ROW LEVEL SECURITY` nas `10` tabelas de domínio e `40` policies).
3. **Ordem de reversão (`RollbackVersion` em `migrations/embed.go`):**
   - **Passo 1:** `RollbackVersion(ctx, migratorPool, "000005_enable_force_rls_policies.up.sql")` — executa `000005...down.sql`, remove as `40` policies RLS e executa `NO FORCE / DISABLE ROW LEVEL SECURITY` nas `10` tabelas sem perda de dados.
   - **Passo 2:** `RollbackVersion(ctx, superPoolOrMigrator, "000004_security_hardening_roles_and_triggers.up.sql")` — restaura triggers legados, remove `guard_wallet_identity`, `revoked_tokens` e `fc_sec`.
   - **Prova automatizada:** `TestHardenedMigrationRollbackAndBackupRestore` (`internal/ledger/hardened_rls_integration_test.go`) executou `pg_dump -Fc` -> `pg_restore` -> rollback `000005` -> rollback `000004` -> `Apply` com sucesso.

## 2. Resultados da Auditoria Final (Etapa 7)

| Verificação | Escopo / Comando | Resultado Verificado | Observações / Achados |
| --- | --- | --- | --- |
| `go test -race -count=1` (Core) | `./internal/auth/...`, `./internal/domain/...`, `./internal/ledger/...`, `./internal/api/...` | `PASS` (`1.016s`, `1.021s`, `40.011s`, `14.712s`) | Inclui suítes `TestHardened*` (RLS, pool, rollback/restore, scopes, `nbf`/`jti`, revogação `503` e benchmark `N=120`) |
| `go test -race -count=1` (Lab `05B`) | `./security-lab/...` (`lab_lifecycle.sh start/stop`) | `PASS` (`1.905s`) | Não regressão da matriz de 8 identidades e isolamento host/cookie |
| Lifecycle PG17 `:5436` | `./scripts/nextgen/hardened-pg.sh` (`start -> init -> inventory -> backup -> restore-verify -> stop`) | `PASS` (`DOWN` ao final) | `5` roles `cz_fc_*` (`f|f|f|f`), `10` tabelas `cz_fc_owner|t|t`, `40` policies, `7` funções `search_path=""`, restore `10 tabelas FORCE RLS` |
| `go vet ./...` | Todo o módulo | `PASS` (`0` alertas) | Sem regressões de assinatura ou contexto |
| `govulncheck ./...` | Todo o módulo | `No vulnerabilities found` | `0` vuln. em código/pacotes importados; `1` não chamada em módulo requerido |
| `semgrep --offline` (`1.188.0`) | `core-zero-rules.yml` + `semgrep-security-lab.yml` em `internal/ cmd/ security-lab/` | `PASS` (`0` findings) | `5` regras avaliadas sobre `41` arquivos |
| `gosec -fmt=text` | `./internal/... ./cmd/... ./security-lab/...` (`38` arquivos, `11514` linhas) | `19` issues (`0` vulnerabilidades reais novas) | `0` issues em `rls_context.go`, `revocation.go`, `token.go`, `server.go`, `main.go`, `hardened_env.go`; `1` falso positivo `G101` em `internal/auth/scopes.go:29` (`ScopeAdminTokenRevoke = "admin:token:revoke"`); `18` pré-existentes (`G115` em `tx.go`/`service.go`/`reconciliation.go` e `G204`/`G301`/`G302`/`G304`/`G306` em `testutil/env.go`, `cmd/profile`, `cmd/batchbench`) |
| `codeql` | `command -v codeql` | **Indisponível** (`MISSING`) | CLI `codeql` ausente neste host (gap declarado explicitamente) |

## 3. Histórico Git e Exceções Declaradas

- **Commits `06A` (`2b6250c..HEAD`):** todos os commits da Missão `06A` respeitam o limite operacional de `<= 400` linhas (máximo `376` linhas em `af48ff0`), sem reescrita ou squash de histórico.
- **Exceção histórica preservada:** o commit `f678278` (`538` linhas, originado em missão anterior) permanece intocado no histórico para cumprir a proibição estrita de `rebase`/`squash`/rewriting.
