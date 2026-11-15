# Avaliação Técnica de Game Rendering SDK — Missão 08A (Terminal 3)

Data: 2026-12-03
Repos inspecionados localmente: `phaserjs/phaser` (`v4.3.0`, `MIT`, clone local `4fe048f027f7`), `pixijs/pixijs` (`v8.23.0`, `MIT`, clone local `5e6694b9b23b`).

## 1. Critérios de Decisão (Escopo CORE_ZERO)

1. A camada de renderização deve ser **estritamente visual/apresentação** — o Game Engine (`127.0.0.1:8081`) permanece autoritativo.
2. Nenhuma animação pode alterar resultado nem simular quase-vitórias (*near-miss* proibido pela RTS 7C).
3. Acessibilidade obrigatória: leitores de tela (`aria-live`), foco por teclado, contraste AA e respeito nativo a `prefers-reduced-motion`.
4. Economia de bundle JS e memória RSS (regra Seção 5/14).

## 2. Comparativo Direto

| Critério | `phaserjs/phaser` (`v4.3.0`, MIT) | `pixijs/pixijs` (`v8.23.0`, MIT) | Presentation SDK Nativo (`SVG/DOM + CSS ease-out`) |
| --- | --- | --- | --- |
| Código-fonte analisado | `TimeStep.js`, `ScaleManager.js` | `Application.ts`, `autoDetectRenderer.ts`, `AccessibilitySystem.ts`, `GCSystem.ts` | Camada própria `apps/player/src/components/renderer/` |
| Tamanho estimado no cliente | > 1,1 MB (loop, física, cenas completas) | ~400–550 KB (WebGL/WebGPU + sprite pipeline) | **< 18 KB** (lazy loaded via `next/dynamic`) |
| Acessibilidade & DOM | Canvas opaco sem árvore DOM | Requer `AccessibilitySystem` overlay paralelo | Semântica DOM/SVG nativa, `aria-live`, zoom vetorial |
| `prefers-reduced-motion` | Requer controle manual no `TimeStep` | Requer controle manual de tickers | Nativo por CSS media query + override no store |
| Context loss WebGL | Possível (`webglcontextlost`) | Mitigável com `GCSystem` + fallback Canvas | Imune (0 dependência de contexto WebGL) |
| Benefício na Missão 08A | Negativo (bloat sem necessidade de física) | Baixo (útil apenas em jogos 2D GPU intensivos futuros) | **Máximo**: menor bundle, menor RSS, AA nativo |

## 3. Decisão Arquitetural

- **Não instalar `phaser` nem `pixijs` na Missão 08A**, pois ambos acrescentariam centenas de KB sem benefício mensurável para os 4 modelos experimentais (`dice`, `coinflip`, `roulette_eu`, `slots_3x1`).
- Adotar o contrato plugável `PresentationRendererContract` (`apps/player/src/lib/renderer/types.ts`) com POCs responsivas e acessíveis (`DiceRenderer`, `CoinFlipRenderer`, `RouletteRenderer`, `SlotsReelRenderer`) carregadas sob demanda (`next/dynamic` em `/simulation/[model]`).
- Caso futuras missões introduzam modelos 2D de alta densidade de partículas, o contrato permite acoplar `PixiJS v8` (`Application.init({ preference: 'webgpu' })` + `AccessibilitySystem`) isoladamente em rota lazy sem reescrever o BFF nem os contratos de estado.
