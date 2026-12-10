# 07 — Isolamento de Previews Técnicos e Classificação de Rotas

## 1. Inventário e Classificação de Rotas Especiais

| Rota / Prefixo | Aplicação | Classificação | Comportamento `NODE_ENV=production` (`DESIGN_LAB` ausente) | Evidência no `0faae93a` |
| --- | --- | --- | --- | --- |
| `/design-lab` e `/design-lab/*` | Player | Exclusivamente desenvolvimento | **404 real** (`beforeFiles` → `/__preview-indisponivel`) | HTTP `PREV-PL-/design-lab = 404`; E2E `E2E-PL-DL-404 = 404` |
| `/mobile-shell-preview` e `/*` | Player | Exclusivamente desenvolvimento | **404 real** (`49e10ed6`) | HTTP `PREV-PL-/mobile-shell-preview = 404` |
| `/auth-preview` e `/*` | Player | Exclusivamente desenvolvimento | **404 real** (`49e10ed6`) | HTTP `PREV-PL-/auth-preview = 404` |
| `/storybook` e `/*` | Player | Exclusivamente desenvolvimento | **404 real** (`49e10ed6`) | HTTP `PREV-PL-/storybook = 404` |
| `/diagnostics` e `/*` | Player | Exclusivamente desenvolvimento | **404 real** (`49e10ed6`) | HTTP `PREV-PL-/diagnostics = 404` |
| `/auth-preview` e `/*` | Backoffice | Exclusivamente desenvolvimento | **404 real** (`49e10ed6`) | HTTP `PREV-BO-auth = 404` |
| `/review/*` | Artefatos locais fora do runtime | Preview local externo | Não existe rota no build Next.js; servido fora dos apps apenas localmente (`:3524` / `:3624`) | Inexistente em `apps/player/src/app` e `apps/backoffice/src/app` |
| `/api/simulations/*` | Player | API interna / laboratório autenticado | Requer `requirePlayerGameAccess` (`401` sem sessão) + `Cache-Control: no-store` (`6f174a20`, `0faae93a`) | `MIN-SIM-NOSTORE = PASS` |
| `/api/poc-13d1/*`, `/api/game-lab-13d2/*` | Legado removido | Removido | Inexistentes na árvore `apps/player/src/app/api` | Ausentes no inventário de rotas compiladas do `next build` |
| `/api/pg/launch` | Player | Quarentenado / desativado | **410 Gone** + `Cache-Control: no-store` | `PG-01 = 410` |
| `/api/play/arcade` (`crash_*`) | Player | Isolado / bloqueado | **410 Gone** + `Cache-Control: no-store` | `CRASH-01 = 410`, `CRASH-02 = 410` |

## 2. Hardening Adicional Aplicado (`49e10ed6`)
- `apps/player/next.config.ts:42-48,88-98`: expandido `PREVIEW_ONLY_PREFIXES` para todos os 5 prefixos técnicos, forçando rewrite `beforeFiles` para `/__preview-indisponivel` em produção quando `DESIGN_LAB !== "1"`.
- `apps/backoffice/next.config.ts:34-47`: bloqueado `/auth-preview` e `/auth-preview/:path*` em produção quando `DESIGN_LAB !== "1"`.
- Confirmado nos manifests de build (`security-preview-isolation.test.ts` e stack `:19300`/`:19302`) que nenhuma fixture técnica responde `200` sem autorização em modo produção.
