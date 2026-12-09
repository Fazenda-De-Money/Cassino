# 10 — Dependências, Supply Chain e Hardening Complementar (Onda 1)

- **Commits:** `870b359a`, `7541814b`, `aab6b5fc`, `500572ab`.
- **Achados:** `AUDIT-A-HIGH-010` (`FIXED_VERIFIED`), `AUDIT-A-HIGH-007` (`FIXED_VERIFIED`), `AUDIT-A-HIGH-004` (`PARTIALLY_FIXED`), `AUDIT-A-MED-001` (`PARTIALLY_FIXED`), `AUDIT-A-MED-003` (`FIXED_VERIFIED`), `AUDIT-A-MED-004` (`PARTIALLY_FIXED`).

## 1. Remediação de Dependências (`AUDIT-A-HIGH-010`)

| Alvo | Antes | Depois | Evidência de Verificação |
|---|---|---|---|
| `services/financial-core` | `golang.org/x/crypto@v0.58.0` (`GO-2026-5932`) | `golang.org/x/crypto@v0.61.0` | `govulncheck -show verbose ./...` -> `No vulnerabilities found.` |
| `apps/backoffice` | `zod@3.25.76` (`CVE-2023-54404` / `GHSA-mrhx-c7xc-m3w5`) | `zod@^4.6.7` (+ ajuste `z.ZodType<T>` em `src/lib/financial-core/client.ts:201`) | `pnpm audit` -> `0` high/critical; `pnpm typecheck`, `pnpm build`, `pnpm test` PASS |
| `apps/player` | `zod@3.25.76` (`CVE-2023-54404` / `GHSA-mrhx-c7xc-m3w5`) | `zod@^4.6.7` | `npm audit` -> `0` vulns; `trivy fs` -> `0` vulns; `pnpm test` 50/50 PASS |

## 2. Infraestrutura, Headers HTTP e `pool.go` (`870b359a`, `500572ab`)

- **Dockerfiles e `compose.staging.yml`:**
  - Adicionado `apps/backoffice/Dockerfile` (não-root `USER node`, `HEALTHCHECK` + endpoint `GET /api/health` e `.dockerignore`).
  - `services/financial-core/Dockerfile` passou a compilar `./cmd/migrate` (`/usr/local/bin/migrate`) + `HEALTHCHECK`; `apps/player/Dockerfile` recebeu `HEALTHCHECK`.
  - `trivy config --severity LOW,MEDIUM,HIGH,CRITICAL --skip-dirs services/pgsoft-h5 .` -> **`0` misconfigurations nos 6 Dockerfiles** (`DS-0026` zerado; nota: imagens `golang:1.26-alpine`/`alpine:3.21` em FC/Compose ainda sem pin `@sha256` -> `AUDIT-A-MED-004` `PARTIALLY_FIXED`).
  - `compose.staging.yml`: `backoffice-pam` e `player` mantêm redes edge disjuntas (`cz_edge_admin` vs `cz_edge_player`), conectados a `cz_app_internal` com healthchecks próprios e sem `cz_data_private`; contextos `db-migrate`/`financial-core` corrigidos para `../../services/financial-core`.
- **Headers HTTP (`next.config.ts`):** removido `http://localhost` de `frame-src` no Player; adicionado `Strict-Transport-Security` condicional a `NODE_ENV=production` em ambos os apps (`'unsafe-inline'` de Next/Tailwind permanece -> `AUDIT-A-MED-001` `PARTIALLY_FIXED`).
- **`pool.go` (`AUDIT-A-MED-003` & `AUDIT-A-HIGH-004`):** corrigido `G115` via `envInt32Bounded`; `BuildPoolConfig` rejeita senhas estáticas `cz-fc-*-local-scram` quando hardened (`ForbidPostgresRole`/`RequireTLS`). Migrations históricas `000004`/`000008` preservadas para não quebrar checksums aplicados (`AUDIT-A-HIGH-004` = `PARTIALLY_FIXED`).
