# 11 — Completude de Backup e Restauração sob `FORCE RLS`

Prova executada em PostgreSQL `17.12` descartável (`127.0.0.1:19438`) entre o banco de origem `corezero` (populado com duas identidades sintéticas `syn_identity_a`, `syn_identity_b` e tesouraria `syn_system_treasury`) e o banco limpo restaurado `corezero_restore`.

## 1. Validação de Controle de Acesso ao Dump
| Role | Comando Executado | Resultado Real |
| --- | --- | --- |
| `cz_fc_runtime` | `pg_dump --enable-row-security -U cz_fc_runtime -d corezero` | **Negado** (`DUMP_RUNTIME_DENIED=true`, exit != 0; sem contexto/permissão de dump global) |
| `cz_fc_readonly` | `pg_dump --enable-row-security -U cz_fc_readonly -d corezero` | **Negado** (`DUMP_READONLY_DENIED=true`, exit != 0) |
| `cz_fc_backup` | `pg_dump --enable-row-security -Fc -U cz_fc_backup -d corezero` | **Sucesso** (`-rw-------` / `0600`, `104.666 bytes`) sob policies `USING ((SELECT current_user) = 'cz_fc_backup')` da migration `000010` (sem `BYPASSRLS`) |

## 2. Matriz Comparativa Antes (`corezero`) vs Depois (`corezero_restore`)

`diff -u before.txt after.txt` retornou **saída vazia** (`BACKUP_RESTORE_EXACT_MATCH=true`):

| Verificação | Origem (`corezero`) | Restaurado (`corezero_restore`) | Status |
| --- | --- | --- | --- |
| Contagem nas 13 tabelas | `3 \| 3 \| 2 \| 4 \| 1 \| 2 \| 1 \| 1 \| 1 \| 1 \| 10 \| 1 \| 1` | `3 \| 3 \| 2 \| 4 \| 1 \| 2 \| 1 \| 1 \| 1 \| 1 \| 10 \| 1 \| 1` | Idêntico |
| Registros por identidade (`wallets`) | `A=1`, `B=1`, `SYS=1` | `A=1`, `B=1`, `SYS=1` | Idêntico |
| Constraints / Índices / Sequences | `194` / `39` / `3` | `194` / `39` / `3` | Idêntico |
| Funções / Triggers / Policies / Grants `cz_fc_backup` | `7` / `9` / `67` / `13` | `7` / `9` / `67` / `13` | Idêntico |
| `SHA256(wallets)` | `189ba485a9fd43d490339ea189b26c4cb2e2d4c16a15e054a40ff2009871143e` | `189ba485a9fd43d490339ea189b26c4cb2e2d4c16a15e054a40ff2009871143e` | Match exato |
| `SHA256(ledger_entries)` | `ca0f58e48258994ad72a9217e1e62dec238084863e05013cf8d5dbbaf78b5fc3` | `ca0f58e48258994ad72a9217e1e62dec238084863e05013cf8d5dbbaf78b5fc3` | Match exato |
| `SHA256(wallet_reservations)` | `6c77089ac83beb33c4e9f00f1e1f44db52683c728cfafba771e7634a50b7a54b` | `6c77089ac83beb33c4e9f00f1e1f44db52683c728cfafba771e7634a50b7a54b` | Match exato |
| `SHA256(audit_events)` | `827249d2c4cc84b321d9e6af288a15945907d10fe46807268322f2e2c5183b79` | `827249d2c4cc84b321d9e6af288a15945907d10fe46807268322f2e2c5183b79` | Match exato |
