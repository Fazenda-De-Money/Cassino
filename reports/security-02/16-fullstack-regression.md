# 16 — Relatório de Validação e Regressão Full-Stack (`CODE_HEAD = 0faae93a`)

Todos os testes abaixo foram executados **diretamente na branch `security/mission-02-integrated-hardening`** sobre código real (`0faae93a0067561f81c681709b4a1f285236269b`, ou `6f174a20` para pacotes Go que não sofreram alteração em `0faae93a`), em ambiente loopback descartável (`:19*`) com `REAL_MONEY_ENABLED=FALSE`.

## 1. Matriz de Execução Verificada

| Suíte / Gate | Ferramenta / Versão | HEAD Executado | Escopo e Duração | Resultado Real |
| --- | --- | --- | --- | --- |
| Backoffice Typecheck & Lint | `tsc --noEmit`, `eslint` | `0faae93a` | Todo o app Backoffice | **PASS** (0 erros; 11 warnings `<img>` pré-existentes) |
| Backoffice Build (`next build`) | `Next.js 16.5.0` (Turbopack) | `0faae93a` | Build de produção completo | **PASS** (`75/75` rotas geradas) |
| Backoffice Testes (Unit + Integr.) | `Vitest 4.1.12` | `0faae93a` | `15` arquivos (`4.10s`) | **65 PASS / 3 skipped** *(os 3 skipped pertencem ao `financial-core-live.test.ts`, executados à parte abaixo)* |
| Backoffice Live Financial Core | `Vitest 4.1.12` vs `:19080` | `0faae93a` | `financial-core-live.test.ts` (`266ms`) | **3/3 PASS** (BOLA, JWT exp/tampered, RBAC admin vs support vs player) |
| Player Typecheck & Lint | `tsc --noEmit`, `eslint` | `0faae93a` | Todo o app Player | **PASS** (0 erros; 51 warnings pré-existentes) |
| Player Build (`next build`) | `Next.js 16.5.1` (Turbopack) | `0faae93a` | Build de produção completo | **PASS** (`apps/player/next-env.d.ts` preservado limpo) |
| Player Testes (Unit) | `Vitest` | `0faae93a` | `58` arquivos | **58/58 arquivos (`214/214` testes PASS)** |
| Financial Core Go (`-race`, `vet`) | `Go toolchain` (`-race -count=1`) | `6f174a20` *(idêntico a `0faae93a` em `.go`)* | Todos os pacotes + `./migrations` + `./security-lab/tests` | **PASS** (0 data races, 0 vet warnings) |
| Root Go (Game Engine / SimReport) | `Go toolchain` (`-race -count=1`) | `6f174a20` *(idêntico a `0faae93a` em `.go`)* | `./api/...`, `./cmd/...`, `./internal/...` | **PASS** (0 data races, 0 vet warnings) |
| PostgreSQL 17.12 RLS & Backup/Restore | `PG 17.12` (`:19438`), `pg_dump`, `pg_restore` | `6f174a20` *(idêntico em `migrations/`)* | 13 tabelas, 12 `FORCE RLS`, 67 policies, 8 roles, 7 rotações, SHA-256 restore | **PASS** (`BACKUP_RESTORE_EXACT_MATCH=true`) |
| HTTP Security Smoke (`:19300`, `:19302`) | Node fetch + Playwright JAR | `0faae93a` | `70` verificações defensivas (auth, BOLA, CSRF/Origin, `/admin` 404, previews 404, Crash/PG 410, 7 PII endpoints Backoffice, anti-replay TOTP, `no-store`) | **70/70 PASS** |
| Playwright E2E + Chrome Headless CSP | `Playwright` + `/usr/bin/google-chrome` | `0faae93a` | `12` fluxos de segurança/isolamento/CSP (`PL_HOME`, `PL_LOGIN`, `PL_CATALOG`, `BO_LOGIN`, `/jogos/pg`, `/admin`, `/design-lab`, Login B -> `/wallet` -> Logout -> Alpha, BO TOTP -> `/backoffice/users` mascarado) | **12/12 PASS (`0` violações CSP)** |
| Teardown Isolado (`:19*`) | `kill` + `pg_ctl` + `ss -tlnp` | pós `0faae93a` | Portas `:19080..19439` | **`ZERO_19XXX_PORTS_OPEN`** (`12` listeners pré-existentes intactos) |

## 2. Limitações Declaradas
- Os **28 fluxos visuais/catálogo/a11y** completos (e a matriz `60/60` viewports axe) pertencem à entrega `INTEGRATION-RC-01` do Terminal C / Terminal B (`Cassino-integration-01 @ ca5ecf7c`); nesta missão `SECURITY-02` reexecutamos integralmente os **12 fluxos E2E de segurança, isolamento de identidades, bloqueio de previews/PG/admin, mascaramento no Backoffice e CSP Headless** diretamente sobre `0faae93a` sem modificar componentes visuais do Terminal B.
- **OWASP ZAP (`zaproxy`), `CodeQL`, `pg_prove` e `squawk`** não estão instalados no ambiente e não foram executados.
