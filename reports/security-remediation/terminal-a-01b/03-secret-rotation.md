# 03 — Rotação de Credenciais e Classificação de Material Sensível

- **Achados relacionados:** `AUDIT-A-CRIT-004`, `AUDIT-A-HIGH-004`, `AUDIT-A-HIGH-005`, `AUDIT-A-HIGH-011`
- **Regra seguida:** nenhum valor bruto de chave privada, senha ou token foi impresso nos logs ou relatórios; apenas metadados públicos do certificado, caminhos e fingerprints sanitizados.

## 1. Investigação da Chave TLS Comprometida (`server.key` / `server.crt`)

- **Localização histórica:** commits `48ba2a763072` (`2026-12-08 21:24 +0000`) e `2aeca27f329a` (`2026-12-08 23:15 +0000`), em `services/pgsoft-h5/server.key` e `services/pgsoft-h5/src/server.key` (removidos do working tree em `cd391db6`).
- **Metadados do certificado associado (`2aeca27f329a:services/pgsoft-h5/server.crt` via `openssl x509`):**
  - `Subject`: `C = BR, ST = AL, L = MACEIO, O = HERCULES API, OU = API HERCULES`
  - `Issuer`: `C = BR, ST = AL, L = MACEIO, O = HERCULES API`
  - `Validade`: `notBefore=Feb 14 20:52:31 2024 GMT` · `notAfter=Feb 13 20:52:31 2025 GMT` (**EXPIRADO**)
  - `SHA-256 Fingerprint`: `EF:16:E6:57:E8:F1:D2:54:7A:A0:E6:63:49:DE:B2:17:26:92:50:9B:FD:1A:B4:84:7B:04:54:E1:42:B9:75:4E`
- **Consumidores ativos confirmados:** **0**. Os ambientes `financial-core` e `deploy/cais` utilizam scripts efêmeros locais com `chmod 600` e TLS próprio quando ativado.
- **Classificação:** `CONFIRMED_COMPROMISED` no histórico Git / `EXPIRED_CERTIFICATE` / `ROTATION_REQUIRED` caso alguma infra externa ainda aceite essa chave.

## 2. Matriz Completa de Segredos e Credenciais

| Artefato / Variável | Escopo | Classificação | Ação aplicada nesta missão | Responsável pendente |
| --- | --- | --- | --- | --- |
| `services/pgsoft-h5/{,src/}server.key` | Histórico Git (`2aeca27f`, `48ba2a76`) | `CONFIRMED_COMPROMISED` | Removido do working tree (`cd391db6`); `0` hits no working tree | Dono do repo (decisão pós-PR sobre expurgo ou aceitação de histórico privado) |
| Senhas `cz-fc-*-local-scram` (`000004`, `000008`) | Migrations PG & runtime | `LOCAL_DEVELOPMENT` / `ROTATION_REQUIRED` | Comando `migrate -action=rotate-passwords` (`d587064a`) + bloqueio no `pool.go:92-96` | Operador DB local (`:5438`) e CAIS staging |
| `DEV_INTERNAL_BFF_SECRET` fallback | Player -> PAM BFF | `ROTATION_REQUIRED` | Fallback hardcoded removido (`cd391db6`); mínimo 16 chars em runtime | Deploy/CAIS env (`PAM_INTERNAL_BFF_SECRET`) |
| `IGC_LAB_TOTP_SEED` determinístico | Backoffice MFA | `LOCAL_DEVELOPMENT` | Bloqueado fora de `test` (`aab6b5fc`) | Admin staging (seeds aleatórios per-user) |
| `JWT_SECRET` / `CORE_ZERO_TOKEN_SECRET` / `REDIS_PASSWORD` | Runtime containers | `LOCAL_DEVELOPMENT` | `compose.staging.yml` exige `${VAR:?}` sem default fraco | Operador CAIS ao subir stack real |
| Chaves LLM / GitHub / Cloudflare / MCP | Ambiente do host (`kh`) | `SYNTHETIC_TEST_ONLY` / `UNKNOWN` | Confirmado `0` vazamentos no working tree/repo via `gitleaks` | Governança KeyHybrid (`kh`) fora do repositório |

## 3. Protocolo de Rotação Segura (`migrate -action=rotate-passwords`)

- As 6 roles gerenciadas (`cz_fc_runtime`, `cz_fc_migrator`, `cz_fc_backup`, `cz_fc_readonly`, `cz_fc_auditor`, `cz_fc_reconciler`) têm suas senhas rotacionadas via variáveis `CZ_FC_*_PASSWORD` com mínimo de 24 caracteres e rejeição explícita de strings terminadas em `-local-scram`, sem registrar valores em logs ou erros.
