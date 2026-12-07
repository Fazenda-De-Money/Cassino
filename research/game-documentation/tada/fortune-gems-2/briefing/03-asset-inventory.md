# Inventário de Assets — Fortune Gems 2 (TaDa Gaming)

Levantamento integral a partir do Game Sheet (`page-1.png`, `900 x 1300 px`). Dimensões individuais em pixels dos sprites e especificações de áudio não constam na fonte oficial `[NÃO DOCUMENTADO]`.

## 1. Símbolos, Tokens e Mecânica Especial

| Asset / ID Visual | Tipo | Descrição Visual Observada | Origem |
|---|---|---|---|
| `token-multiplier-5x` | Multiplicador (4º cilindro) | Disco circular azul e dourado com numeral `5x` no topo do `WIN MULTIPLIER` | `[DOCUMENTADO — p. 1]` |
| `token-multiplier-10x` | Multiplicador (recorte) | Disco roxo com pétalas de lótus estilizadas, aro dourado e `10x` inclinado | `[DOCUMENTADO — p. 1]` |
| `token-multiplier-15x` | Multiplicador (4º cilindro/recorte) | Disco vermelho-rubi com pétalas de lótus, aro dourado e `15x` em amarelo | `[DOCUMENTADO — p. 1]` |
| `scatter-wheel-green` | Scatter `WHEEL` (verde) | Emblema dourado com núcleo verde em V, esfera dourada central e rótulo `WHEEL` | `[DOCUMENTADO — p. 1]` |
| `scatter-wheel-red` | Scatter `WHEEL` (vermelho) | Emblema dourado ornamentado com núcleo vermelho, esfera central e rótulo `WHEEL` | `[DOCUMENTADO — p. 1]` |
| `lucky-wheel-disc` | Roda de prêmios | Disco segmentado com cabeça dourada no cubo central, valores (`5,000K`, `80K`, `20,000`, `50`, `1,500`) e anel externo (`2X`, `5X`, `10X`, `15X`) | `[DOCUMENTADO — p. 1]` |
| `sym-royal-k` / `sym-royal-j` | Cartas reais (baixos) | Letras metálicas estilizadas `K` e `J` observadas nas células da grade `3x3` | `[DOCUMENTADO — p. 1]` |
| `sym-gems-set` | Gemas coloridas | Gemas vermelhas, azuis, verdes/amarelas visíveis nos thumbnails do `3x3` | `[DOCUMENTADO — p. 1]` |
| `sym-wild-and-others` | Wild e restante do paytable | Elenco completo de símbolos regulares/especiais além de `K`/`J`/gemas/WHEEL | `[NÃO DOCUMENTADO]` |

## 2. Personagem, Cenário e Elementos de Interface

| Asset | Função | Descrição Visual Observada | Origem |
|---|---|---|---|
| `char-garuda-gold` | Estátua/mascote dourado | Garuda alado dourado com asas abertas à esquerda inferior da Lucky Wheel | `[DOCUMENTADO — p. 1]` |
| `logo-fortune-gems-2` | Logotipo oficial | Tipografia dourada + gemas verde/azul + `2` vermelho com contorno ouro | `[DOCUMENTADO — p. 1]` |
| `logo-tada-gaming` | Marca do provedor | Ícone laranja de mão com três raios + `TaDa GAMING` | `[DOCUMENTADO — p. 1]` |
| `bg-khmer-temple` | Cenário principal | Templo antigo com torres douradas ao pôr do sol e árvores laterais | `[DOCUMENTADO — p. 1]` |
| `frame-3plus1-temple` | Moldura dos cilindros | Pilares esculpidos dourados + cabeçalho `WIN MULTIPLIER` acima do 4º cilindro | `[DOCUMENTADO — p. 1]` |
| `vfx-center-glow` | Flash de vitória | Clarão solar radial dourado sobre o centro da grade `3x3` (thumbnail 1) | `[DOCUMENTADO — p. 1]` |
| `icon-volatility-chili` | Ícone de ficha técnica | Conjunto de 4 pimentas vermelhas ilustrando `Volatility: MED` | `[DOCUMENTADO — p. 1]` |
| `ui-hud-controls` | Controles e botões in-game | Botões Spin, Bet, Autoplay, Turbo, Balance, Win e Som | `[NÃO DOCUMENTADO]` |
| `ui-modals-paytable` | Modais de Regras / Paytable | Telas de ajuda, histórico e tabela de pagamentos completa | `[NÃO DOCUMENTADO]` |
| `audio-sfx-pack` | Trilha sonora e efeitos | Especificação de áudio não inclusa no PDF | `[NÃO DOCUMENTADO]` |

## 3. Notas para Produção em `CORE_ZERO`

- **Qualidade de referência dos recortes:** Os tokens `10x`, `15x` e os dois símbolos `WHEEL` aparecem em escala ampliada na metade inferior direita de `page-1.png`, permitindo observar proporção de aro, chanfros e espessura tipográfica `[DOCUMENTADO — p. 1]`.
- **Lacunas funcionais:** Valores possíveis completos do 4º cilindro (ex.: `1x`, `2x`, `3x`) e regras exatas de diferença entre `WHEEL` verde e `WHEEL` vermelho não estão descritos na ficha `[NÃO DOCUMENTADO]`.
- **Restrição de reutilização:** Todos os sprites finais do protótipo `CORE_ZERO` devem ser criados de forma original (SVG/Canvas), sem recorte ou cópia dos assets do PDF `[INFERIDO]`.
