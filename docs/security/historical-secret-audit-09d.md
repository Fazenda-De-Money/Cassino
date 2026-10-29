# Auditoria Histórica de Segredos, Artefatos & Gate de 5 Estados — `CORE_ZERO` (Missão 09D)

> **Regra de Redação:** Nenhum valor literal de segredo, token, senha ou credencial é impresso neste documento. Todos os achados são referenciados exclusivamente por `repositório`, `arquivo`, `linha`, `commit abreviado` e classificação sanitizada.

## 1. Matriz das 6 Worktrees Descobertas & Gates por Terminal

| Terminal | Repositório / Worktrees | Range Auditado | Working Tree | Histórico Completo | Tags / Binários | Gate de Publicação |
| --- | --- | --- | --- | --- | --- | --- |
| **T1** | `core-zero-financial-core`, `core-zero-financial-core-wt-07c`, `core-zero-t01-nextgen` | `main..HEAD` | Limpa (`true`) | Histórico sensível (`false`) | `0` tags / `0` binários | `BLOCKED_HISTORICAL_SECRET` |
| **T2** | `core-zero-t02-game-engine` | `main..HEAD` | Limpa (`true`) | Histórico sensível (`false`) | `0` tags / `0` binários | `BLOCKED_HISTORICAL_SECRET` |
| **T3** | `core-zero-t03-backoffice` | `main..HEAD` | Limpa (`true`) | Histórico sensível (`false`) | `0` tags / `6` binários | `BLOCKED_HISTORICAL_SECRET` |
| **T4** | `core-zero-t04-payments` | `main..HEAD` | Limpa (`true`) | Falso positivo pré-HEAD (`false`) | `0` tags / `0` binários | `REVIEW_REQUIRED` |

## 2. Varreduras Executadas no Working Tree & Código T4 (Missão 09D)

| Ferramenta | Escopo / Comando | Resultado Observado |
| --- | --- | --- |
| **`security:guard` (T4)** | `scripts/secret-guard-local.ts` + `.pre-commit-config.yaml` (`208` arquivos rastreados) | **`0` violações** |
| **`Gitleaks --no-git`** | `mise x gitleaks@8.30.1 -- gitleaks detect --no-git --source . --redact` (`2.26 MB`) | **`0` leaks (`RC=0`)** |
| **`Semgrep SAST`** | `uvx semgrep scan --config .semgrep/core-zero-rules.yml --config p/typescript --config p/security-audit` | **`0` achados / `0` erros** |
| **`Trivy fs`** | `mise x trivy -- trivy fs --scanners vuln,secret,misconfig` | **`0` vulns / `0` secrets / `0` misconfigs** |
| **`pnpm audit`** | `pnpm audit --json` | **`0` vulnerabilidades** (`info..critical = 0`) |

## 3. Classificação Detalhada dos Achados Históricos & Artefatos Locais (Redigida)

| Terminal | Regra / Origem | Classificação | Bloqueante? | Arquivo / Linha / Commit | Estado no HEAD & Ação |
| --- | --- | --- | --- | --- | --- |
| **T1** | `generic-api-key` (`gitleaks_git`) | `FIXTURE` | Não (`false`) | `fixtures/integration/game-engine-two-phase.json` (`9c996aa4`) | Fixture determinística em HEAD; manter escopo local-only |
| **T1** | `generic-api-key` (`gitleaks_git`, 2×) | `SYNTHETIC` | Sim (`true`) | `internal/auth/token_test.go` (`5158b944`) | Substituir literal em teste T1 e higienizar antes de publicação remota |
| **T2** | `generic-api-key` (`gitleaks_git`) | `SYNTHETIC` | Sim (`true`) | `internal/integration/harness_test.go` (`8dde70e9`) | Substituir literal em harness T2 e higienizar antes de publicação remota |
| **T3** | `historical-removed-literal-credential` | `SYNTHETIC` | Sim (`true`) | `apps/backoffice/README.md` (`pre-dbd3e0d`, `stillInHead=false`) | Já removido em HEAD; limpar histórico pré-`dbd3e0d` se autorizado |
| **T3** | `historical-removed-literal-credential` | `SYNTHETIC` | Sim (`true`) | `apps/backoffice/src/app/login/page.tsx` (`pre-dbd3e0d`, `stillInHead=false`) | Já removido em HEAD; limpar histórico pré-`dbd3e0d` se autorizado |
| **T4** | `generic-api-key` (`gitleaks_git`) | `FALSE_POSITIVE` | Não (`false`) | `tests/integration/webhook-idempotency.test.ts:161` (`91fed1a2`) | Substituído antes do HEAD (`stillInHead=false`) |
| **T4** | `generic-api-key` (`gitleaks_git`) | `FALSE_POSITIVE` | Não (`false`) | `tests/integration/webhook-worker-recovery.test.ts:73` (`6eb7cddd`) | Substituído antes do HEAD (`stillInHead=false`) |
| **T4** | `generic-api-key` (`gitleaks_git`) | `FALSE_POSITIVE` | Não (`false`) | `tests/integration/payment-financial-core.test.ts:109` (`960ecb84`) | Substituído antes do HEAD (`stillInHead=false`) |

## 4. Auditoria de Artefatos Não Versionados, WALs, Logs e Bundles

- **Logs e SQLite WAL escaneados:** `.runtime/logs/core-zero.log` (T1: `0` achados), `apps/backoffice/data/igaming-core-pam.db-wal` (`1,680,992 B`, T3: `0` achados), `data/payments-runtime.sqlite-wal` (`782,832 B`, T4: `0` achados), `data/payments-runtime.log` (`49,779 B`, T4: `0` achados).
- **Bundles & Regras de Remediação:** Bundles mantidos com permissão restrita `0600`, marcados explicitamente na matriz de recuperação quando o range inclui histórico pré-remediação. Procedimento completo de limpeza segura via `git-filter-repo` em ramo descartável `/tmp` documentado e testado em [`secret-remediation-plan-09d.md`](./secret-remediation-plan-09d.md) (`HISTORY_REWRITES = 0` preservado no workspace real).
- **Definição dos 5 estados do Gate (`secret-classifier.ts`):** `CLEAN` | `REVIEW_REQUIRED` | `ROTATION_REQUIRED` | `BLOCKED_HISTORICAL_SECRET` | `BLOCKED_UNVERIFIED_HISTORY`.
