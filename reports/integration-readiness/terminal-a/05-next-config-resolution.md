# 05 — Resolução de Três Vias: `apps/player/next.config.ts`

Único arquivo modificado simultaneamente por Terminal A e Terminal B. Proibido usar `git checkout --ours` ou `--theirs`; a resolução abaixo combina 100% das proteções de segurança do Terminal A com os redirects funcionais preservados pelo Terminal B.

## 1. Comparação `BASE` vs `SECURITY (TA)` vs `FRONTEND (TB)`

| Aspecto | `BASE` (`c6b7db0b`) | `SECURITY` (`23cc72b9`) | `FRONTEND` (`f138538f`) | Resolução Obrigatória (`INTEGRATION-01`) |
| --- | --- | --- | --- | --- |
| `CSP base` (`frame-src`) | `frame-src 'self' http://localhost` | **`frame-src 'self'`** (`baseCsp`, remove `localhost`) | `frame-src 'self' http://localhost` | **Adotar `baseCsp` do Terminal A (`frame-src 'self'`)** |
| `Strict-Transport-Security` | Ausente | **`max-age=31536000; includeSubDomains`** em `NODE_ENV === "production"` (sem `preload`) | Ausente | **Preservar HSTS do Terminal A** |
| `/arcade/:path*` CSP | `'unsafe-inline' blob:`, `SAMEORIGIN`, `frame-ancestors 'self'` | Preservado idêntico | Preservado idêntico | **Preservar** |
| `/design-lab/:path*` & `DESIGN_LAB=1` | Usa `securityHeaders[4].value` (`http://localhost`) | **Usa `baseCsp.replace(...)`** (limpo) | Usa `securityHeaders[4].value` | **Adotar `baseCsp.replace(...)` do Terminal A** |
| `rewrites()` `/arcade/:slug` | Presente | Presente | Presente (reordenado) | **Preservar** |
| `redirects()` rotas legadas (`/profile`, `/settings`, `/catalog?category=`) | Presente | Removido na reescrita inicial | **Presente e mantido** | **Preservar `redirects()` do Terminal B** |
| Imagens / Rotas admin / Proxies PGSoft | `img-src 'self' data:`, zero `/admin`, zero proxy `pgsoft-h5` | Igual | Igual | **Manter zero proxy PGSoft e zero `/admin`** |
| `turbopack.root` / `optimizePackageImports` | `currentDir` / `["lucide-react"]` | Igual | Igual | **Manter** |

## 2. Regras de Não-Regressão na Resolução Final

- Confirmar pós-resolução que `frame-src` **não** contém `http://localhost` nem `:3005`.
- Confirmar que `Strict-Transport-Security` aparece apenas com `NODE_ENV=production` e **sem** `preload`.
- Confirmar que `DESIGN_LAB=1` jamais é ativado no `apps/player/Dockerfile` ou `deploy/cais/compose.staging.yml`.
- Validar rotas redirecionadas (`/profile -> /account/profile`, `/catalog?category=slots -> /catalog?cat=slots`) via `curl`/Playwright após `next build`.
