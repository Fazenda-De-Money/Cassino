# CORE_ZERO — Missão 05D: Arquitetura de Renderização, EventBook v1 e Métricas Reais

- **Terminal:** 4 (`core-zero-t04-player-mobile`)
- **Identidade visual:** Esmeralda Clássica (`DATA_SOURCE = SYNTHETIC_FIXTURE`, `REAL_MONEY_ENABLED = FALSE`, `LOCAL_ONLY = TRUE`)

## 1. Avaliação Técnica de Renderização (PixiJS vs Phaser, Motion, Lottie)

1. **`pixi.js` (`^8.23.0`, já instalada):** Escolhida sob demanda via `next/dynamic(..., { ssr: false })` + `await import("pixi.js")` apenas nas rotas do palco para `roulette_eu` e `slots_3x1`, reaproveitando `@/lib/renderer/pixi-lifecycle` com degradação imediata para SVG/DOM acessível quando WebGL está indisponível ou sofre `webglcontextlost`. Zero dependência nova adicionada.
2. **`phaser` (descartado):** Engine completo de jogo com loop físico e bundle pesado é excessivo para apresentações determinísticas guiadas por `EventBook v1`, aumentando tempo de carga em redes móveis e adicionando risco de simular física no frontend.
3. **`motion` (descartado):** Transições de painel, estados e microinterações usam CSS nativo (`motion-tokens.css`) combinado a `requestAnimationFrame` determinístico no controlador (`motion-tokens.ts`), entregando bundle zero e `@media (prefers-reduced-motion: reduce)` nativo.
4. **`lottie-web` (descartado):** Animações pré-baked dificultam parametrização exata por `pocket` (37 casas), `symbols` (32³ combinações) e bloqueio estrito contra edição em execução; SVG/DOM vetorial controlado por `EventBook` garante correspondência 1:1 com a fixture.
5. **Garantia Home-Bundle Zero PixiJS:** Confirmado via interceptação de rede no Playwright que `/mobile-shell-preview` carrega `pixiChunkLoaded = false`.

## 2. Compatibilidade Estrita EventBook v1 / VisualOp v1

Todas as **8 fixtures congeladas** em `core-zero-t02-game-engine/contracts/presentation-fixtures/` passam na validação fail-closed (`validateEventBookV1`):
- Sequência contígua obrigatória `seq 0..5`: `stage_prepare` → `motion_start` → `reveal_result` → `highlight_outcome` → `payout_banner` → `round_complete`.
- Checagens fail-closed: `schema_version === "event-book-v1"`, `synthetic === true`, `real_money_enabled === false`, `currency === "FCRED"`, `(stake_minor / multiplier_den) * multiplier_num === payout_minor`, `aria_live_announcement === true`, `audio_required === false`, `min_touch_target_px >= 44`, e rejeição de operações desconhecidas.

## 3. Métricas Reais Medidas (Chrome Linux Headless `:3304`, 390×844)

| Cenário / Rota | Tempo Carregamento | FPS Apresentação (`rAF`) | JS Heap Antes | JS Heap Após | Chunks JS | Recursos Ativos Pós-Unmount |
| --- | --- | --- | --- | --- | --- | --- |
| Home Catálogo (`/mobile-shell-preview`) | 794 ms | — | — | — | 0 Pixi | 0 |
| Roleta Europeia (`roulette_eu`) | 1087 ms | 46,6 FPS | 7,11 MB (`7.110.564 B`) | 11,39 MB (`11.385.096 B`) | 28 | 0 |
| Cilindros 3×1 (`slots_3x1`) | 1084 ms | 60,0 FPS | 7,03 MB (`7.028.984 B`) | 10,68 MB (`10.676.704 B`) | 28 | 0 |
| Dado D6 (`dice`) | 896 ms | 60,0 FPS | 4,35 MB (`4.353.756 B`) | 9,98 MB (`9.981.088 B`) | 14 | 0 |
| Cara ou Coroa (`coinflip`) | 898 ms | 60,0 FPS | 4,35 MB (`4.351.036 B`) | 9,60 MB (`9.600.460 B`) | 14 | 0 |

- **Principais chunks `.next/static/chunks/` (raw / gzip):** `2e8hwza7-qvw3.js` (`414.163 B` / `115.715 B`), `3davn6je5k62q.js` (`229.523 B` / `72.161 B`), `2oek618l2ivtn.js` (`166.535 B` / `46.259 B`), `0cz1d0mv5g_q7.js` (`112.594 B` / `39.473 B`).
- **Assets `public/art/emerald/` (raw / gzip):** `hero-emerald.jpg` (`609.252 B` / `598.519 B`), `model-roulette.jpg` (`688.384 B` / `677.091 B`), `model-slots.jpg` (`678.251 B` / `667.212 B`), `model-dice.jpg` (`714.111 B` / `701.666 B`), `model-coin.jpg` (`721.466 B` / `709.883 B`).
- **Entregáveis `docs/presentation-05d/`:** 26 screenshots (`1.812.171 B`), 4 `.webm` (`129K`–`263K`) e 4 `.gif` (`178K`–`988K`).
- **Viewports 0px overflow, alvos >= 44px, zoom ativo e 0 violações `axe-core` WCAG 2.1 AA (dark & light):** `320×568`, `360×800`, `390×844`, `430×932`, `768×1024`, `844×390`, `1024×768`.

## 4. Limitações Documentadas

1. No Chromium Linux headless utilizado nesta estação de QA, a inicialização WebGL caiu automaticamente para o fallback SVG acessível (`webglCanvasActive: false`), validando o caminho real de degradação sem impedir a reprodução a 46,6–60 FPS; a aceleração WebGL nativa deve ser revalidada em GPU real de smartphone/desktop.
2. Áudio sutil (`sound-cue.ts`) vem desligado por padrão via Web Audio API e pode exigir interação explícita prévia do navegador para destravar `AudioContext`, sem impacto na compreensão do resultado (`audio_required = false`).
3. Os parâmetros educacionais (`CATALOG_V1`) são validados no painel e refletem exclusivamente as 8 fixtures sintéticas congeladas até a conexão com o projetor autoritativo da missão 05A.
