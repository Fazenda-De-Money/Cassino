# 16 — Performance, SSR, CSP e Controles de Bloqueio

## 1. Performance Mobile Emulada (`390×844 DPR2`, CPU `4×`, `150 ms RTT`, `1,6 Mbps / 750 Kbps`)

Mediana de `5` execuções em produção local (`next start` em `127.0.0.1:4222`), comparável à RC-02 e RC-03 (`evidence/mobile-performance.json`):

| Rota | LCP RC-02 | LCP RC-03 | **LCP Atual** | CLS | TBT | INP | TTFB | Transfer | Meta |
|---|---|---|---|---|---|---|---|---|---|
| Home `/` | `1392 ms` | `1084 ms` | **`1100 ms`** | `0,001` | `67 ms` | `64 ms` | `151 ms` | `968 KB` | PASS (`<= 2500 ms`) |
| Catálogo `/catalog` | `1568 ms` | `1616 ms` | **`1632 ms`** | `0,001` | `71 ms` | `48 ms` | `151 ms` | `650 KB` | PASS (`<= 2500 ms`) |
| Login `/login` | `1008 ms` | `912 ms` | **`916 ms`** | `0,0005` | `104 ms` | `48 ms` | `151 ms` | `467 KB` | PASS (`<= 2500 ms`) |

*(Nota de ambiente desktop sem throttling em `privacy-csp-perf.json`: LCP Home `364 ms`, Catálogo `100 ms`, Login `72 ms`, TBT `0 ms`.)*

## 2. CSP, SSR, 15 Demos e 15 Bloqueios (`evidence/privacy-csp-perf.json`)

- **CSP Nonce:** 2 respostas consecutivas geraram nonces criptográficos distintos no header `content-security-policy`.
- **Bundle Público:** varredura nos chunks `apps/player/.next/static/chunks/*.js` detectou **`0`** referências a rotas/permissões administrativas.
- **15 Demonstrações Autorizadas:** `15/15` carregadas em Chrome (`HTTP 200`, `0` iframes, `0` imagens quebradas, `0` `pageerror`).
- **15 Verificações de Bloqueio:** `15/15` aprovadas (6 arcades `/jogos/arcade/*`, `/demos/crash`, `/jogos/pg`, 3 caminhos estáticos `404`, `POST /api/pg/launch` `410`, `POST /api/play/arcade` sem CSRF `403`, `crash_start` `410`, `/catalog` SSR limpo).
