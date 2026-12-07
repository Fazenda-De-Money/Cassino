# 02 — Composição de Cena: Mahjong Ways 2 (`pgsoft/mahjong-ways-2`)

## 1. Geometria da Grade e Regras Visuais
- **Estrutura de rolos**: `5 cilindros` em matriz assimétrica **`4-5-5-5-4`** — `4` linhas nos cilindros `1` e `5`, e `5` linhas (`+1` linha adicional) nos cilindros `2, 3 e 4`, totalizando `23` posições visíveis `[DOCUMENTADO — pp. 4, 5]`.
- **Cálculo de combinações**: `2000 ways` (`4 × 5 × 5 × 5 × 4`, `base bet 20`), pagando da esquerda para a direita em cilindros adjacentes `[DOCUMENTADO — pp. 4, 9]`.
- **Cilindros especiais**: `Gold Plated Symbols` ocorrem apenas nos cilindros `2, 3 e 4` no Main Game; nos **Free Spins**, todos os símbolos do cilindro `3` (exceto Wild e Scatter) aparecem garantidamente em ouro (`Gold Plated`) `[DOCUMENTADO — pp. 3, 5, 6, 8]`.

## 2. Diagrama ASCII da Cena (Main Game & Free Spins — Portrait `19.5:9`)
```text
+--------------------------------------------------+  0%
| Mahjong Ways 2     [ 2000 WAYS ]        10:03:10 |  <- Micro-header + placa Ways
| (Pérola)  [ x1 ]  [ x2 ]  [ x3 ]  [ x5 ] (Pérola)|  <- Multiplicadores + dragões
+---------+--------+--------+--------+-------------+     (em FS: x2 x4 x6 x10)
|         | [Tile] | [Tile] | [Tile] |             |  <- Linha extra nos rolos 2,3,4
| [Tile]  | [Gold] | [Gold*]| [Tile] |   [Tile]    |
| [Tile]  | [Tile] | [Gold*]| [Gold] |   [Tile]    |  <- Grade 4-5-5-5-4 (23 células)
| [Tile]  | [Tile] | [Gold*]| [Tile] |   [Tile]    |     * Em Free Spins, todo o R3
| [Tile]  | [Tile] | [Gold*]| [Tile] |   [Tile]    |       (exceto Wild/Scatter) é Gold
|         | [Tile] | [Gold*]| [Tile] |             |
+---------+--------+--------+--------+-------------+
| <Dragão>  [ WIN 285.00 / TOTAL WIN ]    <Dragão> |  <- Banner flanqueado por dragões
+--------------------------------------------------+
| [Wallet €315,230] | [Bet €50.00] | [Win €740.00] |  <- Barra HUD (marrom Base / verde FS)
+--------------------------------------------------+
| (Turbo)    (-)    (( SPIN Jade ))    (+)   (Auto)|  <- Deck Base + [=]
|  (Em FS:       REMAINING FREE SPIN : [ 24 ]     )|     Deck FS em esmeralda/turquesa
+--------------------------------------------------+ 100%
```
*(Reconstrução direta das imagens das `[DOCUMENTADO — pp. 3, 5, 6, 7, 8]`; proporções verticais `[INFERIDO]`.)*

## 3. Tabela de Camadas Z (Ordem de Empilhamento)
| Z-Index | Camada | Conteúdo e Comportamento | Origem |
|---:|---|---|---|
| `0` | Fundo / Palco | Fundo coral/terracota (Base) ou esmeralda/turquesa com padrões orientais (Free Spins) | `[DOCUMENTADO — pp. 3, 5, 8]` |
| `1` | Moldura Assimétrica & Dragões | Contorno dourado escalonado (`4-5-5-5-4`), dragões em relevo nos 4 cantos e pérolas superiores | `[DOCUMENTADO — pp. 5, 6, 8]` |
| `2` | Barra de Multiplicadores | Faixa superior (`x1 x2 x3 x5` / `x2 x4 x6 x10`) com brilho ativo no multiplicador corrente | `[DOCUMENTADO — pp. 3, 7, 8]` |
| `3` | Peças de Mahjong | 9 peças regulares em marfim + variantes *Gold Plated* (rolos `2..4`; rolo `3` completo em FS) + `WILD` + `Scatter` (`胡`) | `[DOCUMENTADO — pp. 3, 6, 9]` |
| `4` | Efeitos de Vitória / Cascata | Escurecimento das peças inativas, aura brilhante dourada nas combinações e partículas na conversão em `WILD` | `[DOCUMENTADO — pp. 6, 7, 8]` |
| `5` | Faixa Banner Inferior | Placa entre dragões com mensagens promocionais ou `WIN` / `TOTAL WIN` | `[DOCUMENTADO — pp. 5, 6, 8]` |
| `6` | HUD Permanente | Barra de carteira/aposta/ganho e deck (`TURBO`, `-`, `SPIN`, `+`, `AUTO`, `=`) ou `REMAINING FREE SPIN` | `[DOCUMENTADO — pp. 3, 5, 8, 10]` |
| `7` | Overlays Modais | Splash, `FREE SPINS WON 10` (dragão dourado), retrigger `12 FREE SPINS WON`, `SUPER MEGA WIN 22,180.00` | `[DOCUMENTADO — pp. 3, 5, 8]` |

## 4. Transições de Estado da Cena
- **Main Game (`pp. 5, 6, 7`)**: Fundo coral/marrom quente, barra `x1 x2 x3 x5` e peças *Gold Plated* probabilísticas nos cilindros `2..4`.
- **Free Spins (`pp. 3, 8`)**: Fundo transiciona para verde-esmeralda/turquesa, barra dobra para `x2 x4 x6 x10`, cilindro `3` fica totalmente dourado e deck exibe `REMAINING FREE SPIN : N` (ex.: `18`, `24`, `31`, `34`, `36`).
- **Celebração (`p. 8`, dir.)**: `SUPER MEGA WIN 22,180.00` sobre peças voadoras e moedas com escurecimento do palco atrás.
