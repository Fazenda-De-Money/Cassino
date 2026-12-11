# 09 — Isolamento Administrativo e Topologia CAIS (`AUDIT-A-CRIT-005`, `HIGH-007`, `MED-008`)

- **`ADMIN_ISOLATION_STATUS`:** `FIXED_VERIFIED` para remoção no Player (`AUDIT-A-CRIT-005`) / `PARTIALLY_FIXED` para camada de rede Zero Trust/WebAuthn (`AUDIT-A-MED-008`).

## 1. Confirmação de Remoção no Player (`apps/player`)

- Código ativo: `apps/player/src/app/admin/page.tsx` e `apps/player/src/app/api/admin/risk/route.ts` ausentes (`a9fe6581`, `daedc088`).
- Bundle compilado em `00865dcc`: `grep -rnE "/api/admin/risk|/admin" apps/player/.next/server/app-paths-manifest.json apps/player/.next/static/` -> **`ZERO_PLAYER_ADMIN_ROUTES`**.
- Resposta ao vivo no stack `:13102`: `GET /admin` = **`404`**, `GET /api/admin/risk` = **`404`**.
- Sessão cruzada no live stack: token Player contra Backoffice admin -> **`401`**; token Admin (`super_admin` + TOTP MFA) contra Player `/api/auth/me` -> **`401`** (cookies host-only separados).

## 2. Topologia Compose Staging (`89bc5f94`, `AUDIT-A-HIGH-007`)

- **Falha encontrada pelo revisor (`5415037b`):** `apps/backoffice/src/lib/financial-core/config.ts` bloqueava `http://financial-core:8080`, `game-engine:8081`, `payments-sim:8082` e `player:3002`, e `compose.staging.yml` omitia `PLAYER_ALLOWED_INTERNAL_HOSTS`.
- **Correção (`89bc5f94`):** adicionado `PAM_ALLOWED_INTERNAL_HOSTS` opt-in com regex estrito `^[a-z0-9][a-z0-9-]{0,62}$` em `apps/backoffice/src/lib/financial-core/config.ts` e configuradas `PAM_ALLOWED_INTERNAL_HOSTS` + `PLAYER_ALLOWED_INTERNAL_HOSTS` no `deploy/cais/compose.staging.yml:268,323`.
- **Pendência residual (`HIGH-007 = PARTIALLY_FIXED`):** `apps/backoffice/Dockerfile:6-7` executa `npm install` sem lockfile e `apps/player/Dockerfile:18` faz `git fetch` em tempo de build (builds não 100% herméticos).

## 3. Lacunas de Rede & Zero Trust (`AUDIT-A-MED-008`)

- Backoffice já exige login + TOTP MFA + cookies separados + aprovações maker-checker (`/api/v1/admin/approvals`).
- Permanecem pendentes para pré-produção CAIS: **WebAuthn/Passkeys** para operadores admin, **mTLS / Cloudflare Zero Trust / VPN** na borda administrativa (`cz_edge_admin`) e término TLS gerenciado fora do loopback `127.0.0.1`.
