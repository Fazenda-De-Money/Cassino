# Relatório de Performance 06B — Antes vs Depois (`apps/backoffice`)

Data: 2026-12-03
Bind verificado: `http://127.0.0.1:3000` (`next start -H 127.0.0.1 -p 3000`)

## 1. Metodologia

- **BEFORE (baseline `feat/t03-00-pam-baseline`):** build Next.js 16.5.0 Turbopack + `next-server` PID `265791` sem integração Financial Core.
- **AFTER (pós `PR-T03-07`, branch `feat/t03-08-audit-perf-docs`):** build completo (71 rotas) + `next-server` PID `275792` com BFF híbrido, UI de resiliência (`DataSourceBadge`, `ErrorBoundary`, `error.tsx`) e consultas Financial Core.

## 2. Comparação Mensurada (Antes vs Depois)

| Métrica | BEFORE (Baseline) | AFTER (Integrado 06B) | Delta Observado |
| --- | --- | --- | --- |
| `.next/static/chunks` | `790.148` bytes | `817.097` bytes | `+26.949` bytes (`+3,41%`) |
| `next-server` RSS | `176.764` KB | `161.708` KB | `-15.056` KB (`-8,52%`) |
| `GET /login` (`200`) | `2,74ms` (`0.002741s`) | `35,59ms` (cold script) | `< 40ms` |
| `GET /backoffice` (`307` unauth) | `8,78ms` (`0.008778s`) | `4,53ms` | `-4,25ms` |
| `GET /player/wallet` (`307` unauth) | `2,47ms` (`0.002468s`) | `3,48ms` | `+1,01ms` |
| `GET /api/v1/auth/csrf` (`401` unauth) | `291,53ms` (`0.291532s` startup) | `3,27ms` | Estabilizado em `~3ms` |

## 3. Latência das Rotas BFF Autenticadas ao Vivo (`127.0.0.1:3000`, Financial Core `:8080` offline)

| Endpoint | Status HTTP | Latência Medida |
| --- | --- | --- |
| `GET /api/v1/admin/dashboard` | `200` | `11,52ms` |
| `GET /api/v1/admin/services/health` | `200` | `6,99ms` |
| `GET /api/v1/admin/wallets` | `200` | `6,05ms` |
| `GET /api/v1/admin/reconciliation` | `200` | `6,08ms` |
| `GET /api/v1/admin/audit` | `200` | `4,30ms` |
| `GET /api/v1/admin/sessions` | `200` | `4,21ms` |

## 4. Otimizações Aplicadas

1. **Zero waterfall no Dashboard (`/backoffice`):** `/api/v1/admin/dashboard` entrega KPIs PAM + `servicesHealth` numa única requisição HTTP do navegador (`11,52ms`).
2. **Fail-fast em listagem paginada (`/api/v1/admin/wallets`):** apenas 1 probe `/readyz` antes da página; se `:8080` estiver offline ou sem chave administrativa, zero requisições por linha são disparadas (`6,05ms`). Quando conectado, consultas por linha usam concorrência limitada a `4`.
3. **Isolamento de bundles Client (`DataSourceBadge`):** tipos e mapeamentos visuais ficam desacoplados do schema `zod` servidor, restringindo o crescimento de chunks estáticos a `+3,41%` em 4 telas + componentes de erro.
