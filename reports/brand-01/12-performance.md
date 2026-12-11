# 12 — Performance Comparável (Mobile 390×844, CPU 4×, 150ms RTT)

| Rota | Baseline LCP | NobreBet LCP | Meta LCP | CLS | TBT | INP | SSR `<h1>` | CSP Nonce |
|---|---:|---:|---:|---:|---:|---:|---|---|
| `/` (Home) | 1408 ms | **1360 ms** | <= 2500 ms | 0.001 | 58 ms | 7 ms | Sim | Sim (sem `unsafe-inline`) |
| `/catalog` | 1576 ms | **1592 ms** | <= 2500 ms | 0.001 | 71 ms | 7 ms | Sim | Sim (sem `unsafe-inline`) |
| `/login` | 988 ms | **1092 ms** | <= 2500 ms | 0.0004 | 67 ms | 6 ms | Sim | Sim (sem `unsafe-inline`) |

- **Isolamento de bundle:** `adminChunkHitsCount = 0` em `apps/player/.next/static/chunks`.
- **Metas atendidas:** `targetsMet = True`.
