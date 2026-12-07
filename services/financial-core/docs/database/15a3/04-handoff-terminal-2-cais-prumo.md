# Handoff para Terminal 2 (Integração CAIS / PRUMO) — Missão 15A.3

## 1. Artefatos do Pacote Portátil

- **Diretório montado e verificado:** `.runtime-nextgen/packages/core-zero-db-cais-ready/` (`checksums.sha256` validado com `sha256sum -c`).
- **Arquivo compactado (tarball determinístico):** `.runtime-nextgen/packages/core-zero-db-cais-ready.tar.gz`
  - **SHA-256 (`core-zero-db-cais-ready.tar.gz.sha256`):** `bdcfd60c829766f9a4e0640c296079351d18a0ad969b3173e1d365df0097a905`
- **Versão PostgreSQL validada:** `17.12` (`UTF8`, `C.UTF-8` / `C` UTF-8 no Alpine)
- **Imagens OCI CAIS validadas:**
  - `postgres:17-alpine` (`linux/amd64` `sha256:e80acae3f1109e8e4533618b594918936f2858c63afc7204c4773148a673add8`)
  - `pgvector/pgvector:pg17` (`linux/amd64` `sha256:0a547a6067fdea4eec4cfb0887c4ddae2e91b1932cecc071541c14ee318312ce`)
- **Extensões:** `plpgsql` (`1.0`), `pg_stat_statements` (`1.11`; exige `shared_preload_libraries = 'pg_stat_statements'`).

## 2. Ordem Exata das Migrations (`000001..000009`)

1. `000001_financial_core_schema.up.sql` (`sha256: d9eb485012ee58bd409faddb38d37c6d9f29ff9faeb20221fdc6745ea417450c`)
2. `000002_hot_wallet_optimizations.up.sql` (`sha256: 4051f63b4d96d60a9c54ce91044ef7038f94b993e1a24208917e495cc25e9e87`)
3. `000003_outbox_claim_lease.up.sql` (`sha256: 35f9171f29619d20700e2201b7df146bf68b6e06a3258c1f990e097864965fe7`)
4. `000004_security_hardening_roles_and_triggers.up.sql` (`sha256: 5082dcb46e40eb5addeeba39b90c81dedd3b0f6ae196ee71320c388c720c5f08`)
5. `000005_enable_force_rls_policies.up.sql` (`sha256: f4c2f5f4764364a959f9edf2dedcf36b18bef71eaaebfbc518ef63b79b47b5ee`)
6. `000006_optimize_rls_policies_and_indexes.up.sql` (`sha256: 8d8300276f8d125efb23a65a0e1cfa60ae0932de7dd8b5caeb4960c4e0524745`)
7. `000007_supabase_compatibility_hardening.up.sql` (`sha256: 6d4e05655e5c390f272415a0bbd0e34be597002cb8c0517800d7665893dfd791`)
8. `000008_native_pg_hardening_and_presentation.up.sql` (`sha256: ab0e4cc1085f0956c34337e0646f7ca994d2822f8cd0f0018da817ea44977c78`)
9. `000009_revoke_public_functions_and_default_acl.up.sql` (`sha256: 5463e12be3eeefb3dfd454a946a1d43e0f0730bb9f16f484299e6390e1bf6990`)

## 3. Matriz de Roles (Todas `NOSUPERUSER`, `NOBYPASSRLS`, `NOCREATEDB`, `NOCREATEROLE`)

| Role | Login | Finalidade | Observação CAIS |
|---|---|---|---|
| `cz_fc_owner` | Não | Owner de `fc_sec`, `presentation`, tabelas e funções | Herdada por `cz_fc_migrator` |
| `cz_fc_migrator` | Sim | Executa migrations (`apply-migrations.sh`) | Somente em janela de migration |
| `cz_fc_runtime` | Sim | Runtime Financial Core (`FORCE RLS` + `fc_sec.set_tx_context`) | **Substituir** o `DATABASE_URL` auto-wired (`postgres`) do CAIS por esta role |
| `cz_fc_auditor` | Sim | Leitura somente-leitura de auditoria e ledger | RLS `auditor` |
| `cz_fc_reconciler` | Sim | Reconciliação contábil e outbox | RLS `reconciler` |
| `cz_fc_readonly` | Sim | Consulta restrita (`public` + `presentation`) | RLS `readonly` / contexto válido |
| `cz_fc_backup` | Sim | Dump lógico consistente (`SELECT`) | Uso em jobs de backup |
| `cz_fc_monitor` | Sim | Membro de `pg_monitor` para métricas e health probe | Sem acesso às tabelas de domínio |

## 4. Variáveis de Configuração e Conectividade (CAIS)

- **Aplicação (`security/env.example`):** `DATABASE_URL` (`cz_fc_runtime`), `MIGRATION_DATABASE_URL` (`cz_fc_migrator`), `DB_SSL_ROOT_CERT`, `CORE_ZERO_REQUIRE_TLS=true`, `CORE_ZERO_FORBID_POSTGRES_ROLE=true`, `DB_MAX_CONNS=64`, `DB_MIN_CONNS=4`, `DB_CONNECT_TIMEOUT=5s`.
- **Rede CAIS:** conectar containers na rede privada `cais-proj-<slug>` (`POSTGRES_DB`, `cais-db-<name>:5432`) sem exposição pública desnecessária e sem credenciais no frontend.
- **Ordem de instalação CAIS/container:** `bootstrap/00-database-hardening.sql` -> `bootstrap/01-roles-bootstrap.sql` (novas senhas `>= 16` chars) -> `migrations/000001..000009` -> `fixtures/synthetic-fixtures.sql` (opcional, somente sintético) -> `scripts/validate.sh`. Para o importador `psql` do CAIS usar somente arquivos `.sql` (`exports/schema.sql`), nunca `corezero_15a3_logical.dump`.
- **Recuperação & PITR:** usar `scripts/restore-test.sh --mode custom-dump` (`pg_restore` em `exports/corezero_15a3_logical.dump`) ou `--mode sql-import` (`psql` em `exports/schema.sql`) seguido de `bootstrap/roles-bootstrap.sql` + `validate.sh` + `compare-schema.sh`. **PITR contínuo por WAL permanece pendente / não habilitado** (requer configuração de `archive_mode`/`archive_command` em infraestrutura alvo).
