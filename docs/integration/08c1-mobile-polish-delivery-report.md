# Relatório de Entrega `08C.1` — Integração Mobile Polish, AVIF/WebP Canônicos e Evidências

- **Data:** 2026-12-04
- **Worktree integrada:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-unified-07c`
- **Base inicial:** `77dce9c` (`PR-T03-087`) · **Handoff incorporado (T4 `08D.1`):** `19a3443` (`PR-T04-094..100`)
- **URLs ativas em loopback:** `http://player.localhost:3402` (Player Integrado) · `http://admin.localhost:3410` (Backoffice Isolado)
- **Política:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`

## 1. Handoffs e Volume de Código (Herdado vs Próprio)

| Camada | Referência | Escopo / Volume Textual |
| --- | --- | --- |
| Merge `--no-ff` T4 `08D.1` (herdado) | `6860ceb` (`PR-T03-088`) | `81` arquivos (`1687+ / 138-` em `77dce9c..6860ceb`): skills, tokens CSS mobile, `themeColor`, inputs `16px`, touch `>=48px`, `CoinFlip` 3D CSS, `opt/*.{avif,webp}`, testes unitários e preview `08D.1` |
| Implementação canônica `08C.1` | `f4061b7` (`PR-T03-089`) | `8` arquivos (`+153/-41`): `<picture>` AVIF/WebP com fallback `.jpg` em Home (`EmeraldHeroBanner`, `EmeraldHomeShowcase`) e `/catalog`, `min-h-[100dvh]` em `AppShell`, controles `>=48px` em `PlayerShell`, `pixi.js/unsafe-eval` e batching `Graphics` + atlas `CanvasSource` na Roleta |
| Render sob demanda, `/login`, a11y e evidências | `57a116c` (`PR-T03-090`) | `6` arquivos textuais (`+292/-39`) + `31` PNGs: `autoStart: false` + render sob demanda em `EmeraldRoulettePixi` e `EmeraldSlotsPixi`, miolo `#141720`, `<picture>` AVIF/WebP + `100dvh` em `AuthLayout`, `DataTable` focável por teclado, `mobile-polish-integration-08c1.spec.ts` e JSON Lighthouse |
| Semgrep duplo, relatório e manifestos | `PR-T03-091` | `0` achados Semgrep, `08c1-mobile-polish-delivery-report.md`, `PR-T03-088..091.md` e `INDEX.md` |

## 2. Performance nas Rotas Canônicas (Lighthouse 13.7.0 · Antes vs Depois)

Fonte: [`lighthouse-08c1-before-after.json`](./lighthouse-08c1-before-after.json) (medições sequenciais sem contenção paralela em `http://player.localhost:3402`).

| Rota Canônica | Perf (Antes → Depois) | LCP ms (Antes → Depois) | TBT ms (Antes → Depois) | CLS (Antes → Depois) | Image Bytes (Antes → Depois) | Total Bytes (Antes → Depois) |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | `75 → 100` | `11.256 → 1.211` | `32 → 33` | `0 → 0` | `3.414.989 → 104.967` (`-96,9%`) | `3.694.124 → 386.714` |
| `/catalog` | `87 → 97` | `3.983 → 2.635` | `76 → 45` | `0,0125 → 0,0051` | `3.414.989 → 91.101` (`-97,3%`) | `3.674.051 → 352.346` |
| `/simulation/roulette_eu` | `73 → 58` | `904 → 903` | `208 → 768` | `0,7832 → 0,7832` | `609.957 → 0` | `1.228.491 → 627.003` |
| `/simulation/coinflip` | `76 → 76` | `904 → 906` | `79 → 72` | `0,7832 → 0,7832` | `609.957 → 0` | `922.627 → 311.989` |
| `/login` | `81 → 98` | `5.183 → 2.265` | `83 → 106` | `0 → 0` | `609.957 → 13.866` (`-97,7%`) | `874.946 → 280.944` |

### Causa-raiz do TBT da Roleta WebGL
- Na baseline `77dce9c`, `pixi.js/unsafe-eval` estava ausente e a Roleta caía em SVG (`scriptBytes = 573 KB`, `TBT = 208 ms`).
- Ao restaurar `pixi.js/unsafe-eval` com loop padrão `requestAnimationFrame` do PixiJS v8 em SwiftShader, o ticker ocioso elevou o TBT do Lighthouse para **`46.660 ms`** (Perf `46`).
- Com batching dos 37 setores em `1 PIXI.Graphics` + `1` atlas `CanvasSource` e **`autoStart: false` + `renderer.render()` sob demanda** (em `EmeraldRoulettePixi` e `EmeraldSlotsPixi`), o WebGL real permanece montado e o TBT caiu **`98,4%`** (`46.660 ms → 768 ms`, ante `2.815 ms` reportados pelo T4 no preview isolado). O `CLS = 0,7832` em `/simulation/[model]` permanece devido ao skeleton inicial `h-64` antes do fetch client-side de catálogo.

## 3. FPS dos Quatro Palcos (`:3402`) e Evidências Visuais

- **GPU física AMD Radeon (`gl-egl`, `ANGLE AMD Radeon Graphics / OpenGL ES 3.2`):** `roulette_eu = 60 FPS` (`avgFrameTimeMs = 16,67`, `contextLostRecovered = true`), `slots_3x1 = 60 FPS`, `cspViolations = 0`.
- **SwiftShader software rasterizer (`390x844`):** `roulette_eu = 47,6 FPS` (`46` frames), `slots_3x1 = 61 FPS`, `dice = 61 FPS`, `coinflip = 61 FPS`.
- **Screenshots e comparativos `08C → 08C.1`:** `docs/integration/screenshots/08c1/` (`26` capturas cobrindo Home, Catálogo, Login, Cadastro, Perfil, Carteira FCRED, Histórico, Estúdio, `4` palcos e Backoffice em `360x800`, `390x844`, `430x932`, `768x1024`, `1440x900`) e `docs/integration/screenshots/08c1/compare/` (`5` montagens lado-a-lado).

## 4. Segurança, Testes e Limitações

- **CSP & Segurança:** header `Content-Security-Policy` sem `'unsafe-eval'`, `@core-zero/consumer-lab@0.2.0` preservado, MFA TOTP + cookies host-only + BFF CSRF intactos entre `:3402` e `:3410`.
- **Testes:** `apps/backoffice` (`lint`, `typecheck`, Vitest `12/12` arquivos `53 passed | 3 skipped`, `build`); `apps/player` (`lint` 0 erros / 3 warnings pré-existentes de `no-img-element`, `typecheck`, Vitest `24/24` arquivos `87/87 passed`, `build`); Playwright `mobile-polish-integration-08c1.spec.ts` + `accessibility-axe.spec.ts` (`4/4 passed`); Semgrep duplo (`semgrep-t03-isolation.yml` + `.semgrep-player.yml`) com `0 findings` em `301` arquivos.
- **Limitações honestas:** WebKit offline indisponível no host; dispositivo físico iOS/Android não validado em hardware real (`NOT_VALIDATED`); em `:3304` processo externo do T4 respondia na mesma máquina, por isso `real-gpu-amd` e SwiftShader finais foram aferidos diretamente contra `:3402`.
