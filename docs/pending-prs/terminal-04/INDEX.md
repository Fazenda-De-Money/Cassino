# Índice de Futuras PRs — Terminal 4 (`CORE_ZERO` — Missões 04 & 06D)

- **Política Permanente:** `LOCAL_ONLY = TRUE` | `REMOTE_PUBLICATION_ALLOWED = FALSE` | `REMOTE_DEPLOYMENT_ALLOWED = FALSE` | `REAL_MONEY_ENABLED = FALSE`
- **Branch base original no monorepo:** `main` (`b41235f`)
- **Worktree exclusivo:** `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments`
- **Bundle de recuperação local:** `.local-recovery/terminal-04/core-zero-t04-mission06d.bundle`

## Ordem Futura de Publicação (`PR-T04-001` a `PR-T04-017`)

| Ordem | Identificador | Branch da Implementação | Branch Base (SHA) | SHA Final | Commits | Status Local |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [`PR-T04-001`](./PR-T04-001.md) | `feat/t04-01-mission04-foundation` | `main` (`b41235f`) | `1cd0925` | 10 | `pronta_para_publicacao_futura_local_only` |
| 2 | [`PR-T04-002`](./PR-T04-002.md) | `feat/t04-02-mission04-payments-webhooks-risk` | `feat/t04-01-mission04-foundation` (`1cd0925`) | `2108488` | 14 | `pronta_para_publicacao_futura_local_only` |
| 3 | [`PR-T04-003`](./PR-T04-003.md) | `feat/t04-03-mission04-audit-hardening` | `feat/t04-02-mission04-payments-webhooks-risk` (`2108488`) | `3d1f86c` | 12 | `pronta_para_publicacao_futura_local_only` |
| 4 | [`PR-T04-004`](./PR-T04-004.md) | `feat/t04-04-financial-contracts` | `feat/t04-03-mission04-audit-hardening` (`3d1f86c`) | `39b0d84` | 5 | `pronta_para_publicacao_futura_local_only` |
| 5 | [`PR-T04-005`](./PR-T04-005.md) | `feat/t04-05-financial-core-adapter` | `feat/t04-04-financial-contracts` (`39b0d84`) | `2093c8c` | 3 | `pronta_para_publicacao_futura_local_only` |
| 6 | [`PR-T04-006`](./PR-T04-006.md) | `feat/t04-06-credit-units-standardization` | `feat/t04-05-financial-core-adapter` (`2093c8c`) | `26eeb17` | 2 | `pronta_para_publicacao_futura_local_only` |
| 7 | [`PR-T04-007`](./PR-T04-007.md) | `feat/t04-07-payment-state-machine-ssot` | `feat/t04-06-credit-units-standardization` (`26eeb17`) | `960ecb8` | 5 | `pronta_para_publicacao_futura_local_only` |
| 8 | [`PR-T04-008`](./PR-T04-008.md) | `feat/t04-08-webhook-worker-recovery` | `feat/t04-07-payment-state-machine-ssot` (`960ecb8`) | `6eb7cdd` | 4 | `pronta_para_publicacao_futura_local_only` |
| 9 | [`PR-T04-009`](./PR-T04-009.md) | `feat/t04-09-webhook-idempotency-guarantees` | `feat/t04-08-webhook-worker-recovery` (`6eb7cdd`) | `91fed1a` | 2 | `pronta_para_publicacao_futura_local_only` |
| 10 | [`PR-T04-010`](./PR-T04-010.md) | `feat/t04-10-cross-service-reconciliation` | `feat/t04-09-webhook-idempotency-guarantees` (`91fed1a`) | `2406ee3` | 5 | `pronta_para_publicacao_futura_local_only` |
| 11 | [`PR-T04-011`](./PR-T04-011.md) | `feat/t04-11-security-hardening` | `feat/t04-10-cross-service-reconciliation` (`2406ee3`) | `b711b7e` | 4 | `pronta_para_publicacao_futura_local_only` |
| 12 | [`PR-T04-012`](./PR-T04-012.md) | `feat/t04-12-backup-recovery-hardening` | `feat/t04-11-security-hardening` (`b711b7e`) | `e9a5231` | 2 | `pronta_para_publicacao_futura_local_only` |
| 13 | [`PR-T04-013`](./PR-T04-013.md) | `feat/t04-13-local-runtime-8082` | `feat/t04-12-backup-recovery-hardening` (`e9a5231`) | `537d944` | 2 | `pronta_para_publicacao_futura_local_only` |
| 14 | [`PR-T04-014`](./PR-T04-014.md) | `feat/t04-14-observability-readiness` | `feat/t04-13-local-runtime-8082` (`537d944`) | `b4606a2` | 3 | `pronta_para_publicacao_futura_local_only` |
| 15 | [`PR-T04-015`](./PR-T04-015.md) | `feat/t04-15-performance-k6` | `feat/t04-14-observability-readiness` (`b4606a2`) | `bf0df43` | 3 | `pronta_para_publicacao_futura_local_only` |
| 16 | [`PR-T04-016`](./PR-T04-016.md) | `feat/t04-16-integrated-verification` | `feat/t04-15-performance-k6` (`bf0df43`) | `1afd6ca` | 3 | `pronta_para_publicacao_futura_local_only` |
| 17 | [`PR-T04-017`](./PR-T04-017.md) | `feat/t04-17-audit-docs-pending-prs` | `feat/t04-16-integrated-verification` (`1afd6ca`) | `HEAD (fechamento)` | 6 | `pronta_para_publicacao_futura_local_only` |
