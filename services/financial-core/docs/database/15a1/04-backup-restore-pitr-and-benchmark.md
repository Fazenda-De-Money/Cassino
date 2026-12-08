# Backup, Restauração, PITR e Baseline de Performance — Missão 15A.1

- **Evidências reais:** `.runtime-nextgen/pgdata-15a1/reports/backup-latest.json`, `restore-test.json`, `benchmark.json` e `doctor.json`.

---

## 1. Backup Lógico, Retenção e Restauração Verificada

### Backup Executado (`make db-backup`)
- **Diretório isolado (fora do Git, `chmod 700`):** `.runtime-nextgen/pgdata-15a1/backups/`.
- **Dump custom (`pg_dump -Fc`):** `corezero_15a1_20261207T124923Z.dump` (**`97.105` bytes**), `SHA-256 = 56735b48c84d5ab7b303f49b29edc896c2955ba509c9d82642baaba9743d5dcf`.
- **Roles globais (`pg_dumpall --roles-only`, `chmod 600`):** `roles_20261207T124923Z.sql` (**`2.807` bytes**), `SHA-256 = a00cb86274c13f39ad88891689ff9ee2347fbf96c94f0d0a03be9663a665a388`.
- **Rotação:** `CZ_15A1_BACKUP_RETENTION = 7` (`2` conjuntos retidos nas execuções de bootstrap).

### Teste Real de Restauração (`make db-restore-test`)
- **Banco descartável isolado:** `corezero_15a1_restore_test` (removido automaticamente no `EXIT`, sem sobrescrever `corezero_15a1`).
- **Verificação pré-restore:** `sha256sum -c` = **`true`**.
- **RTO medido em laboratório:** **`252 ms`** (2ª execução; `264 ms` na 1ª execução).
- **RPO:** **diário (`24h`)** no timer lógico atual (`core-zero-pg-15a1-backup.timer`, `OnCalendar=daily`). PITR contínuo ainda `NOT_ENABLED` (ver avaliação WAL abaixo).
- **Integridade pós-restore verificada:**
  - `3/3` schemas (`public`, `fc_sec`, `presentation`)
  - `12/12` tabelas com `ENABLE + FORCE RLS` (`10` `public` + `2` `presentation`)
  - `48/48` policies (`40` + `8`) e `7/7` funções com `search_path=""`
  - Contagens idênticas à origem (`accounts=3`, `wallets=3`, `ledger_transactions=1`, `ledger_entries=2`, `audit_events=1`, `demo_catalog_entries=3`, `asset_references=3`)
  - Leitura real sob `cz_fc_runtime` com `sslmode=verify-full` = **`true`**.

### Avaliação Técnica de WAL / PITR e PgBouncer
- **WAL / PITR (`NOT_ENABLED`):** `wal_level = replica` e diretório `.runtime-nextgen/pgdata-15a1/archive_wal/` já provisionados no `postgresql.conf`. Enquanto o ambiente permanece local sintético sem carga de produção, o backup lógico diário (`97 KB`) + timer systemd atende sem custo operacional extra; caso seja necessário RPO < 5 min, basta habilitar `archive_mode = on` + `pgBackRest` local em `.runtime-nextgen/pgdata-15a1/archive_wal`.
- **PgBouncer (`NOT_INSTALLED`):** o serviço Go usa `pgxpool` nativo com `SET LOCAL` transacional (`fc_sec.set_tx_context`), `MaxConns=64` (ou `8` sob perfis restritos) e isolamento validado no teste `A14` (`MaxConns=1`). Instalar PgBouncer agora seria redundante; se adotado no futuro, usar `session` ou `transaction pooling` garantindo `DISCARD ALL`/ausência de estado fora de `SET LOCAL` e zero `trust`.

---

## 2. Baseline de Performance e Durabilidade (`make db-benchmark` / `make db-doctor`)

### Configurações Aplicadas para o Host (`16` vCPU · `13 GiB` RAM · NVMe)
- `shared_buffers = '512MB'`, `effective_cache_size = '4GB'`, `work_mem = '8MB'`, `maintenance_work_mem = '128MB'`, `random_page_cost = 1.1`, `effective_io_concurrency = 200`, `max_connections = 100`.
- Durabilidade preservada integralmente: `fsync = on`, `synchronous_commit = on`, `full_page_writes = on`, `ssl = on`.
- Tamanho atual de `corezero_15a1`: **`9.352.883` bytes** (~`8,9 MiB`); `cache_hit_ratio = 99.984%` (`blks_hit = 174.929`, `blks_read = 28`); `deadlocks = 0`; `temp_files = 0`; slow queries (`>= 200ms`) = `[]`.

### `EXPLAIN (ANALYZE, BUFFERS)` Somente Leitura (`cz_fc_runtime`, TLS `verify-full`)

| Consulta | Nó Principal | Planning (ms) | Execução (ms) | Shared Hit / Read | Linhas |
|---|---|---|---|---|---|
| `revoked_tokens_lookup` | `Index Scan` (`revoked_tokens_pkey`) | `0.354` | `0.018` | `2` / `0` | `0` |
| `wallets_by_id` | `Index Scan` (`wallets_pkey`) | `0.327` | `0.028` | `2` / `0` | `1` |
| `ledger_entries_paginated` | `Limit` -> `Index Scan` (`idx_ledger_entries_wallet_cursor`) | `0.544` | `0.110` | `1` / `0` | `0` |
| `presentation_catalog_join` | `Limit` -> `Sort` -> `Nested Loop Left` (`idx_asset_references_demo_entry`) | `0.550` | `0.103` | `10` / `0` | `3` |

- `pg_stat_statements`: ativo via `shared_preload_libraries='pg_stat_statements'`; consultas lidas por `cz_fc_monitor` exibem `<insufficient privilege>` no texto SQL literal (comportamento esperado de `pg_monitor`, preservando confidencialidade dos literais de consulta enquanto coleta `calls`, `mean_exec_ms` e buffers).
