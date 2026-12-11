# 06 — Reconciliação de Backup e Recuperação (`VERIFIED_LOCAL`)

- **Fonte auditada:** `.cassino-final-acceptance-01-stack/evidence/backup-rpo-rto.json` (sem repetição desnecessária do snapshot AEAD, pois o layout dos armazenamentos não foi alterado nesta missão).
- **Verificação automatizada:** `verify-regressions.sh` (`backupReconciliation.consistent = true`).

## 1. Reconciliação Exata: `11` vs `7` vs `18` Objetos

O relatório anterior mencionava "snapshot de 11 arquivos" junto a listas de banco e manifestos. A reconciliação direta do artefato `backup-rpo-rto.json` comprova que os dois conjuntos representam camadas distintas somando **`18` artefatos lógicos**:

| Camada do Snapshot AEAD | Quantidade | Itens Exatos Restaurados |
|---|---|---|
| **Arquivos de mídia (`files_count_restored`)** | **11** | `9` arquivos em `storage/` (anexos + avatares) + `2` arquivos em `cms-assets/` (variantes WebP) |
| **Bancos e manifestos de integridade** | **7** | `pg.dump`, `pam.db`, `analytics.db`, `sqlite-parity.json`, `pg-parity.txt`, `config-manifest.json`, `checksums.sha256` |
| **Total lógico consolidado** | **18** | Cobertura completa sem exportação de segredos |

## 2. Diretórios Excluídos por Design do Snapshot

- `ge-data/` (EventBook WAL demonstrativo efêmero);
- `mailpit.db` (caixa SMTP efêmera de homologação);
- `redis/` (cache volátil sem persistência em disco).

## 3. Escopo Real de RPO e RTO (Sem Generalização)

- **RTO observado:** **`443 ms`** para restauração local do conjunto de arquivos sintéticos de homologação em disco SSD local. Em volumes maiores de produção ou sobre rede/object storage, o RTO crescerá proporcionalmente ao tamanho de `pg.dump` e `storage/`.
- **RPO observado:** **`4 s`** comprovados em cenário de mutação pós-snapshot (`T1 = T0 + 4s`): registros gravados após `T0` em PostgreSQL, `pam.db`, `analytics.db` e `storage/` **não** constam no snapshot `T0`. O valor `RPO = 0s` aplica-se apenas na ausência de escritas entre snapshot e restauração.
