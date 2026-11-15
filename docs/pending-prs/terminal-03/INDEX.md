# Índice de Futuras PRs — Terminal 3 (`CORE_ZERO — MISSIONS 06B / 07A / 08A`)

- **Política:** Trabalho 100% local (`REMOTE_PUSH_COUNT = 0`, `REMOTE_PR_COUNT = 0`, `REMOTE_DEPLOY_COUNT = 0`, histórico linear sem squash/rebase/amend).
- **Branch Baseline:** `feat/t03-00-pam-baseline` (`b8fdb37`) — subdivide arquivos da Missão 03/Auditoria em commits `<= 499` linhas a partir de `main` (`b41235f`).
- **Bundles de recuperação locais:**
  - Missões 06B/07A (preservado intacto): `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup.bundle`
  - Missão 08A (versionado): `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup-08a.bundle`

| Ordem | Identificador | Título | Branch Base (`SHA`) | Branch Implementação (`SHA`) | Status Local |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 0 | `BASELINE` | Baseline PAM + Back-Office granular | `main` (`b41235f`) | `feat/t03-00-pam-baseline` (`b8fdb37`) | Pronto |
| 1 | [PR-T03-001](./PR-T03-001.md) | Política, bind `127.0.0.1:3000` e pesquisa 06B | `feat/t03-00-pam-baseline` (`b8fdb37`) | `feat/t03-01-isolation-runtime` (`c375e34`) | Pronto |
| 2 | [PR-T03-002](./PR-T03-002.md) | Contratos Zod, config anti-SSRF e mock OpenAPI | `feat/t03-01-isolation-runtime` (`c375e34`) | `feat/t03-02-financial-contracts` (`9608eee`) | Pronto |
| 3 | [PR-T03-003](./PR-T03-003.md) | Adaptador HTTP resiliente e testes unitários | `feat/t03-02-financial-contracts` (`9608eee`) | `feat/t03-03-financial-adapter` (`8155688`) | Pronto |
| 4 | [PR-T03-004](./PR-T03-004.md) | Serviço BFF híbrido e 10 rotas integradas | `feat/t03-03-financial-adapter` (`8155688`) | `feat/t03-04-financial-bff-authz` (`2c74518`) | Pronto |
| 5 | [PR-T03-005](./PR-T03-005.md) | Resiliência UI, a11y e Dashboard de saúde local | `feat/t03-04-financial-bff-authz` (`2c74518`) | `feat/t03-05-dashboard-resilience-ui` (`99b0454`) | Pronto |
| 6 | [PR-T03-006](./PR-T03-006.md) | Carteiras, Transações, Reconciliação e Carteira PAM | `feat/t03-05-dashboard-resilience-ui` (`99b0454`) | `feat/t03-06-wallet-history-ui` (`1acbad3`) | Pronto |
| 7 | [PR-T03-007](./PR-T03-007.md) | Testes de integração (9 cenários) e E2E Playwright | `feat/t03-06-wallet-history-ui` (`1acbad3`) | `feat/t03-07-integration-e2e-tests` (`7fa4cd0`) | Pronto |
| 8 | [PR-T03-008](./PR-T03-008.md) | Relatórios 06B, auditoria Semgrep e ledger PRs | `feat/t03-07-integration-e2e-tests` (`7fa4cd0`) | `feat/t03-08-audit-perf-docs` (`534c3ed`) | Pronto |
| 9 | [PR-T03-009](./PR-T03-009.md) | Compatibilidade HS256, remoção `X-Actor-ID` e mock realista | `feat/t03-08-audit-perf-docs` (`534c3ed`) | `feat/t03-09-hs256-auth-compat` (`737d9d6`) | Pronto |
| 10 | [PR-T03-010](./PR-T03-010.md) | Autorização financeira integrada BFF (`404`, spoof, revogação) | `feat/t03-09-hs256-auth-compat` (`737d9d6`) | `feat/t03-10-integrated-financial-authz` (`dfe3524`) | Pronto |
| 11 | [PR-T03-011](./PR-T03-011.md) | Live contract tests contra Financial Core (`127.0.0.1:8080`) | `feat/t03-10-integrated-financial-authz` (`dfe3524`) | `feat/t03-11-live-contract-tests` (`bc9ae2c`) | Pronto |
| 12 | [PR-T03-012](./PR-T03-012.md) | Revisão e eliminação das 15 ocorrências SQL | `feat/t03-11-live-contract-tests` (`bc9ae2c`) | `feat/t03-12-sql-hardening` (`04c1e5d`) | Pronto |
| 13 | [PR-T03-013](./PR-T03-013.md) | MFA admin fail-closed, 6 rotas step-up e higiene de credenciais | `feat/t03-12-sql-hardening` (`04c1e5d`) | `feat/t03-13-mfa-admin-security` (`8befb20`) | Pronto |
| 14 | [PR-T03-014](./PR-T03-014.md) | Dashboard de 4 serviços locais e visão `404` não provisionada | `feat/t03-13-mfa-admin-security` (`8befb20`) | `feat/t03-14-local-services-dashboard` (`feb3357`) | Pronto |
| 15 | [PR-T03-015](./PR-T03-015.md) | Testes E2E Playwright integrados (`:8080` + TOTP MFA real) | `feat/t03-14-local-services-dashboard` (`feb3357`) | `feat/t03-15-integrated-e2e-tests` (`430fe60`) | Pronto |
| 16 | [PR-T03-016](./PR-T03-016.md) | Relatórios 07A, Semgrep `84` regras e ledger final | `feat/t03-15-integrated-e2e-tests` (`430fe60`) | `feat/t03-16-audit-perf-docs-07a` (`6b3bfdb`) | Pronto |
| 17 | [PR-T03-017](./PR-T03-017.md) | Pesquisa 08A e fundação `apps/player/` (`127.0.0.1:3002`) | `feat/t03-16-audit-perf-docs-07a` (`6b3bfdb`) | `feat/t03-17-player-foundation` (`b8dd3a5`) | Pronto |
| 18 | [PR-T03-018](./PR-T03-018.md) | `MARCA.md`/`DESIGN.md`, tokens OKLCH dark-first e UI store | `feat/t03-17-player-foundation` (`b8dd3a5`) | `feat/t03-18-design-tokens` (`f118354`) | Pronto |
| 19 | [PR-T03-019](./PR-T03-019.md) | Biblioteca de componentes acessíveis (`DataTable`, `Modal`, etc.) | `feat/t03-18-design-tokens` (`f118354`) | `feat/t03-19-component-library` (`1a565e3`) | Pronto |
| 20 | [PR-T03-020](./PR-T03-020.md) | `PlayerShell` responsivo, `QueryProvider`, `/`, `/help` | `feat/t03-19-component-library` (`1a565e3`) | `feat/t03-20-responsive-layout` (`2b1be60`) | Pronto |
| 21 | [PR-T03-021](./PR-T03-021.md) | Autenticação integrada via BFF proxy PAM, `/login`, `/register` | `feat/t03-20-responsive-layout` (`2b1be60`) | `feat/t03-21-integrated-auth` (`3df623e`) | Pronto |
| 22 | [PR-T03-022](./PR-T03-022.md) | Catálogo experimental + adaptador Game Engine (`/catalog`) | `feat/t03-21-integrated-auth` (`3df623e`) | `feat/t03-22-experimental-catalog` (`66eeaa8`) | Pronto |
| 23 | [PR-T03-023](./PR-T03-023.md) | Carteira FCRED e histórico paginado (`/wallet`, `/history`) | `feat/t03-22-experimental-catalog` (`66eeaa8`) | `feat/t03-23-wallet-history` (`8890c6d`) | Pronto |
| 24 | [PR-T03-024](./PR-T03-024.md) | Simulation Studio e gráficos SVG IC 95% | `feat/t03-23-wallet-history` (`8890c6d`) | `feat/t03-24-simulation-studio` (`1193981`) | Pronto |
| 25 | [PR-T03-025](./PR-T03-025.md) | Avaliação Phaser/PixiJS e POCs de apresentação lazy | `feat/t03-24-simulation-studio` (`1193981`) | `feat/t03-25-game-rendering-sdk` (`59fe297`) | Pronto |
| 26 | [PR-T03-026](./PR-T03-026.md) | 15 rotas PAM BFF + `/profile`, `/verification`, `/settings`, `/security` | `feat/t03-25-game-rendering-sdk` (`59fe297`) | `feat/t03-26-profile-security` (`dbb8ab5`) | Pronto |
| 27 | [PR-T03-027](./PR-T03-027.md) | Integração 5 portas no Player e painel do Back-Office | `feat/t03-26-profile-security` (`dbb8ab5`) | `feat/t03-27-services-integration` (`3a06218`) | Pronto |
| 28 | [PR-T03-028](./PR-T03-028.md) | Investigação RSS, otimizações Back-Office e benchmarks separados | `feat/t03-27-services-integration` (`3a06218`) | `feat/t03-28-performance-rss` (`7ccd218`) | Pronto |
| 29 | [PR-T03-029](./PR-T03-029.md) | Suíte Playwright E2E, teste de segredos no bundle e screenshots | `feat/t03-28-performance-rss` (`7ccd218`) | `feat/t03-29-tests-e2e` (`4f7f695`) | Pronto |
| 30 | [PR-T03-030](./PR-T03-030.md) | Auditoria 08A, Semgrep, ledger final e novo bundle versionado | `feat/t03-29-tests-e2e` (`4f7f695`) | `feat/t03-30-audit-docs-ledger` (`HEAD`) | Pronto |
