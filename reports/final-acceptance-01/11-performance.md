# 11 — Performance Mobile Comparável (`390×844 DPR 2, CPU 4×, 150ms RTT`)

Mediana de `5` amostras em `http://127.0.0.1:4322` comparada à baseline `HOMOLOGATION-OPS-01` (`1100 / 1632 / 916 ms`):

| Rota | Baseline LCP | LCP Atual | Meta | CLS | TBT | INP |
|---|---:|---:|---:|---:|---:|---:|
| `/` | `1100 ms` | **`1456 ms`** | `<= 2500 ms` | `0.001` | `58 ms` | `64 ms` |
| `/catalog` | `1632 ms` | **`1620 ms`** | `<= 2500 ms` | `0.001` | `89 ms` | `56 ms` |
| `/login` | `916 ms` | **`1024 ms`** | `<= 2500 ms` | `0.0005` | `145 ms` | `48 ms` |

- **SSR preservado:** `true`
- **Módulos administrativos no bundle público do Player:** **`0`** chunks carregados / **`0`** em disco.
