# 17 — Riscos Residuais Abertos (`HOMOLOGATION-OPS-01`)

| ID | Severidade | Área | Descrição e Condição de Encerramento |
|---|---|---|---|
| **RR-01** | **ALTA** | **Banco Compartilhado `:5438`** | A instância compartilhada `:5438` permaneceu inalterada por diretriz de isolamento. O procedimento foi validado integralmente na instância descartável `:15680`; executar o plano (`05-credential-rotation-plan.md`) em janela formal sobre o ambiente compartilhado. |
| **RR-02** | **ALTA** | **SQLite em Repouso (Sem SQLCipher)** | `node:sqlite` não suporta SQLCipher nativo (`sqlcipher` CLI também ausente). Embora `mfa_secret` use AES-256-GCM e `field-crypto.ts` valide AEAD rotacionável, `pam.db` e `analytics.db` dependem de criptografia de volume (LUKS/dm-crypt) no host operacional. |
| **RR-03** | **ALTA** | **Rede Privada Administrativa** | WebAuthn passou a operar localmente no Backoffice, porém VPN WireGuard / Zero Trust / mTLS na borda continuam apenas documentados (`06-admin-security.md`). Não expor `:4223` publicamente sem camada privada. |
| **RR-04** | **MÉDIA** | **Serviços Auxiliares Locais** | Mailpit (`18685/18686`), ClamAV (`18687`) e coletor Prometheus/OTel externo não possuem binários oficiais neste host; validados por emuladores/adaptadores compatíveis em loopback. Substituir por `mailpit`/`clamd` e stack OTel gerenciada em ambiente de staging/produção. |
| **RR-05** | **MÉDIA** | **Scanners Não Executados** | `OWASP ZAP`, `CodeQL`, `pg_prove` e `Squawk` permaneceram `NOT_EXECUTED` por ausência dos binários no host. Executar em pipeline CI dedicada antes de qualquer release candidato externo. |
| **RR-06** | **INFORMATIVO** | **Escopo Demonstrativo** | `REAL_MONEY_ENABLED=false`, `17` títulos bloqueados/quarentena preservados e `0` fluxos monetários reais habilitados (`NOT_APPROVED_FOR_PRODUCTION`). |
