# CORE_ZERO — Pacote Portátil PostgreSQL 17 (`core-zero-db-cais-ready`)

Pacote autossuficiente e sem credenciais reais para provisionar o banco **CORE_ZERO** em qualquer instância **PostgreSQL 17** limpa (container `postgres:17-alpine`, `pgvector/pgvector:pg17` ou PostgreSQL gerenciado pelo CAIS).

## Pré-requisitos
- PostgreSQL `17.x` com encoding `UTF8`, collation `C.UTF-8` (ou compatível UTF-8) e extensão `pg_stat_statements`.
- Cliente `psql` (e `pg_restore` para modo C), `sha256sum`, `openssl`, `python3`.
- Rede privada isolada com TLS habilitado (`sslmode=verify-full`) e `password_encryption = scram-sha-256`.

## Estrutura do Pacote
- `manifest.json` e `checksums.sha256`: inventário, digests OCI validados, migrations e verificação de integridade.
- `bootstrap/`: `00-database-hardening.sql`, `01-roles-bootstrap.sql` (aceita senhas via `-v`, nunca gravadas) e `roles-bootstrap.sql` (DDL limpo).
- `migrations/`: migrations versionadas `000001..000009` (`public`, `fc_sec`, `presentation`, `12/12 FORCE RLS`, `48` policies).
- `security/`: `security-audit.sql` (`V01..V10`), `postgresql-cais-recommended.conf`, `pg_hba-recommended.conf` e `env.example`.
- `fixtures/`: `synthetic-fixtures.sql` (dados estritamente sintéticos).
- `exports/`: `schema.sql`, `schema-migrations-state.sql`, `roles-bootstrap.sql`, `synthetic-fixtures.sql` e `corezero_15a3_logical.dump`.
- `tests/` e `scripts/`: `install.sh`, `apply-migrations.sh`, `validate.sh`, `compare-schema.sh`, `restore-test.sh`.

## Modos de Instalação

### Modo A — Recomendado (Bootstrap + Migrations)
```bash
./scripts/install.sh \
  --host <DB_HOST> --port <DB_PORT> --db <DB_NAME> \
  --admin-user postgres --sslmode verify-full --sslrootcert <CA_CERT_PATH> \
  --credentials-out ./credentials.env --report-out ./reports/install.json
```
Executa hardening, gera senhas fortes localmente caso `CZ_PG_*_PASS` não estejam definidas, aplica `000001..000009` via `cz_fc_migrator`, semeia fixtures sintéticas via `cz_fc_runtime` e executa `validate.sh`. Idempotente em reexecuções.

### Modo B — Importação SQL Textual (`psql`, compatível com rotina CAIS)
> Atenção: o importador do CAIS (`src/databases.rs::import_restore`) executa `psql` sobre arquivos `.sql`/`.sql.gz`. Nunca envie `.dump` binário para ele.

```bash
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -f ./bootstrap/00-database-hardening.sql
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -f ./exports/roles-bootstrap.sql
# Defina senhas novas de >= 16 chars via 01-roles-bootstrap.sql (sem reaproveitar hashes externos)
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -f ./exports/schema.sql
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -f ./exports/schema-migrations-state.sql
```

### Modo C — Backup Lógico Customizado (`pg_restore`)
```bash
./scripts/restore-test.sh --mode custom-dump \
  --host <DB_HOST> --port <DB_PORT> --db <TARGET_DB> \
  --admin-user postgres --sslmode verify-full --sslrootcert <CA_CERT_PATH>
```

## Avisos Operacionais (CAIS)
1. **Nunca usar `postgres` na aplicação:** a função `wire_to_app` do CAIS injeta `DATABASE_URL` com usuário `postgres`; sobrescreva com `cz_fc_runtime` e habilite `CORE_ZERO_FORBID_POSTGRES_ROLE=true`.
2. **Backups nativos do CAIS (`--no-owner --no-acl`):** backups gerados por `src/backups.rs` removem owners e GRANTs; para recuperação fiel use `corezero_15a3_logical.dump` com `pg_restore` ou reaplique `roles-bootstrap.sql` + grants.
3. **PITR:** arquivamento contínuo de WAL (`archive_mode`) permanece **pendente / não habilitado** no ambiente local experimental.
