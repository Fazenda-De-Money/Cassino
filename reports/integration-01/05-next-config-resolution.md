# 05 — `apps/player/next.config.ts`

Único arquivo alterado por A e por B; o merge automático produziu o resultado esperado pelo contrato `integration-readiness/terminal-a/05-next-config-resolution.md`.

| Requisito | Estado |
|---|---|
| `baseCsp` de A, sem localhost | preservado (`frame-src 'self'`, `frame-ancestors 'none'`) |
| HSTS só em produção | preservado |
| Headers de segurança | `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy` (`evidence/security-headers.txt`) |
| Redirects canônicos de B | preservados (`/profile`, `/settings`, `/catalog?cat=`) |
| Rewrites | `/arcade/:slug` (afterFiles) + **novo** bloqueio `/design-lab` em produção (beforeFiles, `b0feef0c`) |
| `/admin`, `/api/admin/risk`, proxies PG Soft, credenciais | ausentes |
