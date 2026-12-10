# 09 — Riscos Residuais e Próximas Missões

## Riscos Residuais Mantidos (Declarados sem Omissão)

| ID | Risco | Estado | Próximo passo / Dono |
|---|---|---|---|
| `RR-01` | 125 achados históricos no histórico Git (`9c7342fd` e anteriores) | `CONTAINED_HISTORICAL` (`0` no diff `9c7342fd..HEAD`) | Revogar segredos antigos na origem; proibido `git filter-repo` |
| `RR-02` | Instância compartilhada PG `:5438` não tocada na integração | `RUNBOOK_READY_5438_DEFERRED` | Proprietário executar runbook de rotação das 7 roles em janela autorizada |
| `RR-04` | WebAuthn Admin e mTLS validados apenas como PoC; sem VPN/Zero Trust | `POC_VERIFIED_OPERATIONAL_PENDING` | Infraestrutura antes de qualquer exposição externa |
| `RR-05` | `node:sqlite` do PAM não possui SQLCipher nativo (PoC v4.21.0 em `/tmp` OK) | `POC_VERIFIED_DISPOSABLE_ONLY` | Migrar PAM para PostgreSQL ou runtime com SQLCipher antes de produção |
| `RR-07` | Políticas de retenção/anonimização LGPD sem aprovação jurídica final | `IMPLEMENTED_SYNTHETIC_POLICY_PROPOSED` | Revisão jurídica antes de habilitar expurgo automático |
| `RR-08` | `style-src` ainda usa `'unsafe-inline'` (CSP `script-src` 100% com nonce) | `FIXED_PARTIAL_STYLE_RESIDUAL` | Refatorar estilos dinâmicos restantes se exigido |
| `RR-10` | `semgrep`, `codeql-cli`, `zaproxy`, `pg_prove`, `squawk` ausentes no host | `RESIDUAL_TOOLING_PENDING` | Rodar em pipeline CI/ambiente dedicado |
| `RR-14` | Credenciais externas (GitHub/Cloudflare/CAIS/IA) fora do escopo local | `EXTERNAL_OWNER_ACTION_REQUIRED` | Gestão pelos donos das contas |
| `RR-16` | Quarentena de anexos de suporte sem antivírus local (`UNSCANNED_NO_LOCAL_AV`, HTTP `423`) | `FAIL_CLOSED_OPERATIONAL` | Integrar scanner AV (ex.: ClamAV/ICAP) para liberar downloads |
| `RR-17` | E-mail de recuperação (`simulated_email_outbox`) somente simulado | `LOCAL_SIMULATED_ONLY` | Adapter SMTP transacional antes de homologação externa |

## Próximas Missões Sugeridas

1. **HOMOLOGATION-OPS-01:** Rotacionar credenciais da instância PG `:5438` seguindo `reports/security-03/05-credential-rotation-runbook.md`, validar VPN/mTLS operacional e scanner AV para sair da quarentena `423`.
2. **COMPLIANCE-LEGAL-01:** Revisão jurídica das políticas LGPD (`RR-07`), campanha/licenciamento dos arcades bloqueados e aprovação de conteúdo CMS inicial (categorias/capas).
3. **OBSERVABILITY-RETENTION-01:** Agendar jobs de purga de órfãos CMS (>7d) e retenção de analytics (`purgeExpired`) além de ligar adapter SMTP transacional para `/recover`.
