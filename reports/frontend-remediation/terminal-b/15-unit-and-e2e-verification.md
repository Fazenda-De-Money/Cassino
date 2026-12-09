# Consolidação de Testes Unitários, Build e E2E

## 1. TypeScript, ESLint e Build de Produção

Executados em ambos os apps após as alterações de código (`Commit 5546e795` + rebuild Backoffice `c7be81c6`):
- `apps/player`: `npm run typecheck` **PASS**, `npm run lint` **PASS (0 erros)**, `npm run build` **PASS** (Turbopack).
- `apps/backoffice`: `npm run typecheck` **PASS**, `npm run lint` **PASS (0 erros)**, `npm run build` **PASS** (`74/74` páginas estáticas/dinâmicas geradas).

## 2. Vitest

- **Player (`apps/player && npx vitest run`):** **48/48 arquivos**, **193/193 testes passaram**.
  - Inclui `auth-session-and-avatar.test.tsx` (4), `game-return.test.ts` (20), `wallet-header.test.tsx` (4), `desktop-shell.test.tsx` (1), `mission-19c-product-experience.test.tsx` (3), `bundle-secrets.test.ts` (1), etc.
- **Backoffice (`apps/backoffice && npx vitest run`):** **12/12 arquivos**, **55 passed | 3 skipped (58)** (os 3 skipped já pertencem às suítes pré-existentes de integração).

## 3. E2E Playwright + `@axe-core/playwright` + CDP

Executado em Chrome headless (`/usr/bin/google-chrome`) contra `http://127.0.0.1:3522` e `http://127.0.0.1:3523`:
- Cadastro sintético + fallback login Player -> `/account`..`/account/support`, `/favorites`, `/recent`, `/wallet`, `/wallet/deposit`, `/verification`: `0` crashes.
- Sincronia de idioma `en-US` via `PATCH /api/pam/profile` após `reload`: **PASS**.
- Carteira desktop dropdown e mobile bottom sheet: **PASS** (sem `R$ 0,00` falso).
- Retorno dos jogos (`jade-hare`, `obsidian-bull`, `imperial-tiger`, `guardian-lynx`, `aviador-esmeralda`, `coinflip`, `mines` + open-redirect + `goBack()` + `/profile` & `/settings`): **`navPassed: true`**.
- Backoffice MFA TOTP, 404 real (`404`), e-mail mascarado em tabela, catálogo classificado (`AVAILABLE_DEMO` + PGSoft/indicação bloqueados), CMS local 8 módulos e 10 KPIs analíticos: **PASS**.
- Axe-core (`10` viewports): **0 violações `critical` ou `serious`**.
