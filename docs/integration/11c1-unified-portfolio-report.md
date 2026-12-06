# Missão 11C.1 — Integração Unificada do Portfólio (Terminal 3)

**Worktree alvo:** `core-zero-t03-unified-07c` · **Handoff origem (T4):** `core-zero-t04-player-mobile@2ba3ff4` (`feat/t04-117-handoff-manifests-and-bundle-10d1`, `PR-T04-101..117`, bundle SHA-256 `82e5e8ddc6e15a8c9c7ebb182b4e4f6208a0e277e6d9ec3483dbbbaf6f874c35`).  
**Políticas:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`, `CATALOG_V1 = FROZEN`, `PRESENTATION_V1 = FROZEN`, `SDK_0.2.0 = FROZEN`.

## 1. As 8 Interfaces Canônicas (`http://player.localhost:3402`)

| Grupo | Interface | Classificação Real | URL Canônica | Conexão |
|---|---|---|---|---|
| Modelos V1 (`4`) | Roleta Europeia | `IMPLEMENTED` · Modelo V1 | `http://player.localhost:3402/simulation/roulette_eu` | `CATALOG_V1` + SDK 0.2.0 (`SYNTHETIC_FIXTURE`) |
| Modelos V1 (`4`) | Cilindros 3×1 | `IMPLEMENTED` · Modelo V1 | `http://player.localhost:3402/simulation/slots_3x1` | `CATALOG_V1` + SDK 0.2.0 (`SYNTHETIC_FIXTURE`) |
| Modelos V1 (`4`) | Dado D6 | `IMPLEMENTED` · Modelo V1 | `http://player.localhost:3402/simulation/dice` | `CATALOG_V1` + SDK 0.2.0 (`SYNTHETIC_FIXTURE`) |
| Modelos V1 (`4`) | Cara ou Coroa | `IMPLEMENTED` · Modelo V1 | `http://player.localhost:3402/simulation/coinflip` | `CATALOG_V1` + SDK 0.2.0 (`SYNTHETIC_FIXTURE`) |
| Demos Isoladas (`4`) | Mines Esmeralda | `VISUAL_DEMO` · Isolada | `http://player.localhost:3402/demos/mines` | Client-side isolado (sem ledger/RNG) |
| Demos Isoladas (`4`) | Roda Esmeralda | `VISUAL_DEMO` · Isolada | `http://player.localhost:3402/demos/wheel` | Client-side isolado (sem ledger/RNG) |
| Demos Isoladas (`4`) | Trajetória Crash | `VISUAL_DEMO` · Isolada | `http://player.localhost:3402/demos/crash` | Client-side isolado (sem ledger/RNG) |
| Demos Isoladas (`4`) | Anel Jackpot | `VISUAL_DEMO` · Isolada | `http://player.localhost:3402/demos/jackpot` | Client-side isolado (sem ledger/RNG) |

## 2. Integração Gráfica & Preservação 11C
- **Incorporados do T4 (`<= 500` linhas/commit):** texturas 2.5D `stage/*`, cards 3D AVIF/WebP `portfolio/*`, `pixi-lifecycle.ts` (`WEBGL_lose_context` + `loadLocalPixiTexture`), `EmeraldRoulettePixi` 2.5D e `EmeraldSlotsPixi` Atlas 2.5D (`render-on-demand` + `pixi.js/unsafe-eval`), sombra D6, CoinFlip CSS 3D, anti-spoiler no replay, `PortfolioGameShell` e as 4 demos isoladas.
- **Preservado da 11C:** Home e Catálogo simplificados em 2 colunas (`>= 360px`), zero motores WebGL na Home/Catálogo, registro visual separado (`src/config/experimental-demos.ts`) sem alterar `CATALOG_V1`, e informações secundárias em modal acessível (`stage-options-modal` / `portfolio-info-modal`).
- **Correções durante QA:** contraste WCAG AA ajustado em `EmeraldModelCard` (`4.49:1 -> >= 8.5:1`) e `role="group"` em `MinesVisualDemo` (eliminando violação `aria-required-children`).

## 3. Métricas Medidas (Lighthouse + FPS + Overflow + Semgrep)

| Rota | Perf | LCP | TBT | CLS | JS Inicial | FPS Ativo | Pixi/Three |
|---|---:|---:|---:|---:|---:|---:|---|
| `/` | `100` | `1204 ms` | `30 ms` | `0` | `222.9 KB` | — | `false / false` |
| `/catalog` | `100` | `1131 ms` | `41 ms` | `0` | `222.9 KB` | — | `false / false` |
| `/simulation/roulette_eu` | `94` | `904 ms` | `291 ms` | `0.0054` | `577.6 KB` | `59.8 FPS` | Lazy WebGL |
| `/simulation/slots_3x1` | `84` | `904 ms` | `642 ms` | `0` | `584.8 KB` | `58.4 FPS` | Lazy WebGL |
| `/simulation/dice` | `100` | `904 ms` | `66 ms` | `0` | `261.7 KB` | `60.9 FPS` | `false / false` |
| `/simulation/coinflip` | `100` | `904 ms` | `58 ms` | `0` | `261.7 KB` | `60.2 FPS` | `false / false` |
| `/demos/mines` | `100` | `903 ms` | `62 ms` | `0` | `222.4 KB` | — | `false / false` |
| `/demos/wheel` | `100` | `903 ms` | `62 ms` | `0` | `222.4 KB` | `60.7 FPS` | `false / false` |
| `/demos/crash` | `100` | `903 ms` | `56 ms` | `0` | `222.4 KB` | `60.7 FPS` | `false / false` |
| `/demos/jackpot` | `100` | `903 ms` | `61 ms` | `0` | `222.4 KB` | `60.8 FPS` | `false / false` |

- **Overflow horizontal:** `0` (`320x568`..`1920x1080`).
- **Vitest:** `26/26` arquivos (`94/94` testes).
- **Playwright:** `20/20` (`unified-portfolio-11c1` `2/2` + suítes de regressão `18/18` incluindo `hardened-readonly-integration-08c1`).
- **Semgrep offline (`13` regras em `314` arquivos):** `0` findings.
- **Evidências:** `20` screenshots (`docs/integration/screenshots/11c1/`) e vídeo `docs/integration/evidence/11c1/portfolio-navigation-11c1.{webm,gif}`.
