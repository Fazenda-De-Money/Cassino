# Validação de Portabilidade e Paridade Estrutural — Missão 15A.3

Todas as validações foram executadas contra volumes completamente vazios e descartáveis (sem copiar volume de `127.0.0.1:5438`) com transporte `TLS verify-full`, `SCRAM-SHA-256` e credenciais geradas dinamicamente por instância.

## 1. Matriz de Resultados Executados

| Gate | Evidência JSON (no pacote) | Resultado Medido |
|---|---|---|
| **Instalação Limpa (`FRESH_INSTALL`)** | `reports/fresh-install.json` | `PASS` · `pg_version=17.12` (`postgres:17-alpine`) · `APPLIED=9 SKIPPED=0 TOTAL=9` · `force_rls=12` · `policies=48` |
| **Reinstalação Idempotente (`REPEAT_INSTALL`)** | `reports/repeat-install.json` | `PASS` · `APPLIED=0 SKIPPED=9 TOTAL=9` · `0` duplicação ou drift |
| **Auditoria de Segurança (`AUDIT_11_OF_11`)** | `reports/security-audit.json` | `PASS` · `V01..V11=11/11` · `8/8` roles sem `SUPERUSER/BYPASSRLS/CREATEDB/CREATEROLE` · `neg=8/8` · `matrix=6/6` |
| **Matriz RLS em Container (`RLS_TESTS_20_OF_20`)** | `reports/rls-matrix.json` | `PASS` · `go test -race TestNativePGSecurityMatrixA01ToA20`: `20/20 PASS` via `TLS verify-full` |
| **Importação SQL CAIS (`SQL_IMPORT`)** | `reports/sql-import.json` | `PASS` · `rto_ms=823` · `psql` em `00-database-hardening.sql` -> `roles-bootstrap.sql` -> `01-roles-bootstrap.sql` -> `schema.sql` -> `schema-migrations-state.sql` -> `synthetic-fixtures.sql` |
| **Backup/Restore Custom (`CUSTOM_DUMP_RESTORE`)** | `reports/custom-dump-restore.json` | `PASS` · `rto_ms=547` · `pg_restore` de `corezero_15a3_logical.dump` · `accounts=3 wallets=3 ledger_entries=2 demos=3 assets=3` |
| **Compatibilidade `pgvector/pgvector:pg17`** | `reports/pgvector-install.json` e `reports/oci-compat.json` | `PASS` · `pg_version=17.12 (Debian 17.12-1.pgdg12+1)` · `12/12 FORCE RLS` · `48` policies · `vector` + `pg_stat_statements` disponíveis |

## 2. Paridade Estrutural (`corezero_15a1 :5438` vs Instâncias Portáteis)

Comparação executada por `deploy/postgresql/scripts/compare-schema.sh` com `tests/schema-fingerprint.sql` (excluindo objetos de extensão via `pg_depend.deptype = 'e'` e timestamps voláteis):

| Dimensão Estrutural | Origem (`corezero_15a1`) | Destino (`fresh-install`, `sql-import`, `custom-dump`) | Divergências Críticas |
|---|---:|---:|---:|
| `SCHEMA` | `3` (`public`, `fc_sec`, `presentation`) | `3` | `0` |
| `TABLE` | `13` (`10` domínio + `schema_migrations` + `2` `presentation`) | `13` | `0` |
| `COLUMN` | `147` | `147` | `0` |
| `TYPE` | `0` (tipos próprios) | `0` | `0` |
| `CONSTRAINT` | `58` | `58` | `0` |
| `INDEX` | `39` | `39` | `0` |
| `FUNCTION` | `7` (`SECURITY INVOKER`, `search_path=''`) | `7` | `0` |
| `TRIGGER` | `6` | `6` | `0` |
| `ROLE` | `8` (`cz_fc_*` + flags + memberships) | `8` | `0` |
| `GRANT` | `28` (schemas, tabelas, sequências, funções, `pg_default_acl`) | `28` | `0` |
| `POLICY` | `48` (`40 public + 8 presentation`) | `48` | `0` |
| `MIGRATION` | `9` (`000001..000009` + `checksum_sha256`) | `9` | `0` |

- Resultado de `reports/schema-parity.json`: **`critical_divergences = 0`**; mesma paridade (`critical_divergences = 0`) confirmada também após `sql-import` e `custom-dump-restore` na Instância Descartável #2.
- Preservação do banco estável `:5438` verificada após os testes: `make db-status` (`UP`), `make db-health` (`HEALTH OK`), `make db-audit` (`11/11 PASS`) e `make db-restore-test` (`RESTORE-TEST PASS: rto=265ms`).

## 3. Status de PITR (Point-in-Time Recovery)

- **PITR (`archive_mode` + replay contínuo de WAL): `PENDENTE / NÃO HABILITADO`.**
- Nenhum teste real de recuperação PITR baseada em WAL contínuo foi executado nesta missão; a recuperação atualmente validada cobre restauração completa via `pg_dump -Fc` + `pg_restore` (`265ms`–`547ms`) e importação SQL via `psql` (`823ms`).
