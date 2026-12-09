# 10 — Segurança de Navegador, CSP e HSTS (`AUDIT-A-MED-001`)

- **Status final:** `PARTIALLY_FIXED`.

## 1. Headers Configurados Hoje

| App / Arquivo | CSP | HSTS (`NODE_ENV=production`) | Enquadramento |
| --- | --- | --- | --- |
| `apps/player/next.config.ts:7-25` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'` | `max-age=31536000; includeSubDomains` (sem `preload`) | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` |
| `apps/player/next.config.ts:27-40` (`/arcade/:path*`) | Inclui `'unsafe-inline' blob:` para WebGL/PixiJS isolados | Herdado via `/(.*)` | `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'` |
| `apps/backoffice/next.config.ts:7-23` | Mesmo `baseCsp` com `frame-ancestors 'none'` | `max-age=31536000; includeSubDomains` (sem `preload`) | `X-Frame-Options: DENY` |

## 2. Validação em Navegador Real (Chrome Headless)

- Executado em Run B sobre servidores locais de produção (`next start` em `127.0.0.1:13102` e `127.0.0.1:13100`):
  - `http://127.0.0.1:13102/` (`115.757` bytes DOM) e `http://127.0.0.1:13100/login` (`13.089` bytes DOM): **`CHROME_CSP_ZERO_VIOLATIONS`**.
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` presente em produção local e **sem** diretiva `preload` antes da validação de DNS/domínios.

## 3. Justificativa do Status `PARTIALLY_FIXED`

- `http://localhost` foi removido de `frame-src` (conforme quarentena PGSoft).
- Entretanto, `'unsafe-inline'` permanece em `script-src` e `style-src` porque as 74 páginas estáticas pré-renderizadas pelo Next.js App Router dependem de scripts de hidratação inline sem nonce dinâmico injetado em middleware SSR. Migrar para nonce exige acoplamento coordenado com o Terminal B e proxy SSR dinâmico.
