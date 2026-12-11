# 12 — Riscos residuais (preservados; não resolvidos pela integração)

| ID | Risco | Origem | Severidade | Dono / próximo passo |
|---|---|---|---|---|
| RR-01 | Rotação de credenciais do PostgreSQL `:5438` (instância legada compartilhada) | A | ALTA | proprietário: janela de rotação. Instância não tocada |
| RR-02 | Revogação de segredos históricos no Git (não reescrever histórico) | A | ALTA | revogar na origem. Proibido `git filter-repo` |
| RR-03 | Blocklist de senhas ampliada (hoje lista local) | A | MÉDIA | missão de auth |
| RR-04 | Zero Trust / VPN / WebAuthn / mTLS para o admin | A | ALTA antes de exposição | infraestrutura |
| RR-05 | SQLite do PAM sem criptografia em repouso | A | MÉDIA | storage |
| RR-06 | `mfa_secret_enc` armazenado sem cifra (proteção de material MFA); o provisionamento novo herda o mesmo formato | A | ALTA | KMS/envelope encryption |
| RR-07 | Retenção/anonimização LGPD (contas `CLOSED`) | A | MÉDIA | privacidade |
| RR-08 | CSP com `'unsafe-inline'` (falta nonce) | A | MÉDIA | front + A |
| RR-09 | Imagens de container sem digest `@sha256` (FC, GE, sim-report, payments, compose) | A | MÉDIA | release |
| RR-10 | OWASP ZAP, CodeQL, `pg_prove` e Squawk **não executados** (indisponíveis sem fonte autorizada) | A | MÉDIA | ferramentas |
| RR-11 | Bootstrap v1 aplicado uma única vez: novas permissões (CMS/Suporte/Analytics) exigem passo versionado v2 | C (novo) | MÉDIA | ver relatório 13 |
| RR-12 | Bloqueio anti força bruta por usuário afeta execuções repetidas de teste (comportamento correto) | C | BAIXA | usar contas sintéticas distintas por bateria |
| RR-14 | Preferências pessoais (favoritos, recentes, notificações, avatar) só no `localStorage`, isoladas por conta mas sem sincronizar entre dispositivos; limite de 8 identidades por navegador | C | BAIXA | endpoint de preferências no PAM |
| RR-15 | Runbook de backup precisa fixar `umask 077` (o dump herda o umask do operador) | C | BAIXA | operação |
| RR-13 | Arte em produção com 7,1 MB de PNG de evidência versionados em `reports/functional-03` (peso do repositório) | B | BAIXA | avaliar Git LFS |

- **Infraestrutura externa:** nenhuma alteração. Itens RR-01, RR-02 e RR-04 dependem do proprietário.
- **Dinheiro real:** desativado (`REAL_MONEY_ENABLED=false`). Valores FCRED são sintéticos.
