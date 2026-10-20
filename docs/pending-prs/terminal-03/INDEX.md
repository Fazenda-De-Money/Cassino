# Índice de Futuras PRs — Terminal 3 (`CORE_ZERO — MISSION 06B`)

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
| 8 | [PR-T03-008](./PR-T03-008.md) | Relatórios 06B, auditoria Semgrep e ledger PRs | `feat/t03-07-integration-e2e-tests` (`7fa4cd0`) | `feat/t03-08-audit-perf-docs` (`HEAD`) | Pronto |
