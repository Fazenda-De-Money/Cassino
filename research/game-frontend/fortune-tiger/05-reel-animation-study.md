# 05 — Estudo da Animação dos Cilindros e Arquitetura de Rolagem

## 1. Anatomia Observada da Grade e Símbolos (`OBSERVED`)
- **Grade 3×3 (`idle_main`):** `85.6%` da largura da tela (`7.2%` a `92.8%`), `45.5%` da altura (`22.0%` a `67.5%`). Divisórias verticais douradas finas em `35.7%` e `64.3%`.
- **Sinalização de linhas (`4, 2, 1, 3, 5`):** Números alinhados nas colunas vermelhas laterais (`x ~2.4%` e `97.6%`), evitando poluir os cilindros em repouso.
- **Contraste figura/fundo:** Fundo bege/pergaminho `#979567` dentro dos cilindros garante que laranjas, envelopes vermelhos, jade verde e lingotes dourados se destaquem imediatamente.
- **Destaque de resultado (`result_win`):** As células não pertencentes à combinação recebem redução de brilho (dimming ~`40%`), enquanto as células vencedoras recebem auréola circular dourada + conector luminoso ligando a payline, mantendo o símbolo 100% legível por cima do brilho.

## 2. Dinâmica de Movimento (`DOCUMENTED` vs `OBSERVED` no CORE_ZERO)
- **Fortune Tiger (`DOCUMENTED` / `NOT_OBSERVED` em vídeo):** Rolagem vertical de cima para baixo dentro de área clipada; aceleração rápida, loop em velocidade constante com possível blur direcional vertical (`INFERRED`), desaceleração com pequeno overshoot elástico (`bounce back`) sequencial da esquerda para a direita.
- **CORE_ZERO atual (`/portfolio/slots`, `OBSERVED` em `keyframes/frame_01..08.png`):**
  - 3 rolos independentes em atlas único `576x512` (`slots-atlas-25d.webp`), `1` única textura + `1` `PIXI.Graphics` de máscara compartilhada, `4` sprites reaproveitados por coluna (`0` alocações durante o giro).
  - Parada sequencial da esquerda para direita observada nos `frame_05..07`, com realce de borda verde esmeralda nos 3 rolos ao encerrar (`COMPLETED`), mantendo `idleDraws = 0` após a parada.

## 3. Como Reproduzir Rolagem Contínua Limpa (`Clean-Room`)

| Camada / Mecanismo | Implementação em PixiJS v8 (WebGL2) | Fallback Acessível (SVG / CSS / WAAPI) |
|---|---|---|
| **Atlas único** | `loadLocalPixiTexture()` carregando 1 WebP com os símbolos + sombra cilíndrica pre-baked | Sprites SVG inline leves ou cards DOM com alto contraste |
| **Janela & Recorte** | `reelsContainer.mask = maskRect` desenhado 1x no resize (3 colunas isoladas) | Container CSS `overflow: hidden` com altura fixa de 1 ou 3 linhas |
| **Rolagem Contínua** | Deslocamento `offsetY = speed * progress` módulo `stripHeight` em `4` sprites reciclados por rolo | `Element.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-...)' }])` (WAAPI GPU) ou snap instantâneo se `reducedMotion` |
| **Blur & Profundidade** | Em vez de `BlurFilter` caro por frame em GPU mobile, usar **sprite vertical pré-borrado no mesmo atlas** ou leve esticamento `scaleY: 1.06` em velocidade máxima + gradiente escuro nas bordas superior/inferior do tambor | Gradiente linear CSS fixo topo/base simulando curvatura de tambor |
| **Desaceleração & Snapping** | Curva `easeOutBack` sutil (`overshoot ~4–6px`) nos últimos `180ms` sincronizada com o índice fixo do `EventBook V1` | Sem overshoot em `reducedMotion`; transição direta para estado final |
| **Destaque de Estado Final** | Layer overlay esmaecendo células não-vencedoras (`alpha: 0.45`) + aro esmeralda `#16b364` / ouro `#e5b54d` | Borda sólida `2px` + badge textual claro no resultado |

**Invariante:** Toda parada, combinação e multiplicador educacional vêm exclusivamente do `EventBook V1` / fixture sintética local, nunca de tabela oculta ou RNG cliente.
