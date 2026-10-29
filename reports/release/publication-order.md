# Plano Documental de Ordem Futura de Publicação (`LOCAL_ONLY = TRUE`)

> **Documento exclusivamente informativo.** `REMOTE_PUBLICATION_ALLOWED = FALSE`.

## Fase 1 — Repositório `core-zero-financial-core` (`Terminal 1`)
1. `PR-T01-001` (`feat/t01-pr-001-policy-and-profiling`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`
2. `PR-T01-002` (`feat/t01-pr-002-hot-wallet-concurrency`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`
3. `PR-T01-003` (`feat/t01-pr-003-postgres-optimization`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`
4. `PR-T01-004` (`feat/t01-pr-004-financial-authorization`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`
5. `PR-T01-005` (`feat/t01-pr-005-local-runtime-scripts`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`
6. `PR-T01-006` (`feat/t01-pr-006-integration-contracts`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`
7. `PR-T01-007` (`feat/t01-pr-007-tests-benchmarks-audit`) — gate histórico: `BLOCKED_HISTORICAL_SECRET`

## Fase 2 — Monorepo `core-zero` (`Terminal 2 -> Terminal 3 -> Terminal 4`)
- **T2:** 33 PRs | gate histórico: `BLOCKED_HISTORICAL_SECRET`
- **T3:** 30 PRs | gate histórico: `BLOCKED_HISTORICAL_SECRET`
- **T4:** 31 PRs | gate histórico: `REVIEW_REQUIRED`
