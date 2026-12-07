# Guardião Lince Esmeralda (`guardian-lynx`) — Entrega Visual `3×3` + Rig 14D.2

## Resumo Executivo
- **Rota local:** `http://127.0.0.1:3304/mobile-shell-preview/game-lab-13d2/guardian-lynx` (`HTTP 200`, `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`).
- **Referência estrutural:** `research/game-documentation/pgsoft/fortune-tiger/raw-pages/page-{5,6,7,8}.png` (grade simétrica `3×3`, 5 linhas, guardião posicionado no topo sob beiral curvo verde-jade, placa limpa abaixo dos tambores e botão circular centralizado no plinto inferior).
- **Licenciamento e IP:** Todos os assets da PG Soft são `LICENSE_BLOCKED`. Toda a arte em `apps/player/public/art/guardian-lynx-14d/` é 100% original CORE_ZERO (derivada da escultura 3D local `mascot-lynx-emerald.jpg` + estúdio de sombreamento 3D local `@2x/@3x` com downsizing Lanczos, zero cópias proprietárias e zero emojis).

## Arquitetura Entregue (Distinta de `obsidian-bull-13d3`)
1. **Motor `3×3` e 5 Linhas (`apps/player/src/lib/guardian-lynx-14d/symbols.ts`):**
   - 7 símbolos ilustrados originais (`wild_lynx`, `imperial_ingot`, `jade_scepter`, `emerald_pouch`, `crimson_scroll`, `temple_bells`, `citrus_orb`) mapeados deterministicamente a partir do `EventBookV1` congelado (`@core-zero/consumer-lab@0.2.0`).
   - 5 linhas exatas (`[1,1,1]`, `[0,0,0]`, `[2,2,2]`, `[0,1,2]`, `[2,1,0]`) com suporte ao halo dourado de grade cheia (`fullGridSurge`).
2. **Rig Articulado 14D.2 no Topo (`apps/player/src/components/guardian-lynx-14d/GuardianLynxPixiCanvas.tsx` + `lynx-rig-stage.ts`):**
   - Reaproveita `evaluateCharacterFrame` de `@/lib/animation-lab-14d2/character-rig` com progressão normalizada a 60fps.
   - Hierarquia 2D: `torsoGroup` (`lynx-torso`), `headGroup` (`lynx-head` + pupilas móveis + pálpebras `#1b2421`), `armScrollPivot` (`lynx-arm-scroll` acenando o pergaminho), `armPawPivot` (`lynx-arm-paw`), nuvens em parallax, estandartes `PIXI.MeshPlane` e revelação progressiva por máscara vertical para `lynx-transformed-solar` na vitória.
   - Compatível com CSP estrita (`pixi.js/unsafe-eval` + `loadLocalPixiTexture`).
3. **Acessibilidade e Overlay Neutro:**
   - Fallback SVG acessível (`GuardianLynxSvgStage.tsx`), modal guia de 7 símbolos + 5 linhas (`GuardianLynxInfoModal.tsx`) e integração do `NeutralResultOverlay` (`animation-lab-14d2`) sem Big/Mega Win nem autoplay.

## Evidências e Métricas Verificadas
- **Testes unitários:** `vitest run` (`29` arquivos / `98` testes aprovados).
- **Estático e Build:** `tsc --noEmit`, `eslint` (`0` erros/avisos) e `next build` (`50/50` rotas).
- **E2E `guardian-lynx-14d.spec.ts`:**
  - `0px` horizontal overflow em `360x800`, `390x844`, `430x932` e `1440x900`.
  - `0` violações `axe-core` WCAG 2.1 AA, `0` violações CSP, `0` erros de console/HTTP.
  - Transformação Solar verificada no runtime (`materialGoldMix = 0.968`) e por pixel-diff (`62.07%` na banda superior do rig entre repouso e vitória solar; `31.65%` entre repouso e giro).
  - Vídeo contínuo gravado: `research/game-lab-14d-lynx/recordings/guardian-lynx-390x844.webm` (`vp9`, `390x844`, `yuv420p`, `9s`, `391.3 KB`).
- **Segurança:** `semgrep --config auto --no-git-ignore` (`210` regras / `7` arquivos / `0 findings`).
- **Provas visuais:** `research/game-lab-14d-lynx/comparisons/{compare-ABC-390x844.png,compare-ABC-surge.png,states-6-grid.png}`.
