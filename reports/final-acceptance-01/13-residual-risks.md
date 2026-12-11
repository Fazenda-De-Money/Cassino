# 13 — Riscos Residuais Abertos (`FINAL-ACCEPTANCE-01`)

| ID | Severidade | Status | Descrição Real e Condição de Fechamento |
|---|---|---|---|
| **RR-01** | **ALTA** | **Aberto** | Banco compartilhado PostgreSQL `:5438` intocado e `125` achados históricos do Git (`83` fingerprints únicos: `72` PGSoft H5 removidos, `49` fixtures/testes, `4` labs) permanecem no histórico porque não houve `git filter-repo` nem rotação externa autorizada. Executar janela formal de rotação antes de uso não local. |
| **RR-02** | **ALTA** | **Aberto** | `pam.db`, `analytics.db`, `mailpit.db`, `storage/` e `cms-assets/` ativos permanecem em texto claro no disco em `node:sqlite` (SQLCipher 4.5.6 validado apenas em PoC externo; apenas `mfa_secret_enc` usa AES-256-GCM aplicacional). Exige criptografia de volume (`LUKS/dm-crypt`). |
| **RR-03** | **ALTA** | **Aberto** | Acesso administrativo privado em rede (`VPN / Zero Trust / mTLS`) segue `NOT_IMPLEMENTED` (`/admin/network`), dependendo de infraestrutura externa fora do escopo loopback. |
| **RR-04** | **MÉDIA** | **Mitigado parcialmente** | SMTP (`Mailpit v1.34.1`) e Antivírus (`ClamAV 1.5.5`) agora validados com motores reais locais; entretanto, neste host com múltiplos stacks paralelos, manter `clamd` residente consome `647–989 MB` RSS, ficando desligado fora da janela AV (operando fail-closed `423`). |
| **RR-05** | **MÉDIA** | **Mitigado parcialmente** | `Squawk`, `OWASP ZAP` (passivo/spider) e `pg_prove` (TAP SQL sem extensão C `pgtap`) foram executados; **`CodeQL` permanece `NOT_EXECUTED`** (falta de análise taint/dataflow interprocedural). `Squawk` apontou alertas de lock/timeout em migrations históricas já aplicadas. |
| **RR-06** | **INFORMATIVO** | **Por design** | `REAL_MONEY_ENABLED=false`, zero operações financeiras reais, `17` títulos não autorizados bloqueados/em quarentena (`NOT_APPROVED_FOR_PRODUCTION`). |
