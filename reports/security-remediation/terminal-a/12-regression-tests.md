# 12 — Registro Completo de Testes de Regressão e Scanners

Todos os testes abaixo foram executados **após o último commit de código (`7541814b`)** exclusivamente na worktree `/home/curto-circuito/Documentos/DEV/Cassino-security-01`.

## 1. Matriz de Execução Verificada

| Suíte / Scanner | Comando / Versão | Escopo & Duração | Resultado Real Observado |
|---|---|---|---|
| **Game Engine Go** | `go version go1.26.11` · `go vet` / `go test -race -count=1 ./api/... ./cmd/... ./internal/...` | `16` pacotes c/ testes (`audit`, `auth`, `engine`, `httpapi`, `integration` c/ PG17 live, `ledger`, `mathsdk`, `model`, `observability`, `projector`, `rng`, `simservice`, `verifier`, `view`, `wallet`, `game-engine-server`) | **PASS (16/16 ok)** — incluído PG17 live |
| **Game Engine Análise/OSV** | `gosec` `dev` & `govulncheck` `v1.10.0` | `50` arqs / `14.224` linhas Go | **PASS** (`0` gosec issues, `0` vulns) |
| **Financial Core Go** | `go test -race -count=1 ./...` | `8` pacotes (`api` `14.2s`, `auth` `1.0s`, `db` `1.0s`, `domain` `1.0s`, `ledger` `41.3s`, `telemetry` `1.0s`, `migrations` `3.6s` c/ `pg_dump`+`pg_restore`, `security-lab/tests` `3.0s`) | **PASS (8/8 ok)** |
| **Financial Core Análise/OSV** | `gosec` `dev` & `govulncheck` `v1.10.0` | `45` arqs / `13.110` linhas Go (`66` módulos) | **`0` govulncheck vulns** (`GO-2026-5932` eliminado); `6` gosec (`G204` somente em helpers de teste `testutil/env.go` / `backup_rls_test.go`; `0` `G115`) |
| **Backoffice Next.js** | `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test`, `pnpm audit` | `74/74` páginas Next `16.5.0`; `13` arquivos Vitest `4.1.12` | `typecheck` PASS; `lint` `0` erros (`8` warnings); `build` PASS; `test` **58 passed / 3 live FC skipped** (sem servidor FC na porta); `audit` **`0` vulns** |
| **Player Next.js** | `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test`, `npm audit` | `50` arquivos Vitest `4.1.12` (`179` testes); varredura `.next` | `typecheck` PASS; `lint` `0` erros (`44` warnings); `build` PASS; `test` **179/179 passed** (incl. `bundle-secrets` & `06d`); `audit` **`0` vulns**; `0` refs `/admin` em `.next` |
| **Trivy `0.77.0`** | `trivy config --skip-dirs services/pgsoft-h5 .` & `trivy fs --skip-dirs node_modules,services/pgsoft-h5 .` | `6` Dockerfiles + `go.mod`, `pnpm-lock.yaml`, `package-lock.json` | `config`: **0 misconfigs**; `fs`: **0 vulns / 0 secrets** |
| **Gitleaks `8.30.1`** | 4 escopos separados (`--redact`) | `backoffice/.next/static`, `player/.next/static`, FS `--no-git`, Git history `2309` commits | `BO .next`: **`0`**; `Player .next`: `3` (FP); FS: `76` (`0` `server.key`/`DEV_INTERNAL_BFF_SECRET`); Git: `125` (incl. `server.key` históricos `2aeca27f32`, `48ba2a7630`) |
| **Semgrep `1.188.0`** | `uvx --offline semgrep` (4 configs projeto) | Excl. `node_modules`, `.next`, `services/pgsoft-h5` | **`0` achados nas novas regras de regressão** |
| **HTTP Loopback ao Vivo** | Next prod build `127.0.0.1:13102` (fechado pós-teste) | Endpoints Player críticos | `/api/health`=`200` (HSTS + CSP sem `http://localhost`), `/admin`=`404`, `/api/admin/risk`=`404`, `/api/pg/launch`=`410`, `/api/play/arcade` sem origin=`403`, sem sessão=`503 PAM_UNAVAILABLE` |

## 2. Disposição dos 8 Itens `NOT_TESTED` Originais

- **Desbloqueados parcialmente (`PARTIALLY_FIXED`):** `AUDIT-A-NT-004` (`migrations/` e `security-lab/tests` validam equivalência PostgreSQL RLS sem `pg_prove`), `AUDIT-A-NT-006` (Semgrep offline rodado com 3 novas regras; regras remotas OWASP seguem pendentes em CI), `AUDIT-A-NT-007` (suítes Vitest/Go de ambos os apps + loopback HTTP executados; Playwright E2E full-stack pendente de pipeline dedicado).
- **Contido por segurança (`CONTAINED`):** `AUDIT-A-NT-008` (`services/pgsoft-h5` excluído permanentemente de execução por decisão de contenção).
- **Bloqueados por ausência de ferramenta (`BLOCKED`):** `AUDIT-A-NT-001` (`osv-scanner`), `AUDIT-A-NT-002` (`zaproxy`), `AUDIT-A-NT-003` (`codeql`), `AUDIT-A-NT-005` (`squawk`).
