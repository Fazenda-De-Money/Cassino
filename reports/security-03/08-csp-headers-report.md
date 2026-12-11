# Relatório de Endurecimento CSP e Headers — RR-08

## 1. Migração de `script-src` para Nonce por Requisição
- **Backoffice (`apps/backoffice/src/proxy.ts` + `src/lib/security/csp.ts` + `src/app/layout.tsx` + `next.config.ts`):**
  - `proxy.ts` gera nonce CSPRNG de 16 bytes em `base64` por requisição HTTP e define `x-nonce` e `Content-Security-Policy` no request e na response (incluindo redirects de `/backoffice/*`).
  - `RootLayout` (`await headers()`) habilita renderização dinâmica para propagação do nonce nos chunks Next.js 16.
  - Política em produção: `default-src 'self'; script-src 'self' 'nonce-<B64>' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
  - Rotas `/api/v1/*` passaram a emitir `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'` + `Cache-Control: no-store`.
- **Player (`apps/player/src/proxy.ts` + `src/app/layout.tsx` + `next.config.ts`):**
  - Aplicado proxy de nonce para páginas HTML fora de `/api/*`, `/arcade/*` e `/design-lab/*`.
  - `/arcade/*` mantém `arcadeHeaders` específicos (WebGL/PixiJS com `blob:` e `worker-src`).

## 2. Trade-off SSR e Validação em Navegador Real (`/usr/bin/google-chrome` Headless)
- **Builds Next.js 16 (`CODE_HEAD = 055904b7`):** Backoffice `83/83` rotas compiladas (`ƒ Dynamic` + `ƒ Proxy`), Player `85/85` rotas compiladas (`ƒ Dynamic` + `ƒ Proxy`).
- **Verificação Chrome Headless (`:19300` e `:19302`):**
  - Backoffice `/login`: `hasNonce=true`, `script-src 'unsafe-inline'=false`, `loadMs=703ms`, `cspViolations=0`, `pageErrors=0`.
  - Backoffice `/backoffice` (autenticado): `hasNonce=true`, `cspViolations=0`, `pageErrors=0`.
  - Player `/` (`875ms`), `/catalog` (`702ms`), `/account` (`769ms`), `/login` (`616ms`): todos com `status=200`, `hasNonce=true`, `script-src 'unsafe-inline'=false`, `cspViolations=0`, `pageErrors=0` (zero erro de hidratação).
- **Resíduo residual:** `style-src` ainda usa `'unsafe-inline'` devido a CSS variables/animações (`motion`); remoção completa de `style-src 'unsafe-inline'` permanece no backlog pós-integração com Terminais B/C.
