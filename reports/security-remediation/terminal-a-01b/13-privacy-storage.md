# 13 — Privacidade e Armazenamento SQLite do PAM (`AUDIT-A-MED-006`)

- **Status final:** `PARTIALLY_FIXED` (permissões estritas, redação de tokens/logs e retenção parcial protegida aplicados; criptografia em repouso em disco e exclusão/anonimização LGPD cross-store permanecem pendentes).

## 1. Mapeamento do Armazenamento Local (`apps/backoffice/src/db/`)

| Elemento | Caminho / Tabela | Dados / Proteção Atual | Situação |
| --- | --- | --- | --- |
| Banco SQLite PAM | `apps/backoffice/src/db/connection.ts` | Diretório criado com `0700`; arquivo DB, `-wal` e `-shm` forçados a `0600` (`chmodSync`) | Verificado em `security-storage-privacy.test.ts` PASS |
| Usuários & Verificação | `users`, `user_verifications` (`schema.ts:111-123`) | Dados sintéticos de homologação (`@lab.igaming.test`, `kyc_synthetic_ref`) | Sem SQLCipher / criptografia em repouso no volume |
| Redefinição de senha | `simulated_email_outbox` (`password-reset-service.ts`) | Salva apenas `redacted:<hash>` em `token_preview_ref` (`aab6b5fc`) | Verificado (zero token em claro) |
| Auditoria imutável | `audit_logs` (`audit.ts`) | Hash-chain (`verifyAuditChain`) e redação de `password`, `token`, `mfa_secret_enc` | Verificado em `security-storage-privacy.test.ts` |
| Telemetria de risco local | `/tmp/core-zero-admin-risk-v1.json` (`admin-risk-store.ts`) | Diretório `0700`, arquivo `0600` (`24133605`) | Apenas estado sintético; mutação de config bloqueada fora de `test` |

## 2. Riscos Residuais LGPD

1. Volume SQLite `cz_pam_sqlite` no `compose.staging.yml` depende de proteção de host/volume encriptado (não usa SQLCipher nem chave dedicada por tenant).
2. Fluxo automatizado de retenção/anonimização LGPD abrangendo SQLite + WAL do Game Engine + PostgreSQL Financial Core não faz parte do escopo desta remediação de contenção.
