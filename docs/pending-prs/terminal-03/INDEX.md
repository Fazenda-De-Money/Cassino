# Índice de Futuras PRs — Terminal 3 (`CORE_ZERO — MISSIONS 06B / 07A`)

- **Política:** Trabalho 100% local (`REMOTE_PUSH_COUNT = 0`, `REMOTE_PR_COUNT = 0`, `REMOTE_DEPLOY_COUNT = 0`, histórico linear sem squash/rebase/amend).
- **Branch Baseline:** `feat/t03-00-pam-baseline` (`b8fdb37`) — subdivide arquivos da Missão 03/Auditoria em commits `<= 499` linhas a partir de `main` (`b41235f`).
- **Bundle de recuperação local:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup.bundle`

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
| 16 | [PR-T03-016](./PR-T03-016.md) | Relatórios 07A, Semgrep `84` regras e ledger final | `feat/t03-15-integrated-e2e-tests` (`430fe60`) | `feat/t03-16-audit-perf-docs-07a` (`HEAD`) | Pronto |
