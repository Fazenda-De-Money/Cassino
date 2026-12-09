# 03 — Contrato Canônico CSRF (`Double-Submit + Sec-Fetch-Site + Same-Origin`)

- **Implementação server-side:** `apps/backoffice/src/lib/security/csrf.ts` + `apps/backoffice/src/lib/services/auth/session-tokens.ts` + `apps/player/src/lib/server/pam-proxy.ts` + `apps/player/src/lib/server/auth-session.ts`.

## 1. Anatomia do Token e Cookies

| Campo | Valor Player (`apps/player`) | Valor Admin (`apps/backoffice`) |
| --- | --- | --- |
| Origem / Entropia | `randomTokenHex(24)` (48 chars hex / 192 bits) gravado em `sessions.csrf_token` (`session-tokens.ts:72`) | Mesmo gerador por sessão (`ADMIN`) |
| Cookie CSRF | `cz_player_csrf` (`httpOnly: false`, `sameSite: lax`, `path: /`, `maxAge: 43200`) | `cz_admin_csrf` (`httpOnly: false`, `sameSite: strict`, `path: /`, `maxAge: 43200`) |
| Cookies de Sessão | `cz_player_access` (`httpOnly: true`, 15m) + `cz_player_refresh` (`httpOnly: true`, `sameSite: strict`, `path: /api/v1/auth`, 12h) | `cz_admin_access` + `cz_admin_refresh` |
| Header Esperado | `x-csrf-token` | `x-csrf-token` |
| Comparação | `timingSafeEqual` em `hasValidDoubleSubmitCsrf` (`pam-proxy.ts:52-68`, com fallback de `decodeURIComponent`) | Idem em `verifyCsrf` (`csrf.ts`) |
| Atributo `Secure` | Ativo quando `PLAYER_FORCE_SECURE_COOKIE=true`, `x-forwarded-proto=https` ou URL `https://` | Ativo quando `IGC_FORCE_SECURE_COOKIE=true` ou HTTPS |

## 2. Ciclo de Vida, Rotação e Encerramento

1. **Emissão:** `POST /api/auth/login`, `POST /api/auth/register` e `POST /api/v1/auth/mfa/verify` emitem `csrfToken` no JSON e setam `cz_*_csrf` via `setAuthCookies`.
2. **Rotação:** `POST /api/v1/auth/refresh` rotaciona `refreshToken` **e** gera novo `csrfToken: nextCsrf` (`session-tokens.ts:310`), atualizando cookies (`setAuthCookies`).
3. **Leitura atual:** `GET /api/v1/auth/csrf` retorna `{ csrfToken }` para sessão autenticada; clientes frontend leem `document.cookie` via `readCsrfToken()` (`apps/player/src/lib/client/api.ts:14-18`).
4. **Expiração / Sessão revogada:** expirado o access token (`15m`) ou revogada a sessão, `requireAuthenticatedPlayer` / `requirePlayerGameAccess` retornam HTTP **`401`**.
5. **Logout:** `POST /api/auth/logout` exige token/cookie no PAM (`/api/v1/auth/logout`), revoga a sessão no SQLite e zera `cz_player_access`, `cz_player_refresh` e `cz_player_csrf` (`Max-Age=0`). **Nota de integração:** em `apps/player/src/app/api/auth/logout/route.ts:6`, passar `req` para `clearPlayerSessionCookies(result.response, req)` garante atributo `Secure` simétrico sob proxy HTTPS.

## 3. Operações Protegidas e Padrão para Consumidores

- **Rotas protegidas:** todas as mutações (`POST`/`PUT`/`PATCH`/`DELETE`) em `/api/play/round`, `/api/play/arcade`, `/api/aviador/*`, `/api/poc-13d1/demo-round`, `/api/game-lab-13d2/demo-round`, `/api/stake-rgs/*`, `/api/pam/*` e `/api/auth/logout`.
- **Consumidores devem usar `playerFetch(url, { method: "POST", ... })`** (`api.ts:20-27`) ou incluir manualmente `"x-csrf-token": readCsrfToken()` (sem valores fixos/literais).

## 4. Casos de Teste Obrigatórios (`INTEGRATION-01`)

| Caso | Condição | Status Esperado |
| --- | --- | --- |
| 1 | Sessão válida + `Origin` local + `Sec-Fetch-Site: same-origin` + `cz_player_csrf == x-csrf-token` | `200` (ou `201`) autorizado |
| 2 | Sem sessão (cookies ausentes), mesmo com `x-csrf-token == cz_player_csrf` | **`401`** |
| 3 | Sessão válida sem header `x-csrf-token` ou divergente do cookie | **`403 CSRF_TOKEN_INVALIDO`** |
| 4 | `Origin`/`Referer` externo ou `Sec-Fetch-Site: cross-site` | **`403 CSRF_ORIGIN_MISMATCH`** |
| 5 | Replay de `cz_player_access` / `cz_player_csrf` após `POST /api/auth/logout` | **`401`** |
