# Relatório de Proteção do Armazenamento Local (SQLCipher PoC) — RR-05

- **Status honesto:** `POC_VERIFIED_DISPOSABLE_ONLY`.
- **Avaliação de compatibilidade no runtime ativo:** `apps/backoffice` utiliza `node:sqlite` (`DatabaseSync`, Node 24 built-in), que **não** inclui suporte nativo a SQLCipher/AES por página. Permissões de arquivo `0600` e diretório `0700` não constituem criptografia de armazenamento.
- **Artefato avaliado:** SQLCipher oficial [`v4.21.0`](https://github.com/sqlcipher/sqlcipher/releases/tag/v4.21.0) (SQLite `3.54.1`, licença `BSD-3-Clause`, tarball `sha256:d5dbdde14020dcfaf30467b76481d3ea69abfd587197ada3faa56da85749895e`), compilado isoladamente em `/tmp/sqlcipher-poc-build` com OpenSSL (`libcrypto`). Nenhum binário global foi instalado com `sudo` e nenhum banco ativo foi migrado.

## Matriz dos 11 Cenários Testados (`scripts/security/verify-sqlcipher-poc.sh`)
1. **Criação cifrada (`PRAGMA key`):** PASS — cabeçalho `SQLite format 3` ausente no arquivo.
2. **Escrita sintética:** PASS — sentinela ausente no arquivo bruto no disco.
3. **Leitura com chave válida:** PASS — contagem exata (`2`).
4. **Migração plaintext -> SQLCipher (`sqlcipher_export`):** PASS — hash `bc52a7...` preservado sem texto claro.
5. **Modo WAL ativo:** PASS — `.db-wal` (8.272 bytes) sem string sentinela em claro.
6. **Backup sob `umask 077`:** PASS com achado técnico — SQLCipher `4.21.0` recusa `.backup` (`backup is not supported with encrypted databases`); backup cifrado via `ATTACH ... KEY ...; SELECT sqlcipher_export('bkp');` gerou arquivo em modo `600`.
7. **Restore e integridade:** PASS — hash SHA-256 `3fc3bf...` idêntico entre origem e restaurado.
8. **Rotação (`PRAGMA rekey`):** PASS — chave antiga rejeitada; chave nova valida o mesmo hash.
9. **Chave incorreta:** PASS — abertura negada.
10. **Chave ausente:** PASS — abertura fail-closed negada.
11. **Recuperação pós-WAL não checkpointado:** PASS — `PRAGMA integrity_check = ok`, `rows = 3`.

## Caminho Recomendado Pós-INTEGRATION
- Migrar o Backoffice de `node:sqlite` para PostgreSQL 17 em volume criptografado (LUKS/KMS) em ciclo dedicado de banco, ou adotar driver nativo SQLCipher auditado antes de qualquer dado não sintético.
