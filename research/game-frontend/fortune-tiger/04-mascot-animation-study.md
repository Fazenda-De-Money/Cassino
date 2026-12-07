# 04 — Estudo de Animação do Mascote e Proposta Autoral para o CORE_ZERO

## 1. O que foi Efetivamente Observado vs Documentado
- **Poses distintas observadas (`OBSERVED` nas 3 imagens):**
  1. `splash` (`832x1388`): corpo inteiro saltando à frente do logotipo, olhos piscando (1 aberto, 1 fechado), boca aberta alegre, pata esquerda estendida para cima, cauda erguida, jaqueta vermelha abrindo com movimento.
  2. `idle_main` (`1080x1920`): busto posicionado atrás do aro superior da grade, sorriso largo, braço direito erguido exibindo envelope vermelho com `?`, cauda curva visível à direita.
  3. `result_win` (`599x1157`): mesma ancoragem superior, envelope trocado por placa `x10` e expressão sorridente mantida durante destaque da linha.
- **Movimentos contínuos (`DOCUMENTED` / `NOT_OBSERVED` ao vivo):** Como o acesso interativo estava indisponível (`UNAVAILABLE`), ciclos contínuos de respiração, piscadas e reações entre rodadas são classificados como `NOT_OBSERVED` em execução e `DOCUMENTED` em guias oficiais (animação idle contínua, reação ao gatilho de respin e vibração ao fechar tela `x10`).

## 2. Análise das 10 Técnicas Gráficas Possíveis (Seção 7)
> **Nota de rigor:** Sem acesso ao bundle ao vivo, **não afirmamos** qual runtime específico é usado pelo Fortune Tiger (apenas `INFERRED` / `DOCUMENTED` que a PG Soft usa fluxo skeletal 2D em Cocos Creator).

| Técnica | Adequação ao estilo observado | Custo & Portabilidade Web | Viabilidade no CORE_ZERO |
|---|---|---|---|
| **Skeletal / Bone Animation (hierarquia 2D)** | Alta (`INFERRED`: braço, cabeça, cauda e orelhas articulados sobre tronco único mantendo óculos e jaqueta rígidos) | Baixo em GPU (`1` atlas único batched); runtime próprio leve em PixiJS ou CSS | **Alta (escolhida sem runtime proprietário)** |
| **Mesh Deformation** | Alta para tecidos da jaqueta, bandeira e cauda sinuosa | Médio (vértices por frame); `PIXI.MeshPlane` nativo no Pixi v8 | **Moderada** (opcional para cauda/fita) |
| **Spritesheets (frame-by-frame)** | Baixa para idle longo (exigiria dezenas de quadros HD de `400x400`, explodindo VRAM mobile) | Alto consumo de textura/download em 4G mobile | **Evitar** para corpo inteiro; usar só em micro-ícones |
| **Rigging modular (`PIXI.Container` aninhados)** | Ótima aproximação de rig esquelético sem Spine pago | Baixíssimo (`~4–8` sprites de 1 único atlas WebP, `0` custo de licença) | **Recomendada (Padrão CORE_ZERO)** |
| **Keyframe / Tween (`rAF` + curvas CSS/JS)** | Essencial para interpolar respiração (`scaleY`), inclinação (`rotation`) e aceno | Quase zero CPU quando `ticker` roda só em transição ou 30Hz reduzido | **Recomendada** |
| **Morph targets / WebGL Canvas** | Útil apenas em 3D real (`THREE_JS_IMPLEMENTATION = FALSE` neste ciclo) | Alto custo/complexidade de shader | **Fora de escopo** |
| **CSS transforms (compositor-only)** | Excelente para fallback acessível e micro-respiração em DOM/SVG | `0` draw calls WebGL | **Recomendada para fallback e `prefers-reduced-motion`** |

## 3. Proposta Técnica — Mascote Autoral CORE_ZERO (Identidade Esmeralda Clássica)
- **Proibição absoluta:** Zero uso do tigre da PG Soft, seus óculos, jaqueta vermelha, poses idênticas ou assets externos.
- **Personagem autoral sugerido:** **Guardião / Autômato Geométrico Esmeralda** (ou **Coruja/Lince Esmeralda Estilizado em Joalheria de Latão e Cristal**, tema coerente com `corezero.` e `hero-emerald` sem violar propriedade intelectual).
- **Arquitetura de Rig Modular em `Texture Atlas` único (`<= 512x512` WebP):**
  - `torso` (pivô central): respiração senoidal sutil (`scaleY: 1.00 <-> 1.02`, período `3.6s`).
  - `head` + `eyelids` (filho do torso): micro-inclinação (`±2.2deg`) e troca de visibilidade das pálpebras a cada `4.5s`.
  - `armRight` + `tabletChip` (exibe `Esmeralda` ou regra ativa do cenário — **sem** promessa falsa `Win up to`): aceno discreto no estado `PLAYING` e aponta para o resultado em `REVEALING`/`COMPLETED`.
  - **`prefers-reduced-motion`:** congela em pose neutra nítida com `0` updates de ticker.
