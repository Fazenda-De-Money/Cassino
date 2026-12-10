# 11 — Backups Coordenados e Disaster Recovery (`scripts/ops/backup-restore.sh`)

- **Commits:** `d8f36df1` e `6db564fa`.
- **Escopo Coberto em Snapshot Único (`umask 077`, permissão `0600`):**
  1. PostgreSQL descartável (`127.0.0.1:15680/corezero_ops`) via `pg_dump -Fc`.
  2. SQLite PAM (`pam.db`) via `VACUUM INTO` consistente em execução.
  3. SQLite Analytics (`analytics.db`) via `VACUUM INTO` consistente em execução.
  4. Diretórios `cms-assets` e `storage` (anexos + avatares) em `tar.gz`.
  5. Manifesto não sensível (`config-manifest.json` apenas com nomes das variáveis, sem valores) e `checksums.sha256`.
  6. Pacote final criptografado com **AES-256-GCM** (`backup.tar.gz.enc`) usando chave fora do pacote de evidências (`0600`).
- **Política de retenção proposta:** `7` diários locais, `4` semanais cifrados em armazenamento isolado, rotação de chave de criptografia de backup a cada `90` dias e teste mensal automatizado de restore-drill.

## Resultados Reais do Restore Drill (`evidence/backup-dr-drill.json`)

Executado em instância descartável após uploads reais de CMS, avatares e anexos:
- **`checksums_ok`:** `true` · **`sqlite_integrity_ok`:** `true` (`PRAGMA integrity_check = ok`) · **`pg_parity_ok`:** `true` (paridade tabela-a-tabela em banco temporário `core_zero_dr_drill` removido ao fim)
- **`files_count_original` / `files_count_restored`:** `8 / 8` (`parity_ok = true`)
- **`permissions_ok`:** `true` (`backup_mode = "600"`, `key_mode = "600"`)
- **RPO observado (idade do snapshot):** **`0 s`** (observado no drill; não extrapolar como SLA automático sem cron em produção)
- **RTO observado (descriptografar -> validar checksums -> restaurar PG+SQLite+arquivos -> conferir paridade):** **`386 ms`** (medido neste ambiente local com base sintética).
