# 04 — Criptografia em Repouso e Decisão Arquitetural (`SQLite / AEAD`)

- **Commit:** `c80def9e`.
- **Avaliação de Runtime:** o runtime oficial do Backoffice é Node.js `v24.23.0` utilizando `node:sqlite` (`DatabaseSync`) embutido, sem suporte nativo a extensão SQLCipher. O binário CLI `sqlcipher` também não está instalado neste host (a PoC da `SECURITY-03` rodou anteriormente apenas com pacote temporário isolado em `/tmp`).

## Decisão Arquitetural Fundamentada

1. **Não substituir o banco inteiro nesta etapa:** trocar `node:sqlite` por bindings nativos C++ (`better-sqlite3-multiple-ciphers`) exigiria compilação nativa/ABI fora de offline-freeze e revalidação de concorrência WAL. Os bancos ativos (`pam.db`, `analytics.db`) permanecem intactos com chaves MFA já cifradas em **AES-256-GCM** (`mfa-crypto.ts`).
2. **Envelope AEAD de Campo Implementado (`apps/backoffice/src/lib/security/field-crypto.ts`):** padrão `AES-256-GCM` com keyring rotacionável (`IGC_STORAGE_ENCRYPTION_KEYS`), AAD obrigatória `table:rowId:column`, fail-closed na ausência/erro de chave e limpeza de páginas livres (`PRAGMA secure_delete = ON`, `VACUUM`, `wal_checkpoint(TRUNCATE)`).
3. **Contorno Operacional Obrigatório para Produção:** volume criptografado em bloco (LUKS / dm-crypt) gerenciado pelo SO/provedor com chaves em KMS externo. **O risco de arquivo SQLite não cifrado integralmente permanece explicitamente aberto (`RR-05` / `PARTIAL`).**

## 11 Cenários Executados em SQLite WAL Descartável (`storage-encryption-eval.test.ts` — PASS)

`1.` Criação WAL + `secure_delete=ON`; `2.` Migração plaintext -> AEAD + `VACUUM` + ausência de plaintext em `.db`/`.db-wal`; `3.` Leitura AEAD + rejeição de AAD trocada; `4.` Escrita concorrente (`busy_timeout`); `5.` Concorrência leitor+escritor; `6.` Checkpoint `WAL TRUNCATE`; `7.` Backup `VACUUM INTO` com `chmod 0600`; `8.` Restore + `PRAGMA integrity_check = ok`; `9.` Rotação `v1 -> v2` + rejeição pós-remoção `v1`; `10.` Falha fechada com chave ausente/curta; `11.` Recuperação após WAL não checkpointado.
