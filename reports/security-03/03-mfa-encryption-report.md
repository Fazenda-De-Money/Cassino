# Relatório de Criptografia do Material MFA — RR-06

- **Implementação:** `apps/backoffice/src/lib/security/mfa-crypto.ts` e CLI `apps/backoffice/src/db/mfa-crypto-cli.ts`.
- **Algoritmo:** `AES-256-GCM` nativo via Node.js `node:crypto` (zero algoritmo próprio).
- **Formato do registro (`users.mfa_secret_enc`):** `enc:v1:<keyId>:<ivB64Url>:<tagB64Url>:<ciphertextB64Url>`.
  - `iv`: 12 bytes gerados por `crypto.randomBytes(12)`.
  - `tag`: 16 bytes GCM auth tag.
  - `AAD`: `core-zero:mfa-totp:v1:<userId>` (impede movimentação de ciphertext entre contas).

## Gerenciamento de Chaves e Falha Fechada
- Chaves externas carregadas via `IGC_MFA_ENCRYPTION_KEYS` (`keyId:hex64_ou_b64url32,...`) e `IGC_MFA_ACTIVE_KEY_ID` (ou `IGC_MFA_ENCRYPTION_KEY` como fallback `v1`).
- Validação estrita de 256 bits (32 bytes) e `keyId` `/^[a-zA-Z0-9_-]{1,32}$/`.
- **Fail-closed:** em `NODE_ENV=production` ou `IGC_MFA_REQUIRE_KEY=true`, ausência de chave válida lança `MFA_ENCRYPTION_KEY_REQUIRED`. Chaves não são armazenadas no SQLite nem impressas em logs/erros.
- **Retrocompatibilidade controlada:** `decryptMfaSecret()` recusa plaintext legado (`LEGACY_PLAINTEXT_MFA_FORBIDDEN`); somente `migratePlaintextMfaSecrets(db)` aceita migrar registros antigos para `enc:v1:...` em transação atômica auditada (`MFA_SECRET_ENCRYPTION_MIGRATED`).

## Cobertura de Leitores/Escritores e Verificação
- Todos os consumidores integrados: `seed.ts`, `provision-admin.ts`, `pam/account-service.ts` (`setupMfaSecret`, `enableMfa`, `disableMfa`) e `auth/credentials-service.ts` (`loginUser`, `verifyMfaLoginChallenge`).
- **Suíte `tests/integration/mfa-encryption.test.ts` (3/3 PASS):**
  1. Provisionamento admin em `production` e setup player gravam `enc:v1:...` sem plaintext.
  2. Migração plaintext -> cifrado + rotação `k1 -> k2` (`rotateEncryptedMfaSecrets`) + remoção de `k1` com TOTP funcional e 0 vazamentos em `audit_logs`.
  3. Rejeição comprovada para chave incorreta, ciphertext/tag adulterados, troca de `userId` (AAD) e produção sem chave externa.
- **Verificação live (`:19300` em `NODE_ENV=production`):** banco seedado com `encryptedMfaRows: 7`, `plaintextMfaRows: 0`.
