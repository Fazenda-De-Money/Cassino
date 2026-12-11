# 12 — Matriz Final de Aceite dos Módulos (Taxonomia Oficial)

Classificação rigorosa segundo a Seção 17 de `FINAL-ACCEPTANCE-01` (detalhes em [module-inventory.json](module-inventory.json)):

| Módulo | Classificação Oficial | Evidência Principal | Limitação / Observação |
|---|---|---|---|
| PAM & Auth V2 & Sessões | `FULLY_VERIFIED_LOCAL` | `108` testes BO + `237` Player | Banco SQLite em claro (RR-02) |
| Recuperação de Senha (Mailpit real) | `FULLY_VERIFIED_LOCAL` | `REAL_LOCAL_SMTP_VERIFIED` (`Mailpit v1.34.1`) | Apenas SMTP local loopback |
| Suporte & Anexos AV (`ClamAV 1.5.5`) | `FULLY_VERIFIED_LOCAL` | `REAL_ENGINE_VERIFIED` (3.64M sigs + EICAR `423`) | `clamd` desligado fora da janela AV p/ RAM -> fail-closed `423` |
| RBAC V2 & Maker-Checker | `FULLY_VERIFIED_LOCAL` | `39` perms / `142` grants, `0` perda V1 | Cobertura verificada por `esbuild` + DB drill |
| Financial Core (PG demonstrativo) | `FULLY_VERIFIED_LOCAL` | Live tests `:18690` + `pg_prove` TAP `6/6` | `REAL_MONEY_ENABLED=false`; 94 msgs Squawk `.up.sql` |
| Game Engine & 15 Demos | `FULLY_VERIFIED_LOCAL` | `15/15` demos `200`, `0` iframes | Créditos sintéticos FCRED |
| CMS, Banners, Capas & Brand | `FULLY_VERIFIED_LOCAL` | Upload `cover` `201` + UI Player/BO | Requer revisão de governança em prod |
| Analytics, 8 Relatórios & Monitoramento | `FULLY_VERIFIED_LOCAL` | Presets + k-anonymity `>=5` + Redis DR | Coletor OTel externo não provisionado |
| Preferências, Notificações, Avatar & Privacidade | `FULLY_VERIFIED_LOCAL` | Vitest + Playwright + GPC/DNT | Sem gateway externo de push/email |
| Criptografia em Repouso SQLite | `PARTIALLY_VERIFIED` | `mfa_secret_enc` AEAD + SQLCipher 4.5.6 | `pam.db`/`analytics.db` seguem em claro em `node:sqlite` |
| Scanners SAST/DAST/SQL | `PARTIALLY_VERIFIED` | `Squawk`, `pg_prove`, `OWASP ZAP`, `Gitleaks` | `CodeQL` `NOT_EXECUTED` |
| Rede Administrativa Privada | `NOT_IMPLEMENTED` | Documentado em `02-missing-functionality.md` | Aguarda VPN / Zero Trust / mTLS externo |
| PGSoft H5 (10 títulos) | `LICENSE_BLOCKED` | `POST /api/pg/launch -> 410` | Removido e em quarentena permanente |
| Arcade Crash & 6 Arcades sem licença | `SECURITY_BLOCKED` | `15/15` checagens de bloqueio, `0` iframes | `7` títulos indisponíveis |
| Pagamentos / Depósitos / Saques reais | `LEGAL_BLOCKED` | `/wallet/deposit` bloqueado | `REAL_MONEY_ENABLED=false` |
