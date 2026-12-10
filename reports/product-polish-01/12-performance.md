# 12 — Performance Mobile e Isolamento de Bundle (`PERFORMANCE_STATUS = VERIFIED_LOCAL`)

- **Perfil comparável (`perf-audit.mjs`):** `390×844 DPR 2`, throttling CPU `4×`, rede simulada `150 ms RTT` (mediana de `5` execuções no Player `http://127.0.0.1:4522`).

| Rota | LCP Mediana | Meta LCP | CLS Mediana | TBT Mediana | Latência Interação (INP lab) |
|---|---:|---:|---:|---:|---:|
| `/` | **`1.408 ms`** | `<= 2.500 ms` | **`0,001`** | **`59 ms`** | `8 ms` |
| `/catalog` | **`1.576 ms`** | `<= 2.500 ms` | **`0,001`** | **`68 ms`** | `7 ms` |
| `/login` | **`988 ms`** | `<= 2.500 ms` | **`0,0005`** | **`110 ms`** | `7 ms` |

- **SSR e segurança do bundle verificados:**
  - Todas as 3 rotas retornam `HTTP 200` com `<h1>` renderizado no HTML SSR bruto (`hasH1InSsrHtml: true`).
  - Header CSP ativo com `'nonce-...'` e **`scriptSrcUnsafeInline: false`**, **`scriptSrcUnsafeEval: false`**.
  - `adminChunkHitsCount = 0` no diretório `.next/static/chunks` do Player (zero código administrativo no bundle público) e `tests/integration/bundle-secrets.test.ts` aprovado (`64/64` arquivos Vitest).
