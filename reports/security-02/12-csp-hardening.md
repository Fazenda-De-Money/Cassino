# 12 — Auditoria de CSP e Headers de Segurança no Navegador

## 1. Diretivas Auditadas em `apps/player/next.config.ts` e `apps/backoffice/next.config.ts`

| Diretiva / Header | Player (`apps/player/next.config.ts`) | Backoffice (`apps/backoffice/next.config.ts`) | Parecer Técnico |
| --- | --- | --- | --- |
| `default-src` | `'self'` | `'self'` | Adequado |
| `script-src` | `'self' 'unsafe-inline'` *(e `'blob:'` apenas em `/arcade/:path*`)* | `'self' 'unsafe-inline'` | `unsafe-inline` é débito `LOW` pré-existente (`INT-LOW-03`); requer migração coordenada para nonces |
| `style-src` | `'self' 'unsafe-inline'` | `'self' 'unsafe-inline'` | Aceitável no ciclo atual de Next/Tailwind sem injeção arbitrária |
| `img-src` / `font-src` | `'self' data:` / `'self'` | `'self' data:` / `'self'` | Restritivo e adequado |
| `connect-src` | `'self'` *(+ `data: blob:` em `/arcade/:path*`)* | `'self'` | Bloqueia exfiltração XHR/fetch para origens externas |
| `frame-src` / `frame-ancestors` | `'self'` / `'none'` *(exceto `/arcade/*` `SAMEORIGIN`)* | não definido / `'none'` | Protege contra clickjacking (`X-Frame-Options: DENY` pareado) |
| `object-src` / `base-uri` / `form-action` | `'none'` / `'self'` / `'self'` | `'none'` / `'self'` / `'self'` | Adequado contra Flash/base-hijack/form-hijack |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (só `production`, **sem** `preload`) | `max-age=31536000; includeSubDomains` (só `production`, **sem** `preload`) | Correto: não habilita `preload` antes de validar TLS nos domínios reais |
| `X-Powered-By` | Desabilitado (`poweredByHeader: false` em `49e10ed6`) | Desabilitado (`poweredByHeader: false` em `49e10ed6`) | Verificado em runtime (`HDR-XPBY-PL`, `HDR-XPBY-BO`) |
| `X-Content-Type-Options` / `Referrer-Policy` / `Permissions-Policy` | `nosniff` / `strict-origin-when-cross-origin` / `camera=(), microphone=(), geolocation=()` | Idêntico | Completo |
| `Cache-Control` nas APIs | `no-store` em `/api/:path*` (`0faae93a`) | `no-store` em `/api/v1/:path*` (`0faae93a`) | Verificado nos endpoints críticos |

## 2. Validação Runtime em Google Chrome Headless
Executada via Playwright (`executablePath: /usr/bin/google-chrome`) ouvindo `securitypolicyviolation` no `next start` (`NODE_ENV=production`) sobre `CODE_HEAD = 0faae93a`:
- `PL_HOME` (`/`): **0 violações CSP**
- `PL_LOGIN` (`/login`): **0 violações CSP**
- `PL_CATALOG` (`/catalog`): **0 violações CSP**
- `BO_LOGIN` (`/login`): **0 violações CSP**

## 3. Plano Coordenado (Pós-Integração com Terminal B) para Remoção de `'unsafe-inline'` em `script-src`
1. Mover a emissão de CSP de headers estáticos em `next.config.ts` para `proxy.ts` / Middleware dinâmico por requisição com nonce CSPRNG (`crypto.randomUUID()`).
2. Propagar header `x-nonce` para `layout.tsx` (`RootLayout`) e validar que hidratação Next 16 App Router + React Query + Framer Motion + PixiJS não disparam `securitypolicyviolation`.
3. Manter PixiJS (`unsafe-eval` quando exigido por shaders WebGL) confinado exclusivamente ao bundle/subpath de canvas autorizado, sem liberar `'unsafe-eval'` no `baseCsp` global.
