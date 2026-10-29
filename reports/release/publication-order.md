# Plano Documental de Ordem Futura de Publicação (`LOCAL_ONLY = TRUE`)

> **Documento exclusivamente informativo.** `REMOTE_PUBLICATION_ALLOWED = FALSE`. Nenhuma publicação automática existe.

## Fase 1 — Repositório `core-zero-financial-core` (`Terminal 1`)
1. `PR-T01-001` (`feat/t01-pr-001-policy-and-profiling`) — status histórico: `BLOCKED_HISTORICAL_SECRET`
2. `PR-T01-002` (`feat/t01-pr-002-hot-wallet-concurrency`) — status histórico: `BLOCKED_HISTORICAL_SECRET`
3. `PR-T01-003` (`feat/t01-pr-003-postgres-optimization`) — status histórico: `BLOCKED_HISTORICAL_SECRET`
4. `PR-T01-004` (`feat/t01-pr-004-financial-authorization`) — status histórico: `BLOCKED_HISTORICAL_SECRET`
5. `PR-T01-005` (`feat/t01-pr-005-local-runtime-scripts`) — status histórico: `BLOCKED_HISTORICAL_SECRET`
6. `PR-T01-006` (`feat/t01-pr-006-integration-contracts`) — status histórico: `BLOCKED_HISTORICAL_SECRET`
7. `PR-T01-007` (`feat/t01-pr-007-tests-benchmarks-audit`) — status histórico: `BLOCKED_HISTORICAL_SECRET`

## Fase 2 — Monorepo `core-zero` (`Terminal 2 -> Terminal 3 -> Terminal 4`)
- **Regra de merge:** resolver aditivamente `AGENTS.md` e `.gitignore` onde houver interseção `T2 ∩ T4`, após saneamento/rotação de credenciais históricas.
- **T2:** 21 PRs catalogadas | histórico de segredos: `BLOCKED_HISTORICAL_SECRET`
- **T3:** 16 PRs catalogadas | histórico de segredos: `BLOCKED_HISTORICAL_SECRET`
- **T4:** 17 PRs catalogadas | histórico de segredos: `BLOCKED_HISTORICAL_SECRET`
