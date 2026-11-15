# Auditoria Independente Local — Missão 08A (`apps/player` + `apps/backoffice`)

Data: 2026-12-03
Escopo: Interface experimental do participante (`apps/player`, `127.0.0.1:3002`) e atualização de integração 5-portas / performance no `apps/backoffice` (`127.0.0.1:3000`).

## 1. Ferramentas Executadas

- **Semgrep `1.188.0` (`apps/player/src`)**: `78` regras (`.semgrep-player.yml` + `p/typescript` + `p/react` + `p/nextjs`) em `83` arquivos -> **`0` findings**.
- **Semgrep `1.188.0` (`apps/backoffice/src`)**: `79` regras (`.semgrep-pam.yml` + `p/typescript` + `p/react` + `p/nextjs`) em `130` arquivos -> **`0` findings**.
- **CodeQL CLI (`which codeql`)**: indisponível localmente neste host (`codeql_not_installed`).
- **Detector determinístico de anti-padrões UI (`T01`–`T10`, `Q01`–`Q08`)**: **`0` ocorrências P0**.

## 2. Revisão Manual por Domínio

1. **Autorização & BOLA**: todas as rotas `/api/wallet`, `/api/history` e `/api/pam/*` exigem validação prévia via `requireAuthenticatedPlayer` contra `/api/v1/auth/me`, verificam `actor.status === "ACTIVE"` e rejeitam `userId`/`owner_id`/`ownerId` diferente do ator autenticado com `403 BOLA_DENIED`. Validado também em `wallet-history.test.ts`, `pam-proxy-auth.test.ts` e E2E Playwright.
2. **Sessões & CSRF**: `apps/player` não abre SQLite nem cria base secundária; cookies `HttpOnly` (`igc_access`, `igc_refresh` com path reescrito `/api/v1/auth -> /api/auth`) e `igc_csrf` trafegam pelo BFF com verificação same-origin (`Origin`/`Referer` vs `Host`).
3. **Exposição de Segredos**: `tests/integration/bundle-secrets.test.ts` validou todos os chunks em `apps/player/.next/static/chunks/*.js` confirmando `0` ocorrências de chaves `HS256`, `IGC_JWT_SECRET`, `service_role`, `NEXT_PUBLIC_*SECRET*` ou `IGC_LAB_DEFAULT_PASSWORD`.
4. **Integridade Matemática & Rendering**: `Game Engine` permanece autoritativo; zero `Math.random()` em `src/components/renderer/` e `src/lib/simulation/`; sem near-miss simulado; indisponibilidade de `:8080` ou `:8081` exibida explicitamente (`UNAVAILABLE`/`NOT_CONFIGURED`/`DOCUMENTED_FIXTURE`), jamais fabricando saldo `0,00 FCRED`.
5. **Licenças & Proveniência**:
   - Código-fonte próprio clean-room (`0` arquivos ou assets copiados dos 12 repositórios estudados; `csimms3/steak` tratado como `NO_LICENSE` apenas conceitual).
   - Dependências diretas instaladas em `apps/player`: `MIT` (`next`, `react`, `zod`, `@tanstack/react-query`, `zustand`, `clsx`, `tailwind-merge`, `tailwindcss`) e `ISC` (`lucide-react`). Transitive opcional server-side do Next.js: `@img/sharp-libvips-linux-x64` (`LGPL-3.0-or-later`), não empacotado no cliente browser.
6. **Bug Encontrado e Corrigido na Auditoria E2E**:
   - **ACHADO 08A-01 (P2 Resiliência UI)**: `ConnectivityBadge` não mapeava `"MISCONFIGURED"` emitido pelo Back-office quando sem segredo HS256 em E2E (`Cannot read properties of undefined (reading 'tone')`). Corrigido em `eeb15e9` com suporte explícito a `"MISCONFIGURED"` e fallback defensivo.

## 3. Estado Final da Auditoria

- **Veredicto:** `APPROVED_WITH_LIMITATIONS`
- **Motivo da ressalva:** CLI `codeql` indisponível localmente e Game Engine (`127.0.0.1:8081`) offline durante os testes integrados ao vivo (contrato validado contra `core-zero-t02-game-engine/api/game-engine-openapi.yaml` e mocks fiéis).
