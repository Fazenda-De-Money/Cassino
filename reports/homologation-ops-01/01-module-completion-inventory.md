# 01 — Inventário Reconciliado e Estado Pós-Missão (`HOMOLOGATION-OPS-01`)

Base: `INTEGRATION-RC-03` (`45dca8e6`, `CODE_HEAD = 4769dafa`) -> Atualizado em `CODE_HEAD = 6db564fa`.

## 1. Reconciliação RBAC: 111 Grants V1 vs 39 Permissões / 142 Grants V2

Verificado em `apps/backoffice/src/lib/security/rbac.ts` e `apps/backoffice/src/db/bootstrap.ts`:
- **Baseline V1 (`INTEGRATION-RC-02`):** `27` permissões distintas distribuídas em `7` papéis totalizando **`111` grants** `(role, permission)` (`PLAYER: 2`, `SUPPORT: 11`, `FINANCIAL_ANALYST: 9`, `SECURITY_ANALYST: 13`, `COMPLIANCE: 23`, `ADMIN: 26`, `SUPER_ADMIN: 27`). A menção anterior a "111 permissões" referia-se à soma de grants por papel.
- **Upgrade V2 (`SECURITY-03`):** `+12` permissões distintas (`= 39` permissões) e `+31` grants incrementais = **`142` grants** (`PLAYER: 4`, `SUPPORT: 13`, `FINANCIAL_ANALYST: 10`, `SECURITY_ANALYST: 15`, `COMPLIANCE: 28`, `ADMIN: 35`, `SUPER_ADMIN: 37`).
- **Preservação:** `100%` dos `111` grants V1 preservados após `bootstrapSecurityBaseline()`.

## 2. Reconciliação do Catálogo: Títulos vs Verificações

- **15 demonstrações autorizadas (`AVAILABLE_DEMO`):** 1 integrada (`/jogos/aviador-esmeralda`), 8 demos (`/demos/*`), 6 simulações (`/simulation/*`) — `15/15` validadas em `:4222`.
- **7 títulos individuais bloqueados:** 6 arcades sem licença (`plinko`, `lines`, `ways`, `cluster`, `scatter`, `parol-nights`) + 1 `crash` (`SECURITY_BLOCKED`).
- **10 PGSoft H5 em quarentena:** sob `/jogos/pg` e `POST /api/pg/launch` (`410`). Total de títulos distintos não autorizados = **`17`**.
- **15 verificações de bloqueio:** suíte de `15` checagens automatizadas (8 UI, 3 estáticas `404`, 3 APIs `410/403`, 1 SSR `/catalog`) — `15/15` aprovadas em `:4222`.

## 3. Classificação Final dos Módulos

- **`MODULES_FULLY_FUNCTIONAL`:** `PAM & Auth V2`, `RBAC & Maker-Checker`, `Financial Core (demonstrativo)`, `Game Engine & 15 Demos`, `Recuperação de Senha SMTP (loopback local)`, `Suporte & Anexos ClamAV INSTREAM (daemon local)`, `Preferências & Notificações & Avatar`, `CMS Completo (banner/notice/ajuda/footer/category/cover/brand)`, `Analytics & 8 Relatórios & Observabilidade Prometheus`, `WebAuthn Backoffice (operacional local)`, `Privacidade LGPD`, `CSP Nonce`, `Backup & DR Coordenado`.
- **`MODULES_PARTIAL`:** `Criptografia em Repouso SQLite` (envelope AEAD validado em `/tmp`, porém `pam.db`/`analytics.db` ativos seguem em `node:sqlite` sem SQLCipher), `Segurança de Rede Admin` (VPN/Zero Trust/mTLS apenas documentados sem infraestrutura), `Scanners DAST/SQL` (`OWASP ZAP`, `CodeQL`, `pg_prove`, `Squawk` não instalados).
- **`MODULES_BLOCKED`:** `PGSoft H5 (10 títulos)`, `Arcade Crash`, `6 Arcades sem licença`, `Operações monetárias reais (REAL_MONEY_ENABLED=false)`.
