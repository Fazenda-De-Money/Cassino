# 13 — Proveniência de Assets e Conformidade Legal

**Política:** `PROPRIETARY_CODE_REUSE = FALSE` · **Status comercial:** ZERO código, imagem, áudio, fonte ou runtime comercial da PG Soft incorporado ao repositório ou bundle do CORE_ZERO.

## 1. Classificação de Proveniência dos Materiais desta Pesquisa

| Material / Diretório | Origem / Proveniência | Armazenamento no Repo | Uso Permitido |
|---|---|---|---|
| **3 imagens fornecidas pelo operador** (`uploaded_media_{0,1,2}_1796608607384.jpg`) | Capturas de referência do Fortune Tiger enviadas na sessão | **NÃO copiadas** para o repositório git (lidas somente em runtime para gerar `reference-measurements.json`) | Estudo de proporções, paleta e contraste WCAG |
| `screenshots/layer-map-wireframe.png` | Gerado 100% geometricamente via script Python/PIL | Commitado em `research/game-frontend/fortune-tiger/` | Diagrama comparativo autoral sem pixels de terceiros |
| `screenshots/corezero-slots-*.png`, `recordings/*.webm`, `keyframes/*.png`, `storyboards/*.png` | Capturados ao vivo do próprio frontend CORE_ZERO (`http://127.0.0.1:3304`) via Playwright + CDP + FFmpeg | Commitado em `research/game-frontend/fortune-tiger/` | Evidência técnica reproduzível e comparação antes/depois |
| **Artefatos futuros (Roadmaps)** (`slot-mascot-atlas.webp`, `slot-bezel-25d.webp`, `symbols-v2-atlas.webp`) | A serem criados do zero (SVG próprio + render/ilustração original Esmeralda Clássica) | Futuras PRs em `apps/player/public/art/emerald/` | 100% autorais sem semelhança confundível com o tigre PG Soft |

## 2. Dependências e Licenças Verificadas
- **Permitidas em runtime Web:** `PixiJS 8.23.0` (já instalada, `MIT`), `lucide-react` (`ISC`, já instalada), Web Audio API nativa (`createNeutralSoundCue`), `requestAnimationFrame` nativo.
- **Permitidas apenas em dev/CI:** `playwright` (`Apache-2.0`), `ffmpeg` (uso local de build/análise), `pixelmatch` (`ISC`).
- **`LICENSE_BLOCKED`:** `EsotericSoftware/spine-runtimes` (rejeitado; substituído por rig modular nativo em `PIXI.Container`).
