# Especificação da Futura Fase 3D — CORE_ZERO (Preparação Pós-08D.1)

Status: **ESPECIFICAÇÃO SOMENTE** (`THREE.js` NÃO instalado nesta etapa · `CATALOG_V1 = FROZEN` · `PRESENTATION_V1 = FROZEN`).

## 1. Estratégia de Níveis de Qualidade (`LOW / MEDIUM / HIGH`)

Detecção baseada estritamente em **capacidade observável local** sem fingerprinting invasivo (sem `WEBGL_debug_renderer_info` enviado à rede e sem identificador de modelo de GPU):

| Tier | Sinais Observáveis Locais (Sem Rede) | Comportamento Visual | Alvo de Frame |
| --- | --- | --- | --- |
| **`LOW`** | `prefers-reduced-motion: reduce`, `navigator.deviceMemory <= 2`, `hardwareConcurrency <= 4` com WebGL2 ausente ou software fallback | Renderizador SVG/DOM ou 2D leve já validado, texturas estáticas sem PBR/sombras | `30–60 FPS` estável |
| **`MEDIUM`** | WebGL2 ativo + `deviceMemory 4` ou tela DPR `<= 2`, GPU integrada/média | Geometria low-poly + material físico simplificado (`MeshStandardMaterial` sem envmap pesado), DPR limitado a `1.5` | `60 FPS` em `390x844` |
| **`HIGH`** | WebGL2 ativo sem erro de contexto + headroom de frame `< 10 ms` nos primeiros ticks + `deviceMemory >= 8` | PBR completo com reflexo procedural leve (`Lightformer`), sombras suaves sem pós-processamento pesado, DPR até `2` | `60 FPS` travado |

- **Privacidade estrita:** a escolha de tier fica restrita ao estado local do componente; proibido enviar `renderer`, `vendor`, hashes de canvas ou telemetria de GPU para APIs ou terceiros.

## 2. Modelo 3D Candidato Inicial & Comparação de Motores

1. **Candidato #1 — Dado D6 (`dice`):** geometria cúbica simples (~`1.200` triângulos com chanfros), faces procedurais/atlas único, transição imediata ao resultado canônico de `EventBook v1` (nunca calcular resultado por colisão física).
2. **Candidato #2 — Cara ou Coroa (`coinflip`):** cilindro moeda biselado (~`1.800` triângulos) mantendo o visual Esmeralda/Ouro já consolidado.
3. **Candidato #3 — Roleta Europeia (`roulette_eu`):** manter PixiJS 2D atual no curto prazo por clareza de leitura dos 37 bolsos em telas `360px`; avaliar disco 3D apenas após validação do D6.

| Critério | **Three.js (+ `@react-three/fiber` modular)** | **`@pixi/3d` sobre PixiJS v8** |
| --- | --- | --- |
| Maturidade PBR/luzes (`Lightformer`) | Alta, ecossistema consolidado e tree-shakeable | Menor documentação para materiais PBR móveis |
| Coexistência com PixiJS | Isolar em chunk dynamic import somente no palco 3D | Compartilha contexto Pixi (menor suporte v8 em mobile) |
| Decisão recomendada | **Adoção direcionada para `dice` (Fase 2)** via `next/dynamic({ ssr: false })` | Manter PixiJS v8 exclusivo nos palcos 2D (`roulette_eu`, `slots_3x1`) |

## 3. Assets Próprios, Orçamentos, Iluminação e Fallback

- **Assets próprios:** 1 arquivo `.glb` Draco opcional/non-indexed por modelo, normal maps procedurais ou texturas `KTX2/WebP` locais em `public/art/emerald/3d/` (zero CDN externo).
- **Budgets rígidos (mobile-first):**
  - Triângulos por palco ativo: `<= 8.000 tris` (`HIGH`) / `<= 3.000 tris` (`MEDIUM`); `<= 1` draw call por objeto animado.
  - Texturas em VRAM: `<= 8 MiB` totais por palco (`512x512` max em mobile `MEDIUM`, `1024x1024` em `HIGH`).
  - JavaScript inicial da Home/Catálogo: `0 B` adicionados; chunk lazy do palco 3D `<= 160 KiB` gzip.
- **Iluminação:** studio lighting procedural Esmeralda (`AmbientLight` + 2 `DirectionalLight` + IBL sintético leve via `<Lightformer>` em offscreen `<canvas>` local); proibido HDRI externo e pós-processamento `Bloom/SSAO` no mobile.
- **Fallback obrigatório:** em `webglcontextlost`, erro de shader, `reducedMotion` ou falha do chunk, reverter automaticamente para `EmeraldDiceStage` SVG em `<= 16 ms` preservando o estado `EventBook`.

## 4. CSP, Ciclo de Vida de GPU e Roteiro em Hardware Físico

- **CSP estrita (sem `'unsafe-eval'`):** empacotar `three` e extensões localmente sem `eval`/`new Function`; se `Basis/Draco` Wasm for usado futuramente, servir `.wasm` estático local e usar `wasm-unsafe-eval` isolado à rota se estritamente comprovado, jamais `'unsafe-eval'` global nem CDNs.
- **Descarte explícito de GPU no unmount:** percorrer `scene.traverse()` chamando `geometry.dispose()`, `material.dispose()`, `texture.dispose()`, `renderer.dispose()` e removendo listeners `webglcontextlost` antes de desmontar.
- **Roteiro obrigatório em hardware físico pré-produção:** testar no mínimo 1 Android intermediário (Snapdragon 6/7xx, Chrome Android, medir thermal throttling em 10 rodadas seguidas) e 1 iPhone Safari real (validar safe areas `viewport-fit=cover`, memória Safari < 150 MB e zero bloqueio de pinch-zoom).
