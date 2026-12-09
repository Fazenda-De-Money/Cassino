# 12 — Auditoria de Dependências, Containers e SBOM (`AUDIT-A-HIGH-010`, `MED-004`, `LOW-002`, `NT-*`)

- **SBOM gerado:** `reports/security-remediation/terminal-a-01b/sbom-cyclonedx.json` (Trivy CycloneDX compactado, **304 componentes**, **0 vulnerabilidades**, **0 caminhos de host**, **0 vazamentos no Gitleaks**).

## 1. Ferramentas Executadas vs Ausentes (Escopo e Versões Reais)

| Ferramenta | Versão | Escopo / Alvo | Resultado Observado (HEAD `00865dcc`) |
| --- | --- | --- | --- |
| `trivy fs` | `0.77.0` | `.` (`--skip-dirs node_modules`, `--severity HIGH,CRITICAL`, 6 targets ativos) | **0 vulnerabilidades**, **0 secrets** |
| `trivy config` | `0.77.0` | 6 Dockerfiles ativos (`apps/backoffice`, `apps/player`, `financial-core`, `game-engine`, `sim-report`, `payments`) | **0 misconfigurations** (`HIGH,CRITICAL`) |
| `grype` | `0.122.1` | Workspace atual (sem `pgsoft-h5`) | `No vulnerabilities found` |
| `govulncheck` | `v1.10.0` | `./api/... ./cmd/... ./internal/...` e `services/financial-core/...` | `No vulnerabilities found.` em ambos |
| `gosec` | `dev` | `services/financial-core` (`46` files, `13.259` lines) | **7 issues**: 2 `G101` LOW FP (`rotate.go:15-22`, `scopes.go:29`) + 5 `G204` MEDIUM em `internal/testutil/env.go` |
| `pnpm audit` | `10.34.5` | `apps/backoffice` (`--audit-level=high`) | `No known vulnerabilities found` |
| `npm audit` | Node `24.23.0` | `apps/player` (`--audit-level=high`) | `found 0 vulnerabilities` |
| `semgrep` (offline) | `1.188.0` | `.semgrep/core-zero-rules.yml` + `.semgrep/t02-security-rules.yml` | **9 achados** (`0` `crash-point-leak`; 6 `non-constant-signature-compare`, 1 `stdlib-random` lab, 2 `wildcard-bind` doctor/verify-lab) |
| `osv-scanner`, `zaproxy`, `codeql`, `pg_prove`, `squawk`, `syft` | N/A | Ausentes no host (`which` sem binário) | Mantidos honestamente como **`NOT_TESTED`** (regras remotas `p/owasp-top-ten` também indisponíveis offline) |

> Ferramentas diferentes não são tratadas como equivalentes automáticas: ausência de `codeql`, `zaproxy`, `osv-scanner`, `squawk` e `pg_prove` limita cobertura DAST/linter SQL/análise interprocedural profunda.

## 2. Dockerfiles, Imagens Base e Hermeticidade

- `apps/backoffice/Dockerfile:1,15` e `apps/player/Dockerfile:2,21,32` usam `node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f`, usuário não-root `node` e `HEALTHCHECK`.
- **Pendências abertas (`MED-004`, `HIGH-007`):**
  - `services/financial-core/Dockerfile:1,10`, `deploy/cais/Dockerfile.game-engine:2,12`, `Dockerfile.sim-report:2,12` e `infra/Dockerfile.payments:2` usam tags móveis (`golang:1.26-alpine`, `alpine:3.21`, `node:24-alpine`) sem digest `@sha256`.
  - `deploy/cais/compose.staging.yml:6,43` referencia `postgres:17-alpine` e `redis:7-alpine` sem `@sha256`.
  - `apps/backoffice/Dockerfile:7` roda `npm install` sem lockfile e `apps/player/Dockerfile:18` executa `git fetch` externo em build.
- **Inventário & Licenças:** dependências principais validadas sem `services/pgsoft-h5` (`zod@^4.6.7`, `next@^16.2.9`, `react@19.2.3`, `pixi.js@^8.23.0`, `pgx/v5@v5.13.0`, `go-redis/v9@v9.24.1`, `testcontainers-go@v0.45.0`); `trivy` CycloneDX completo em `sbom-cyclonedx.json`.
