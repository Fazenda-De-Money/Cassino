# 14 — Privacidade e Armazenamento Local (`SQLite / PAM`)

Auditoria de `apps/backoffice/src/db/connection.ts`, `schema.ts`, `audit.ts`, `account-service.ts`, `credentials-service.ts` e `password-reset-service.ts`.

## 1. Controles Existentes e Verificados
- **Permissões de sistema de arquivos (`connection.ts:28-50`):** diretório criado/ajustado para `0700`; arquivo SQLite e auxiliares `-wal` e `-shm` restringidos a `0600` após inicialização e criação de tabelas (`security-storage-privacy.test.ts` aprovado).
- **Integridade WAL & FKs:** `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`.
- **Trilha de auditoria e outbox (`audit.ts:14`, `password-reset-service.ts`):** cadeia criptográfica append-only (`verifyAuditChain`) e redação automática de campos sensíveis (`password`, `token`, `mfa_secret_enc`) em `audit_logs` (`token_preview_ref` no outbox usa prefixo `redacted:`).

## 2. Achado Arquitetural de Armazenamento em Repouso (`MEDIUM` Backlog)
- **Coluna `users.mfa_secret_enc` sem cifragem real em repouso:**
  - `apps/backoffice/src/lib/services/pam/account-service.ts:229`: grava o segredo Base32 do TOTP diretamente na coluna `mfa_secret_enc`.
  - `apps/backoffice/src/lib/services/auth/credentials-service.ts:338,448` e `account-service.ts:252,290`: consomem `mfa_secret_enc` diretamente em `verifyTotpCode(...)` sem descriptografia.
- **SQLite sem criptografia de disco/arquivo:** o arquivo `.db` + `-wal` depende hoje apenas das permissões POSIX (`0600` / `0700`) no volume local.

## 3. Plano Técnico de Cifragem, Retenção e Anonimização (LGPD)
1. **Curto prazo (Cifragem de envelope para `mfa_secret_enc`):** encriptar o segredo TOTP com `AES-256-GCM` + chave mestre de envelope via env/KMS (`IGC_MFA_ENCRYPTION_KEY`) e prefixo versionado `enc:v1:<iv>:<tag>:<ciphertext>`, mantendo leitura compatível em janela transitória para chaves sintéticas legadas.
2. **Médio prazo (SQLCipher ou migração do PAM para PostgreSQL com TDE):** avaliar substituição de `node:sqlite` por módulo com suporte SQLCipher (`better-sqlite3-multiple-ciphers`) **ou** consolidação do PAM no PostgreSQL 17 em volume criptografado (LUKS/KMS) com RLS próprio para evitar fragmentação de backup WAL local.
3. **Retenção, Anonimização e Exclusão LGPD (dados sintéticos):**
   - `sessions` e `refresh_token_history` expiradas/revogadas: expurgo após 30 dias.
   - Contas com status `CLOSED` após retenção legal simulada: anonimizar `email` (`closed-<sha256_prefix>@anon.invalid`), `display_name`, limpar `mfa_secret_enc` e revogar sessões ativas, preservando `audit_logs` sem PII direto para manter integridade da cadeia SHA-256.
   - Nunca alterar bancos compartilhados ao testar esta migração; usar fixtures sintéticos em `/tmp`.
