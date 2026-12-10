# 16 — Execução de Testes Automatizados e Regressão

- **Player (`apps/player` pós-build final):**
  - `npm run typecheck` → **PASS**
  - `npm run lint` → **PASS (0 erros)**
  - `npm run build` → **PASS (Next.js 16.5.1 Turbopack)**
  - `npm test -- --run` → **57 / 57 arquivos, 213 / 213 testes PASS** (inclui `arcade-frame-unavailable.test.tsx` + `bundle-secrets.test.ts` pós-build).
- **Backoffice (`apps/backoffice` pós-build final):**
  - `npm run typecheck` → **PASS**
  - `npm run lint` → **PASS (0 erros)**
  - `npm run build` → **PASS (Next.js 16.5.0 Turbopack)**
  - `npm test -- --run` → **14 / 14 arquivos, 60 passed, 3 pre-existing skipped PASS**.
- **Playwright E2E + Axe-Core (`127.0.0.1:3722` & `:3723`):**
  - `15/15` demos autorizadas HTTP `200`, retorno canônico e `0` erros JS.
  - `6/6` `/jogos/arcade/*` com `0` iframes e painel indisponível; `/demos/crash` quarentenado limpo; `/jogos/pg` `0` iframes; `/admin=404`, `/api/admin/risk=404`, `/design-lab=404`, `/api/pg/launch=410`.
  - Conta A/B, modal primeiro acesso, perfil + idioma persistidos no servidor e isolados entre contas.
  - Backoffice pós-MFA: `15/15` módulos HTTP `200`, máscara de e-mails ativa em `/backoffice/users`.
  - Acessibilidade: `60/60` combinações viewport × página sem violações `critical`/`serious` ou overflow horizontal.
