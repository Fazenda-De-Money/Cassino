# 07 — Performance Mobile e Acessibilidade (`CODE_HEAD = 4769dafa`)

Perfil mobile: `390×844 DPR2`, CPU `4×`, `150 ms` RTT, `1,6 Mbps` down / `750 Kbps` up contra `next start` (`:4122`).

## Mediana de 5 Amostras + INP + Lighthouse (`evidence/mobile-performance.json`, `evidence/lighthouse-summary.json`)

| Rota | LCP INT-02 | **LCP INT-03** | CLS | TTFB | INP | Transfer | Lighthouse (Perf / A11y / BP) | TBT |
|---|---|---|---|---|---|---|---|---|
| Home `/` | `1392 ms` | **`1084 ms`** | `0,001` | `151 ms` | `56 ms` | `940 KB` | **100 / 100 / 96** | `33 ms` |
| Catálogo `/catalog` | `1568 ms` | **`1616 ms`** | `0,001` | `151 ms` | `56 ms` | `650 KB` | **100 / 100 / 96** | `26 ms` |
| Login `/login` | `1008 ms` | **`912 ms`** | `0,0005` | `151 ms` | `48 ms` | `467 KB` | **100 / 100 / 100** | `32 ms` |

- **Metas obrigatórias (`LCP <= 2500 ms`, `CLS <= 0,05`, `TBT <= 200 ms`, `INP <= 200 ms`):** todas atendidas com folga.
- **SSR & Bundle Público (`evidence/csp-ssr-audit.json`):** `0` marcadores `BAILOUT_TO_CLIENT_SIDE_RENDERING` em `/`, `/catalog`, `/ajuda`, `/login`; `0` vazamentos de módulos administrativos nos chunks públicos de `apps/player/.next/static/chunks/`.

## Acessibilidade (`evidence/a11y-viewports.json`)

- **10 viewports** (`320×568` a `1920×1080`) × **14 rotas** (Player e Backoffice) = **`140/140` combinações aprovadas**.
- `0` overflows horizontais, `0` violações `serious`/`critical` axe WCAG 2.1 A/AA, `0` `pageErrors`, `0` elementos com foco invisível.
- Defeitos reais detectados e corrigidos durante a integração: contraste no tema claro (`c9aa33a4`) e tabela sem rolagem focável em `/backoffice/reports` (`fdcc85b1`).
