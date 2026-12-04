# 06B — Relatório de Aceite da Missão (`TERMINAL 2`)

- **Missão:** `CORE_ZERO — MISSION 06B` (Service Auth & Consumer SDK Release)
- **Base preservada:** `59da9e3` (`03B.2`), `e18dc3a` (`05A`), `9e17b14` (`05A.1`)
- **Restrições permanentes:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE` · `CATALOG_V1 = FROZEN` · `PRESENTATION_V1 = FROZEN`

## 1. Resumo das Entregas (`PR-T02-058` .. `PR-T02-063`)

| PR | Escopo | Entregas principais |
| --- | --- | --- |
| `PR-T02-058` | JWT Audience & Scopes | `DefaultAudience = "core-zero-game-engine"`, rejeição de audiences de outros serviços, scopes estritos |
| `PR-T02-059` | Hardening HTTP `:8081` | Remoção do repasse de JWT para `:8080`, `RequirePlayerJWT: true` obrigatório, isolamento `role=service`, teste live PG17/FC |
| `PR-T02-060` | Ponte Unificada T4 | `PresentationConsumer.skip()` e `StagePresentationSession` browser-safe em `consumer-lab/src/stage-bridge.ts` |
| `PR-T02-061` | Pacote Local SDK `v0.2.0` | Exports browser/node, `build-consumer-sdk-release.sh`, `test-consumer-sdk-install.sh`, tarball `.tgz` + manifest |
| `PR-T02-062` | Handoffs & Aceite | Documentação `06b-service-auth-handoff`, `06b-consumer-sdk-package`, `06b-browser-compatibility`, `06b-acceptance-report` |
| `PR-T02-063` | Segurança, Manifestos & Bundle | Regras Semgrep 06B, integração do SDK em `validate-consumer-lab.sh`, manifestos `58..63`, `MANIFEST.md` e bundle |

## 2. Preservação de Contratos e Escopo

- Nenhum arquivo congelado em `contracts/` ou pacotes do motor (`internal/rng/`, `internal/ledger/`, `internal/mathsdk/`, `internal/model/`, `internal/projector/`) foi modificado (`FROZEN_CONTRACTS_SHA256_OK: 10/10`).
- Nenhuma publicação remota (`git push`, `npm publish`) executada (`REMOTE_PUSH_COUNT = 0`, `REMOTE_PR_COUNT = 0`, `REMOTE_DEPLOY_COUNT = 0`).
- Nenhuma alteração em `apps/player` ou worktrees dos Terminais 1, 3 e 4.

## 3. Verificações Executadas

- `mise exec -- go test -race -count=1 ./...` → PASS em todos os 14 pacotes testados (inclui `internal/auth/...` e `internal/integration/auth_isolation_live_test.go`).
- `./scripts/t02/build-consumer-sdk-release.sh` → PASS (`FROZEN_CONTRACTS_SHA256_OK: 10/10`), gerou `reports/releases/core-zero-consumer-lab-0.2.0.tgz` (`sha256: 4a07e6805a6907efdf68e646d4a4686e87590dea88ff271e4b6398561b13ccac`) e `core-zero-consumer-lab-0.2.0.manifest.json` (`sha256: 6905fa38c97f3a9be3872524ae435336fb82fb3789032a228c836972628ee974`).
- `./scripts/t02/test-consumer-sdk-install.sh` → PASS (`TARBALL_AUDIT_OK`, `CONSUMER_TMP_BROWSER_OK`, `CONSUMER_TMP_NODE_OK: 19/19 fixtures`, `CONSUMER_TMP_BROWSER_TYPES_OK`, `CONSUMER_TMP_TYPES_OK`).
- `node --test consumer-lab/tests/*.test.ts` → PASS (`24/24` testes em 7 suites).
- Scanner `CodeQL`: `UNAVAILABLE` localmente (CLI ausente no ambiente; substituído por Semgrep local + `gosec` + `govulncheck` + `Bandit`).
