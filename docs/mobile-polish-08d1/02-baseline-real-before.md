# Baseline Real (ANTES das Mudanças) — Missão 08D.1 (`PR-T04-095`)

- **Base auditada:** `ab9d660` em `http://127.0.0.1:3304`.
- **Limitações declaradas:** `PLAYWRIGHT_WEBKIT = UNAVAILABLE_OFFLINE`, `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED` (`adb devices` vazio).

## 1. Lighthouse Mobile (13.7.0 · Chromium Headless · Simulated Moto/4G)

| Rota | Perf | A11y | BP | LCP (ms) | TBT (ms) | CLS | Total Bytes | Images (B) | Scripts (B) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/mobile-shell-preview` | `75` | `100` | `96` | `11.255` | `39` | `0` | `3.677.514` | `3.414.989` | `211.528` |
| `/mobile-shell-preview/stage/coinflip` | `100` | `100` | `96` | `904` | `30` | `0` | `256.770` | `0` | `228.365` |
| `/mobile-shell-preview/stage/roulette_eu` | `70` | `100` | `96` | `904` | `41.075` | `0.0066` | `572.453` | `0` | `544.741` |
| `/login` | `100` | `100` | `96` | `756` | `70` | `0` | `294.511` | `0` | `231.938` |

## 2. Achados Críticos Reproduzidos (Playwright Chromium `390x844` Touch)

1. **LCP mobile de `11.255 ms` em `/mobile-shell-preview`:** os 5 JPEGs em `/art/emerald/*.jpg` somam **3.414.989 bytes** (~`3,26 MiB`) sem AVIF/WebP nem `srcSet` responsivo.
2. **CoinFlip a `52.8 FPS` com `layoutCountDelta = 49`:** mutação de `textContent` dentro do loop `rAF` provoca `recalcStyleDelta = 49` e `layoutCountDelta = 49` (`avgFrameTimeMs = 18.95ms`). Além disso, durante `PLAYING`, a moeda exibia texto `"COROA"` sobre o desenho de diamante de `"CARA"` por compartilhar um único SVG frontal.
3. **Auto-zoom Safari iOS em formulários (`/login`, `/register`):** `Input` e `Select` em `FormFields.tsx` renderizam com `fontSizePx = 14` (`text-sm`, altura `44px`).
4. **Sticky hover, seleção e `theme-color`:** `EmeraldModelCard` usa `group-hover:` sem `@media (hover: hover)`, `/login` carece de `viewport-fit=cover` + `theme-color` explícitos no `layout.tsx` raiz e `error.tsx`/`not-found.tsx`/`PlayerShell.tsx` usam `min-h-screen` (`100vh`) em vez de `100dvh`.
