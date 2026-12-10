# 12 — Resultados do Teste de Carga (`k6 2.4.0`)

- **Escopo:** loopback exclusivo (`http://127.0.0.1:4222` e `http://127.0.0.1:4223`), dados sintéticos, sem operações monetárias.
- **Rotas cobertas (`http.batch` por iteração):** `/`, `/catalog`, `/api/auth/me`, `/api/pam/profile`, `/api/pam/preferences`, `/api/pam/support/tickets`, `/api/v1/admin/dashboard`, `/api/v1/admin/content/items`, `/api/v1/admin/analytics/monitoring`, `/api/v1/admin/observability/metrics`.
- **Perfil de carga:** `5 VUs (15s) -> 15 VUs (20s) -> 30 VUs (25s) -> 0 (10s)` (duração total `70s`), abort thresholds ativos (`rate<0.05`, `p(95)<3000ms`).

## Métricas Observadas (`evidence/k6-summary.json` & `load-resources.json`)

| Indicador | Valor Medido |
|---|---|
| **Concorrência máxima testada** | **`30 VUs`** |
| **Total de requisições / Throughput** | `11.550` reqs · **`164,17 req/s`** |
| **Taxa de erro HTTP** | **`0,00%`** (`0` falhas) |
| **Latência p50 / média** | **`299,31 ms`** (`avg 343,75 ms`) |
| **Latência p95 / p99 / máx** | **`822,77 ms`** / **`903,18 ms`** / `948,53 ms` |

## Recursos do Host e PostgreSQL (`:15680`)

- **Antes (`before`):** Next.js RSS `232,9 MB` + `159,8 MB`; `core-zero` `14,0 MB`; `game-engine` `13,3 MB`; `redis` `7,6 MB`; PG conexões `5`, locks bloqueantes `0`.
- **Pico (`peak_30vu`):** Next.js RSS `520,5 MB` + `443,1 MB` (`CPU 2,9% / 7,1%`); `core-zero` `26,3 MB`; PG conexões `27`, locks bloqueantes `0`.
- **Pós-pico (`+5s` `recovered`):** Next.js RSS caiu para `233,9 MB` + `205,2 MB`; PG `47` conexões em pool ocioso e **`0` locks bloqueantes**.
