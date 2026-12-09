# 10 — Plano de Testes Pós-Integração (`INTEGRATION-01`)

Nenhuma aprovação de release integrado pode reutilizar testes de `24133605` ou `00865dcc` sem **reexecução completa no HEAD unificado da branch `INTEGRATION-01`**.

## 1. Matriz Funcional & Segurança Pós-Patches (`02-required-frontend-patches.md`)

1. **CSRF & Origin nos 4 componentes do Terminal B + rotas legadas (`AUDIT-A-HIGH-001`):**
   - `ImperialTigerOfficialGame` (`/api/play/arcade`), `ObsidianBullOfficialGame` (`/api/play/arcade`), `EmeraldStageWorkspace` (`/api/play/round`), `EmeraldSlotsPocWorkspace`, `runtime-controllers.ts`:
     - Sessão válida + `Origin` local + `Sec-Fetch-Site: same-origin` + `x-csrf-token == cz_player_csrf` -> `200`
     - Sem sessão -> `401`
     - Sem `x-csrf-token` ou divergente -> `403 CSRF_TOKEN_INVALIDO`
     - `Origin` cruzado ou `Sec-Fetch-Site: cross-site` -> `403 CSRF_ORIGIN_MISMATCH`
     - Cookie replay após `POST /api/auth/logout` -> `401`
2. **Cadastro & Senha NIST (`AUDIT-A-HIGH-006`):**
   - Senha de 11 chars ou em `COMMON_WEAK_PASSWORDS` (`esmeralda123`, `corezero2026`, `123456789012`) bloqueada no formulário (`PlayerRegisterForm`, `SecuritySection`, `PlayerAuthEngine`) e rejeitada com `400` pelo PAM.
   - Passphrase de 12+ chars com espaços e Unicode aceita com `201` sem exigir maiúscula/dígito/símbolo.
3. **Invariantes Inegociáveis pós-merge `next.config.ts` & `navigation.ts`:**
   - `GET /admin` = `404`, `GET /api/admin/risk` = `404`, bundles `.next` sem rota admin.
   - `services/pgsoft-h5` ausente; `GET/POST /api/pg/launch` = `410`; redirects legados (`/profile`, `/catalog?category=...`) ativos `307/308`.
   - `crash_start` / `crash_settle` = `410 ARCADE_CRASH_ISOLATED`; `Mines` cross-actor = `403`.
   - `GET /api/catalog/integrity` autenticado = `200` (6 modelos); `balance-read-contract` sem promover `DEMO_CLIENT_UNTRUSTED`.

## 2. Regressão Técnica Completa no HEAD de `INTEGRATION-01`

1. Go (`services/financial-core` e raiz): `TMPDIR=/tmp go test -race -count=1 ./...`, `go vet ./...`, `govulncheck`, `gosec`.
2. Next.js (`apps/backoffice` e `apps/player`): `pnpm typecheck && pnpm lint && pnpm build && pnpm test`, `pnpm audit`, `npm audit`.
3. Stack loopback descartável (`PG17`, `Redis`, `FC`, `GE`, `BO`, `PL`): smoke auth/CSRF/BOLA/MFA/escrow + **Playwright E2E completo** + **Chrome Headless CSP** (`0` violações + header HSTS).
4. Scanners no HEAD integrado: `trivy fs`, `trivy config`, `grype`, `semgrep` offline (`0` `core-zero-forbid-crash-point-leak` e `0` `pgsoft-rigging`), `gitleaks` 5 escopos (`0` `private-key` no working tree).
