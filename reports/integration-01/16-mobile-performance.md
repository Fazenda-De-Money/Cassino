# 16 — Performance mobile

- Perfil: 390x844 DPR2, CPU 4x, 150ms RTT, 1.6Mbps down — mediana de 5 amostras, next start (produção) em loopback.
- Os valores são medianas de 5 amostras.

| Página | LCP (ms) | CLS | TTFB (ms) | Transferência (KB) |
|---|---|---|---|---|
| / | 3244 | 0.001 | 151 | 806 |
| /catalog | 4884 | 0.001 | 151 | 651 |
| /login | 2864 | 0.0005 | 151 | 499 |

| Página | Avaliação |
|---|---|
| `/login` | LCP < 4 s; aceitável no perfil severo |
| `/` | LCP 3,2 s, "precisa melhorar". O LCP é o hero mobile de 160 KB, e B já sabia (F02B-PERF-001) |
| `/catalog` | LCP 4,9 s, ruim → **INT-PERF-01** (ver abaixo) |

- Causa em `/catalog`: `CatalogA` usa `useSearchParams`, a grade sai do HTML SSR e as capas só pedem rede após a hidratação.
- CLS ≤ 0,001 em todas as páginas.
