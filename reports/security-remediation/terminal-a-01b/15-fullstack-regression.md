# 15 — Suíte de Regressão e Testes Full-Stack

Todos os resultados abaixo foram executados após a última edição de código em **`HEAD 00865dcc`** (exceto o stack HTTP completo `:13100/:13102/:18080/:18081/:15439/:16379` + Chrome Headless, executado integralmente após o commit `24133605` com encerramento limpo das portas efêmeras em seguida).

## 1. Testes Automatizados Pós-Último Commit (`00865dcc`)

| Suíte | Comando / Versão | Escopo | Resultado / Duração | Limitações |
| --- | --- | --- | --- | --- |
| Financial Core (Go) | `go 1.26.11` · `TMPDIR=/tmp go test -race -count=1 ./...` | Todos os pacotes (`cmd/migrate`, `internal/api`, `auth`, `db`, `domain`, `ledger`, `telemetry`, `migrations`, `security-lab/tests`) | **PASS** (100%, zero races; `ledger` 42.10s, `api` 16.53s, `migrations` 5.84s, `security-lab` 4.12s) | Sem conexão com `:5438` ativo (usa PG 17 descartável) |
| Game Engine / Core-Zero (Go) | `go 1.26.11` · `TMPDIR=/tmp go test -race -count=1 ./api/... ./cmd/... ./internal/...` | Todos os 15 pacotes com testes (`integration`, `projector`, `engine`, `httpapi`, `rng`, `verifier`, `wallet`, etc.) | **PASS** (100%, `integration` 5.93s) | Nenhuma |
| `go vet` | `go vet ./...` (ambos os módulos) | Análise estática Go | **PASS** (exit 0) | Nenhuma |
| Backoffice (`@core-zero/backoffice`) | `pnpm 10.34.5` · `typecheck`, `lint`, `build`, `vitest run` | 14 arquivos, 74 páginas Next.js `16.5.0` | `typecheck` PASS · `lint` 0 errors (8 img warnings) · `build` PASS (`386ms`) · `vitest` **14/14 files: 60 passed \| 3 skipped (63)** | Os 3 skipped pertencem a `financial-core-live.test.ts` (requer FC vivo externo) |
| Player (`@core-zero/player`) | `pnpm 10.34.5` · `typecheck`, `lint`, `build`, `vitest run` | 52 arquivos, Next.js `16.5.0` | `typecheck` PASS · `lint` 0 errors (44 img warnings) · `build` PASS (`646ms`) · `vitest` **52/52 files: 185 passed (185)** | Sem E2E Playwright contra stack externa neste passo pós-commit |

## 2. Smoke Full-Stack em Loopback Descartável (`24133605`)

Executado em portas isoladas (`PG17 :15439`, `Redis :16379`, `FC :18080`, `GE :18081`, `BO :13100`, `PL :13102`) e encerrado ao final:
- **Cadastro NIST passphrase (`/api/auth/register`):** `201` (cookie host-only `cz_player_*`).
- **Catálogo & Saúde:** `GET /api/catalog/integrity` autenticado = `200` (`models=6`).
- **CSRF & Origin (`/api/play/round`):** sem `x-csrf-token` = `403`; `Sec-Fetch-Site: cross-site` = `403`; sem sessão = `401`; válido = `200`.
- **Isolamento Player/Admin & BOLA:** `/api/wallet` e `/api/pam/profile` cruzados = `403`; Player -> BO admin = `401`; Admin login+TOTP = `200`; Admin -> Player `/api/auth/me` = `401`; Player `GET /admin` = `404`; `GET /api/admin/risk` = `404`.
- **Quarentena / Isolamento Jogos:** `POST /api/pg/launch` = `410`; `crash_start` = `410`.
- **Revogação & Escrow:** cookie replay pós-logout = `401`; `RolePlayer` `release` / `capture` em `:18080` = `403`; `X-API-Key` + `Authorization` juntos = `401`.
- **Chrome Headless CSP/HSTS:** `Strict-Transport-Security: max-age=31536000; includeSubDomains` (sem `preload`) e **`CHROME_CSP_ZERO_VIOLATIONS`** em `http://127.0.0.1:13102/` (`115.757` bytes) e `http://127.0.0.1:13100/login` (`13.089` bytes).
