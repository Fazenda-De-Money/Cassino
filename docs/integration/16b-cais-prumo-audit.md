# Auditoria Técnica CAIS + PRUMO + PostgreSQL 17 — Missões 16B, 16B.1 e 16B.2

- **Escopo:** Terminal 2 (`core-zero-t02-game-engine`), preparação privada para homologação (`LOCAL_ONLY=TRUE`, `EXECUTE_REMOTE_DEPLOYMENT=FALSE`, `REAL_MONEY_ENABLED=FALSE`, `SUPABASE_ENABLED=FALSE`, `NEON_CLOUD_ENABLED=FALSE`).
- **Banco de referência T1 (`15A.1`):** PostgreSQL `17.12` (`127.0.0.1:5438`, `corezero_15a1`), `UTF8`/`C.UTF-8`/`UTC`, `12/12` tabelas `ENABLE + FORCE RLS`, `48` policies, `8` roles `cz_fc_*`, `9` migrations, `0` funções `SECURITY DEFINER`, `11/11` vetores de auditoria, `20/20` testes RLS.

---

## 1. Inventário Real do PRUMO (Modo Somente Leitura)

| Item | Evidência Real Verificada |
|---|---|
| Executável | `/home/curto-circuito/.local/bin/prumo` -> `@luanpdd/prumo/bin/cli.js` (e `prumo-mcp`) |
| Versão | `1.47.0` (Node `24.23.0` via `mise`) |
| Origem / Licença | `/home/curto-circuito/Documentos/DEV/prumo` (`https://github.com/luanpdd/prumo.git` @ `9cfb012e2fd55b80b22612d176c0f6ac981b507b`), MIT |
| Comandos CLI | `kit`, `sync`, `pack`, `reverse-sync`, `gates`, `forensics`, `install`, `ui`, `doctor`, `status`, `cost`, `init`, `replay`, `inspect`, `logs` |
| MCP | `prumo_prumo` (16 tools: `kit`, `sync`, `reverse-sync`, `gates`, `forensics`, `install`, `metrics-snapshot`, `auto-install`, `ack-restart`, `cost-*`, `pack`, `projects`) |
| Integrações de Infra | **Nenhuma** integração SSH, VPS, Docker, CAIS ou cofre de credenciais |
| Gerenciador de Segredos Local | Gateway separado **KeyHybrid** (`/home/curto-circuito/.local/bin/kh`, sem aliases CAIS hoje) |

**Conclusão PRUMO:** Ferramenta funcional para governança, blueprints e gates determinísticos (`PRUMO_FOUND=TRUE`), sem necessidade de reinstalação. Não substitui CAIS nem Docker e não realiza deploy/provisionamento de banco.

---

## 2. Auditoria do CAIS (`https://github.com/in100tiva/cais`)

- **Versão / SHA:** `v0.1.0` (`Cargo.toml`), SHA analisado **`b4347ad77a73b8fc48ed398637273ee3837b2fef`**, licença **`Apache-2.0`**, estágio **Alfa**.
- **Páginas Web (`cais.in100tiva.com/{databases,templates,integrations}`):** retornam o shell HTML SPA Vite (`476` bytes); a especificação real foi auditada diretamente nos fontes Rust.
- **Requisitos:** Linux com Docker `28+` (BuildKit/buildx), `git`, Rust `1.89+`. Dois processos: `cais` (API admin em `127.0.0.1:8700`, SQLite + worker) e `cais proxy` (HTTPS ACME TLS-ALPN-01).

### Recursos Implementados vs Limitações em Produção

| Módulo | Comportamento Auditado no Código | Impacto para o CORE_ZERO |
|---|---|---|
| `src/databases.rs` | `resolve_image("postgres", "", false)` -> `postgres:17-alpine`, porta `5432`, usuário `postgres`. `create_and_start()` cria container `cais-db-<name>` com `POSTGRES_USER=postgres`, volume `cais-db-<name>-data` e rede `cais-proj-{slug}` (com opção `expose_public`). | Compatível com PG 17, porém inicia sem TLS/`scram-sha-256` customizado/`pg_stat_statements`. |
| `wire_to_app()` (`src/databases.rs:283`) | Injeta `DATABASE_URL=postgresql://postgres:<senha>@cais-db-<name>:5432/<db>` no app via `patch_env`. | **BLOQUEIO CRÍTICO SE USADO:** coloca `SUPERUSER postgres` no runtime da aplicação, anulando `FORCE RLS`. **Proibido usar.** |
| `import_restore()` (`src/databases.rs:304`) | Lê `.sql` ou `.sql.gz` e executa `docker exec -i <c> psql -v ON_ERROR_STOP=1 -U postgres -d <db>`. | **Não aceita `pg_dump -Fc` (`pg_restore`)**. Apenas SQL plano ou `.sql.gz`. |
| `src/backups.rs` | `dump_database()` roda `pg_dump -U postgres -d <db> --no-owner --no-acl` em `.sql.gz` local/S3/R2; **não** exporta `pg_dumpall --roles-only`. | **Incompatível com preservação de ownership (`cz_fc_owner`), grants por coluna e 8 roles `cz_fc_*`.** |
| `src/compose.rs` | Parser YAML por linha (`extract_compose_metadata`, <= 512 KiB). `render_override_yaml()` anexa serviços à rede `cais-proj-{slug}` e (se houver domínio) a `cais-internal`. `destroy()` roda `down --volumes`. | Requer YAML simples (sem âncoras complexas) e **stack de dados sem domínio público** para não anexar `cais-internal`. |
| `src/deploy.rs` | `connect_project_network()` reconecta containers em deploys/rollbacks; BuildKit `--secret id=env` isola `build_secrets`; `prepare_runtime_env()` grava vars multilinha como `/run/secrets/<KEY>` (`0444`). | Troca sem queda mantém versão antiga e nova ativas ao mesmo tempo: exige migrations estritamente compatíveis (`expand/contract`). |
| `src/vault.rs` & `src/secrets/mod.rs` | `NativeVault` (AES-256-GCM + DEK/KEK + `zeroize` + `SecretScrubber`) e `KeyHybridProvider` (`unix://`, `https://`, `kh_st_*`, ETag/304, proxy zero-exposure, SSE). | Caminho seguro recomendado para armazenar DSN de `cz_fc_runtime` e `cz_fc_migrator` fora do Git e sem `wire_to_app()`. |
| `src/mcp.rs` & `src/rbac.rs` | `POST /mcp` JSON-RPC 2.0 (`2024-11-05`), **9 tools** (`list_apps`, `get_app`, `get_deploy_logs`, `list_databases`, `get_host_health`, `list_integrations`, `trigger_deploy`, `rollback_app`, `trigger_backup`). RBAC: `owner`, `admin`, `developer`, `intern` + escopos `admin`, `write`, `deploy`, `read`. | **Não há tools MCP para criar bancos, importar SQL, `wire_to_app` ou escrever segredos.** Iniciar consumo MCP com token `intern`/`read` (5 tools read-only). |
| `src/cli.rs` & `src/agent.rs` | CLI admin (`status`, `apps`, `deploy`, `logs`, `env`, `cleanup`, `install-systemd`, `upgrade`) e `cais agent` (executa apenas `deploy-image`, `container-control`, `cleanup`). | Sem comando nativo no CLI para provisionamento/import de PostgreSQL. |
| `src/templates.rs` & `src/buildplan.rs` | Template `postgres-pgvector` faz wire de `postgres://postgres:...` (proibido). `buildplan` detecta Next.js `standalone` vs `next start` e Vite não-root. | Não usar template `postgres-pgvector` sem necessidade comprovada; `CORE_ZERO` não usa `pgvector`. |

---

## 3. Comparativo Arquitetural: Alternativa A vs Alternativa B

| Critério | Alternativa A (DB Gerenciado CAIS + Bootstrap Roles) | Alternativa B (PostgreSQL 17 em Compose Privado no CAIS) — **ESCOLHIDA** |
|---|---|---|
| **Persistência** | Volume `cais-db-<name>-data` controlado pelo CAIS. | Volume nomeado `cz_pgdata` fora de `down --volumes` se separado, preservando WAL/certs. |
| **Segurança / RLS** | Cria container inicial com `postgres`, sem TLS/pg_hba endurecido e expõe risco de `wire_to_app()`. | `postgres:17-alpine` em rede `cz_data_private` (`internal: true`), zero `ports:`, TLS + `scram-sha-256`, `pg_stat_statements`, zero `wire_to_app()`. |
| **Separação de Credenciais** | Exige script externo após criação e bloqueio operacional de `wire_to_app()`. | `BOOTSTRAP_ADMIN` apenas no init; `cz_fc_migrator` somente no job `db-migrate`; `cz_fc_runtime` (`NOSUPERUSER NOBYPASSRLS`) no `DATABASE_URL` via `.cais.env`/`NativeVault`. |
| **Compatibilidade T1 (`15A.1`)** | Requer ajustes manuais no container para encoding/locale/hba/certs/extensions. | Alinhada 1:1 a `15A.1` (`UTF8`, `C.UTF-8`, `UTC`, `9` migrations, `8` roles, `12/12 FORCE RLS`). |
| **Backups e Recuperação** | `backups.rs` usa `--no-owner --no-acl` sem `--roles-only` (quebra `cz_fc_owner`). | `pg_dump -Fc` + `pg_dumpall --roles-only` + SHA-256 via pacote T1, restaurável com fidelidade integral. |
| **Alteração no Código CAIS** | Nenhuma necessária no CAIS se bloqueado `wire_to_app()`. | **Nenhuma alteração no código do CAIS.** |

**Contingência caso Alternativa A venha a ser usada:** provisionar o banco no CAIS com `expose_public=false`, **nunca** clicar/chamar `wire_to_app()`, executar [`deploy/cais/install-t1-db-package.sh`](../../deploy/cais/install-t1-db-package.sh) com `BOOTSTRAP_ADMIN_DSN` via rede privada para criar `cz_fc_*` e aplicar migrations via `cz_fc_migrator`, cadastrar `DATABASE_URL` (`cz_fc_runtime`) manualmente no `NativeVault` e ignorar `src/backups.rs` para Postgres em favor do backup T1.
