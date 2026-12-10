# 07 — Backup Coordenado e Validação de Restore (RPO/RTO Reais)

- **Snapshot cifrado AES-256-GCM:** `2026-12-10T18:22:50Z` (`chmod 600`, chave `chmod 600`, checksums validados: `true`).
- **Escopo real incluído e restaurado:**
  - PostgreSQL (`pg.dump` em banco temporário com paridade linha a linha: `true`)
  - `pam.db` (`PAM, RBAC, CMS, Suporte, Notificações, Preferências`) + `analytics.db` (integridade SQLite: `true`)
  - Arquivos de mídia: `11` restaurados = `9` em `storage/` (anexos + avatar) + `2` em `cms-assets/` (variantes WebP)
  - `config-manifest.json` (apenas nomes de variáveis; segredos nunca exportados no pacote)
- **Diretórios excluídos do pacote DR (documentado):** ge-data/ (EventBook WAL demonstrativo); mailpit.db (caixa SMTP efêmera de homologação); redis (cache volátil sem persistência).
- **RTO observado:** **`443 ms`**
- **RPO observado com mutação pós-snapshot (`T1 = T0 + 4s`):** **`4s`** (comprovado que gravações pós-T0 em PG, `pam.db`, `analytics.db` e `storage/` não constam no snapshot T0; `RPO = 0s` aplica-se somente quando não há gravações após o snapshot).
