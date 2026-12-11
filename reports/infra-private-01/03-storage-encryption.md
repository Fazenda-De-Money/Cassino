# 03 — Criptografia em Repouso e Decisão Arquitetural (`PARTIALLY_VERIFIED`)

- **Classificação real:** `PARTIALLY_VERIFIED` para proteção em repouso integral; `OWNER_ACTION_REQUIRED` para criptografia de volume (`LUKS2/dm-crypt`).
- **Não declarado como integral:** Apenas `mfa_secrets` possui cifra autenticada aplicacional AES-256-GCM (`enc:v1:`). Bancos ativos e diretórios de mídia seguem em claro no sistema de arquivos.

## 1. Teste de Compatibilidade Real (`verify-encryption-assessment.sh`)

1. **`node:sqlite` vs `SQLCipher 4.5.6`:**
   - Banco cifrado real criado pelo binário oficial `sqlcipher 4.5.6`.
   - Tentativa de leitura via `node:sqlite` (`DatabaseSync`) falhou com `ERR_SQLITE_ERROR: file is not a database`.
   - Driver `better-sqlite3-multiple-ciphers` ou módulo nativo C++ compatível com ABI Node não está disponível no cache offline sem compilação/dependência externa.
2. **Estado atual observado no disco (`$S`):**
   - `pam.db`, `analytics.db` e `mailpit.db` possuem cabeçalho literal `"SQLite format 3"` em claro.
   - `mfaSecretsPrefixEncV1: true` confirmado.
   - Permanece exposto em claro no sistema de arquivos sem volume criptografado:
     - `pam.db` e WAL associado (`users.email`, `display_name`, `support_*`, `cms_*`, `audit_logs`);
     - `analytics.db` e WAL associado (`analytics_events`, `aggregates`, `service_checks`);
     - `mailpit.db` (mensagens SMTP efêmeras de homologação);
     - `storage/` (anexos/avatares binários) e `cms-assets/` (variantes WebP), protegidos apenas por ACL POSIX `0700`/`0600`.
3. **Ferramenta disponível no host:** `/usr/sbin/cryptsetup` (`cryptsetup 2.7.0 flags: UDEV BLKID KEYRING FIPS KERNEL_CAPI HW_OPAL`).

## 2. Decisão Arquitetural e Risco Mantido Aberto

- **Decisão:** Manter `node:sqlite` nativo sem substituição especulativa em runtime neste ciclo e **NÃO** migrar bancos ativos sem driver validado.
- **Controle definitivo exigido (`OWNER_ACTION_REQUIRED`):** Provisionamento pelo proprietário (via `sudo cryptsetup`) de volume **LUKS2 / `dm-crypt`** dedicado para `/var/lib/corezero/{pam,analytics,storage,cms-assets,backups}` com chave gerenciada externamente ao volume de dados (TPM2/KMS/KeyHybrid) e preservação de WAL/arquivos temporários (`SQLITE_TMPDIR` dentro do mesmo mount cifrado).
- **Alternativa futura de código:** Caso não haja LUKS2 em ambiente gerenciado, migrar tabelas remanescentes de PAM/Analytics para PostgreSQL sob volume criptografado ou envelope AEAD dedicado por coluna sensível com chaves segregadas.
