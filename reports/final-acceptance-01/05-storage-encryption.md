# 05 — Criptografia de Armazenamento em Repouso

- **Status:** **`PARTIALLY_VERIFIED`** (`fullDbEncryptedAtRest = false`)
- **Runtime ativo:** `node:sqlite (Node v24.23.0 — sem driver SQLCipher nativo em runtime offline)`
- **Binário avaliado isoladamente:** `SQLCipher 4.5.6 community` (teste PoC de 11 cenários + teste adicional WAL/backup/chave inválida).

## Evidência em Disco (`pam.db`, `analytics.db`, `storage/`, `cms-assets/`)

- **Cabeçalho real dos bancos ativos:** `pam.db` = `"SQLite format 3"`, `analytics.db` = `"SQLite format 3"`, `mailpit.db` = `"SQLite format 3"`.
- **Campos cifrados/hasheados aplicacionalmente:**
  - `users.mfa_secret_enc`: `5` registros verificados, todos com prefixo AEAD `enc:v1:` (`AES-256-GCM`).
  - `password_hash` (`Argon2id`), `token_hash`/`refresh_token_hash` (`SHA-256`).
- **O que permanece em TEXTO CLARO no sistema de arquivos (risco aberto RR-02):**
  - pam.db (SQLite format 3 em claro): users(email, display_name, synthetic_handle), cms_items, cms_versions(title, description, payload_json), audit_logs(action, before_json, after_json), approval_requests
  - pam.db (tabelas support_*/notifications criadas sob demanda): subject, body, original_name em claro; storage_key
  - analytics.db (SQLite format 3 em claro): analytics_events, analytics_daily_aggregates, analytics_service_checks
  - mailpit.db (SQLite format 3 em claro): mensagens locais de recuperação de senha em homologação
  - pgdata/ (PostgreSQL 17 em claro no sistema de arquivos local) e ge-data/ (EventBook WAL do Game Engine em claro)
  - storage/ (anexos binários e avatares) e cms-assets/ em claro com permissão restrita 0700/0600
- **Mitigação operacional exigida fora do app:** Adotar criptografia integral de volume (LUKS/dm-crypt) no host ou volume dedicado com chaves fora do filesystem, mantendo AES-256-GCM aplicacional em mfa_secret_enc e backups cifrados.
