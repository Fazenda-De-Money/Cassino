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
- **Testes unitários:** `vitest run` (`30` arquivos / `100` testes aprovados).
- **Estático e Build:** `tsc --noEmit`, `eslint` (`0` erros/avisos) e `next build` (`50/50` rotas).
- **E2E `guardian-lynx-14d.spec.ts` (`metrics-guardian-lynx-14d.json`):**
  - `0px` horizontal overflow em `360x800`, `390x844`, `430x932` e `1440x900`.
  - `0` violações `axe-core` WCAG 2.1 AA, `0` violações CSP, `0` erros de console/HTTP.
  - Transformação Solar verificada no runtime (`webglActive: true`, `materialGoldMix = 0.905`, `fpsAvg` entre `18.4` e `19.8`).
  - Vídeo contínuo atualizado: `research/game-lab-14d-lynx/recordings/guardian-lynx-390x844.webm` (`vp9`, `390x844`, `yuv420p` @ `12/1`, `79` frames, `6.58s`, `294939` bytes).
- **Segurança:** `semgrep --config auto --no-git-ignore` (`210` regras / `0 findings`).
- **Provas visuais:** `research/game-lab-14d-lynx/comparisons/{compare-ABC-390x844.png,compare-ABC-surge.png,states-6-grid.png}`.

## Refinamento Artístico 14D.3 (`PREMIUM ARTISTIC POLISH`)
- **Direção artística unificada:** todos os `13` arquivos de arte em `apps/player/public/art/guardian-lynx-14d/` (cenário, cabeça, tronco, braço do pergaminho, pata, transformação solar e `7` símbolos) regenerados no mesmo pipeline 3D-shaded sem colagem 2D/3D, com pálpebra unificada `0xc97b18` em `(±17, -7)` (`lynx-rig-stage.ts`).
- **Composição e espaço inferior:** ampliação da grade `3×3` (`CELL_H = 136`, `REEL_TOP_Y = 236`, `fit = 94` em `lynx-scene-draw.ts`) e compactação do plinto inferior (`h-[22.4%]` e faixa `top-[71.4%]` em `GuardianLynxExperience.tsx`), eliminando o vão vazio inferior no mobile e desktop.
- **Comparativo Antes × Depois:**
  - Snapshot backup pré-14D.3 preservado em `research/game-lab-14d-lynx/before-14d3/`.
  - Placa comparativa: `research/game-lab-14d-lynx/comparisons/before-after-14d3.png`.
  - Vídeo lado a lado: `research/game-lab-14d-lynx/recordings/before-after-14d3.webm` (`vp9`, `780x844`, `yuv420p` @ `12/1`, `9.0s`, `468175` bytes).
- **Perfil Animation Lab:** seletor `Lince 14D.3` integrado em `/mobile-shell-preview/animation-lab-14d2` (`AnimationLabProfileStage.tsx`) mantendo `obsidian-bull` intacto como padrão.
