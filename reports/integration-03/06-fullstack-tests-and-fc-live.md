# 06 — Testes Full-Stack e Financial Core Live

## Suítes de Código e Segurança Estática (`CODE_HEAD = 4769dafa`)

| Suíte | Comando | Resultado |
|---|---|---|
| Backoffice Typecheck & Lint | `pnpm typecheck && pnpm lint` | **0 erros** (`10` warnings `no-img-element` pré-existentes) |
| Backoffice Vitest | `pnpm test` (`24` arquivos) | **99 passed**, `3` skipped (live FC abaixo) |
| **Financial Core Live (3 testes pendentes)** | `RUN_LIVE_FC_TESTS=1 pnpm test tests/integration/financial-core-live.test.ts` | **3 passed (3)** (`851 ms`, `:18670`) |
| Backoffice Audit | `pnpm audit --prod` | **0 vulnerabilidades** |
| Player Typecheck & Lint | `npx tsc --noEmit && npm run lint` | **0 erros** (`48` warnings pré-existentes) |
| Player Vitest | `npm test` (`64` arquivos) | **236 passed**, `0` skipped |
| Player Audit | `npm audit --omit=dev` | **0 vulnerabilidades** |
| Go Game Engine (raiz) | `go vet ./... && go test -race -count=1 ./...` | **14 pacotes ok**, `0` falhas |
| Go Financial Core | `go vet ./... && go test -race -count=1 ./...` | **8 pacotes ok**, `0` falhas |

## Suítes E2E Full-Stack em Chrome Real (`:4122` / `:4123`)

| Suíte | Checks | Vídeos |
|---|---|---|
| `e2e-01-cms` | **28/28 PASS** | `videos/01-cms-publicacao-completa.webm` |
| `e2e-02-support` | **14/14 PASS** | `videos/02-suporte-player-backoffice.webm` |
| `e2e-03-preferences` | **11/11 PASS** | `videos/03-preferencias-multissessao.webm` |
| `e2e-04-notifications` | **9/9 PASS** | `videos/04-notificacoes-persistentes.webm` |
| `e2e-05-analytics-consent` | **10/10 PASS** | `videos/05-analytics-consentimento.webm` |
| `e2e-06-mfa-permissions` + matriz | **43/43 PASS** | `videos/06-mfa-e-permissoes.webm` |
| `e2e-07-dashboard-reports` | **13/13 PASS** | `videos/07-dashboard-e-relatorios.webm` |
| `verify-csp-ssr-games` | **0 falhas** (`15/15` demos, `15/15` bloqueios, `valid:true`) | — |
