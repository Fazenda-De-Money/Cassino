# Composição de Cena — Fortune Gems 2 (TaDa Gaming)

- **Geometria da grade:** `3 cilindros × 3 linhas` principais (`3x3`) + **4º cilindro especial à direita** (`WIN MULTIPLIER`, 3 posições visíveis empilhadas: esquema **3+1**) `[DOCUMENTADO — p. 1]`.
- **Resolução nativa de gameplay:** Não especificada isoladamente no PDF; apenas dois thumbnails proporcionais no quadrante direito do banner horizontal `[NÃO DOCUMENTADO]`.

## 1. Diagrama de Composição (Game Sheet & Thumbnails In-Game)

```text
+-----------------------------------------------------------------------+
|  GAME SHEET (preto bold)                       [TaDa GAMING] (laranja)|
+-----------------------------------------------------------------------+
|  [FORTUNE GEMS 2]                         +-----------------------+---+
|                                           | [Gema][Gema][Gema]    |5x |
|  "Here comes the Fortune Gems 2..."       | [ K  ][*FLASH*][Gema] |WHL|
|  "Retaining the original 3x3 easy         | [Gema][ J  ][Gema]    |15x|
|   gameplay, there is a chance to          +-----------------------+---+
|   trigger the Lucky Wheel..."             +-----------------------+---+
|                                           | (( LUCKY WHEEL ))     |WHL|
|  (Fundo: Templo Khmer ao pôr do sol)      |   sobreposta ao 3x3   |WHL|
|                                           |   durante gatilho     |15x|
|                                           +-----------------------+---+
+-------------------------------------------+---------------------------+
| Total RTP %: 97.00% | Max payout: 10,000x |      [15x] (vermelho)     |
| Volatility: MED [4 pimentas]              | [10x]   (( LUCKY ))       |
| Hit frequency: 12.50% | HTML5             |         (( WHEEL )) [WHL] |
| Min 0.1 EUR | Default 0.1 | Max 100 EUR   | [Garuda]         [WHL]    |
+-------------------------------------------+---------------------------+
```

*Observação visual: nos dois thumbnails à direita do banner, a grade `3x3` e o 4º cilindro `WIN MULTIPLIER` compartilham moldura arquitetônica dourada contínua dividida por pilar vertical; a barra de botões do player não aparece nos thumbnails `[DOCUMENTADO — p. 1]`.*

## 2. Camadas Z (Z-Index) da Cena In-Game

| Camada (Z) | Elemento | Descrição Observada | Origem |
|---|---|---|---|
| `Z0` | Cenário de fundo | Templo antigo com torres douradas, céu ao pôr do sol e folhagem lateral | `[DOCUMENTADO — p. 1]` |
| `Z1` | Fundo dos cilindros | Superfície escura/ornamentada por trás das células `3x3` e do 4º cilindro | `[INFERIDO]` |
| `Z2` | Símbolos `3x3` | Gemas coloridas e cartas estilizadas (`K`, `J`) em 3 colunas × 3 linhas | `[DOCUMENTADO — p. 1]` |
| `Z3` | 4º Cilindro (`WIN MULTIPLIER`) | Coluna direita com tokens `5x`, `15x` e símbolos `WHEEL` verde/vermelho | `[DOCUMENTADO — p. 1]` |
| `Z4` | Moldura arquitetônica | Pilares laterais, divisória vertical `3|1` e placa superior `WIN MULTIPLIER` | `[DOCUMENTADO — p. 1]` |
| `Z5` | VFX / Overlay Lucky Wheel | Flash radial dourado no centro do `3x3` (thumb 1) ou Lucky Wheel sobreposta à esquerda da grade (thumb 2) | `[DOCUMENTADO — p. 1]` |
| `Z6` | HUD / Controles do jogador | Barra de aposta, Spin, Saldo, Autoplay, Turbo e Configurações | `[NÃO DOCUMENTADO]` |

## 3. Posição do Personagem e Foco de Leitura

- **Personagem no stage:** O Garuda dourado alado é exibido apenas no recorte promocional inferior esquerdo junto à Lucky Wheel `[DOCUMENTADO — p. 1]`; não é possível confirmar pela ficha se ele permanece fixo no palco base ou aparece somente durante a apresentação da roda `[NÃO DOCUMENTADO]`.
- **Fluxo de leitura visual `3+1`:** O jogador lê primeiro a combinação na grade `3x3` e imediatamente desloca o olhar para a linha central do 4º cilindro (`WIN MULTIPLIER`) à direita para conferir o multiplicador (`5x`/`10x`/`15x`) ou o gatilho `WHEEL` `[INFERIDO]`.
- **Sobreposição da Lucky Wheel:** No segundo thumbnail, a roda ocupa o centro-esquerdo sobre o `3x3` enquanto o 4º cilindro permanece visível à direita com `WHEEL` (verde), `WHEEL` (vermelho) e `15x`, preservando contexto da rodada `[DOCUMENTADO — p. 1]`.

## 4. Critérios de Consistência Estrutural

- **Não confundir com grade 3x3 pura:** O 4º cilindro é parte integrante e permanente da moldura do jogo nos dois thumbnails, devendo ocupar coluna própria dedicada ao lado direito da grade `3x3` `[DOCUMENTADO — p. 1]`.
- **Legibilidade da plaqueta `WIN MULTIPLIER`:** O cabeçalho dourado acima da 4ª coluna identifica sua função mecânica mesmo sem abertura de modal de ajuda `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
