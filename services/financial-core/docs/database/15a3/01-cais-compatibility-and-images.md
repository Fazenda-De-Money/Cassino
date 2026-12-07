# Compatibilidade com CAIS e Imagens PostgreSQL 17 — Missão 15A.3

## 1. Achados no Repositório `in100tiva/cais`

Inspeção direta dos arquivos `src/databases.rs`, `src/templates.rs`, `src/backups.rs`, `src/compose.rs` e `templates/catalog.json` do repositório `https://github.com/in100tiva/cais`:

1. **Provisionamento de imagem (`src/databases.rs::resolve_image`):**
   - `pgvector = false` usa `postgres:17-alpine` (porta interna `5432`, usuário inicial `postgres`).
   - `pgvector = true` usa `pgvector/pgvector:pg17` (template curado `postgres-pgvector` em `templates/catalog.json`).
   - O container sobe como `cais-db-<name>` na rede Docker privada `cais-proj-<slug>`, volume persistente em `/var/lib/postgresql/data` e `--security-opt=no-new-privileges`.
2. **Importação via `psql` (`src/databases.rs::import_restore`):**
   - Lê arquivos `.sql` ou `.sql.gz` e envia via stdin para `psql -v ON_ERROR_STOP=1 -U <user> -d <db>` dentro do container (timeout de `10` minutos).
   - **Atenção crítica:** não enviar `.dump` binário customizado (`pg_dump -Fc`) para a rotina `import_restore` do CAIS; usar `exports/schema.sql` (+ `roles-bootstrap.sql` e `schema-migrations-state.sql`) para `psql`, reservando `corezero_15a3_logical.dump` exclusivamente para `pg_restore`.
3. **Dumps nativos do CAIS (`src/backups.rs::dump_database`):**
   - Para Postgres, executa `pg_dump --no-owner --no-acl`, removendo ownership (`cz_fc_owner`), `GRANT`s e `ALTER DEFAULT PRIVILEGES`, e não inclui roles globais.
   - Em qualquer restauração a partir de backup gerado pelo CAIS, reaplicar `bootstrap/roles-bootstrap.sql` (ou `01-roles-bootstrap.sql`), ownership e grants ou utilizar `exports/corezero_15a3_logical.dump` com `pg_restore`.
4. **Auto-wiring de `DATABASE_URL` (`src/databases.rs::wire_to_app`):**
   - Injeta `DATABASE_URL` no app com o usuário `postgres` (superuser).
   - O backend CORE_ZERO deve sobrescrever `DATABASE_URL` para usar `cz_fc_runtime` (`NOSUPERUSER NOBYPASSRLS`) e manter `CORE_ZERO_FORBID_POSTGRES_ROLE=true`.

## 2. Matriz Comparativa das Imagens OCI Fixadas (PostgreSQL 17)

No host T1 (`docker` e `podman` ausentes no ambiente), os binários reais das imagens OCI foram baixados do Docker Hub com verificação SHA-256 por camada e executados isoladamente via `bwrap` (`--unshare-user`, `--unshare-pid`, `--unshare-ipc`, `--unshare-uts`).

| Critério | `postgres:17-alpine` | `pgvector/pgvector:pg17` | Origem `:5438` (`corezero_15a1`) |
|---|---|---|---|
| **Index Digest** | `sha256:f9cf3e1f...7d73` | `sha256:b513c485...d8fd` | Conda/mise nativo |
| **Digest `linux/amd64`** | `sha256:e80acae3f1109e8e4533618b594918936f2858c63afc7204c4773148a673add8` | `sha256:0a547a6067fdea4eec4cfb0887c4ddae2e91b1932cecc071541c14ee318312ce` | N/A |
| **Versão medida (`server_version`)** | `17.12` (Alpine musl, `111.9 MiB`, `9` camadas) | `17.12 (Debian 17.12-1.pgdg12+1)` (`156.5 MiB`, `16` camadas) | `17.12` |
| **UID/GID padrão `postgres`** | `70:70` | `999:999` | Usuário local (`peer`) |
| **Encoding / Collation medidos** | `UTF8` / `C` (`--locale=C.UTF-8` em musl) | `UTF8` / `C.UTF-8` | `UTF8` / `C.UTF-8` |
| **Timezone / Extensões disponíveis** | `UTC` / `plpgsql`, `pg_stat_statements` | `UTC` / `plpgsql`, `pg_stat_statements`, `vector` | `America/Fortaleza` / `plpgsql`, `pg_stat_statements` |
| **Validação 15A.3** | `PASS` (Fresh, Repeat, Parity, `A01..A20`, `sql-import`, `custom-dump`) | `PASS` (`install.sh`, `12/12 FORCE RLS`, `48` policies, `11/11` auditoria) | Intacto (`UP`, `HEALTH OK`) |

## 3. Portabilidade Garantida

- Nenhum script em `deploy/postgresql/` nem o pacote `core-zero-db-cais-ready` depende de `systemd --user`, `mise`, caminhos `/home/...` ou credenciais locais.
- Digests completos também registrados em `manifest.json` dentro de `.runtime-nextgen/packages/core-zero-db-cais-ready/`.
