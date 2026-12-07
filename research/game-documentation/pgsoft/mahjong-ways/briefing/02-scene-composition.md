# 02 — Composição de Cena: Mahjong Ways (`pgsoft/mahjong-ways`)

## 1. Geometria da Grade e Regras Visuais
- **Estrutura de rolos**: `5 cilindros × 4 linhas` simétricos (grade retangular fixa de `20` células `1x1`) `[DOCUMENTADO — p. 4]`.
- **Cálculo de combinações**: `1024 ways` fixos (`4^5`, `base bet 20`), pagando da esquerda para a direita em cilindros adjacentes `[DOCUMENTADO — pp. 4, 9]`.
- **Restrição espacial de símbolos especiais**: `Gold Plated Symbols` surgem exclusivamente nos cilindros centrais `2, 3 e 4` `[DOCUMENTADO — pp. 5, 6, 9]`.

## 2. Diagrama ASCII da Cena (Main Game & Free Spins — Portrait `19.5:9`)
```text
+--------------------------------------------------+  0%
| [Mahjong Ways]     [ 1024 WAYS ]                 |  <- Placa de madeira vermelha
|        [ x1 ]   [ x2 ]   [ x3 ]   [ x5 ]         |  <- Barra fixa de multiplicadores
+---------+--------+--------+--------+-------------+     (em FS: x2 x4 x6 x10)
|  R1(4)  | R2(4)* | R3(4)* | R4(4)* |   R5(4)     |
| [Tile]  | [Tile] | [Tile] | [Tile] |  [Tile]     |  <- Grade uniforme 5x4 (20 células)
| [Tile]  | [Gold] | [Tile] | [Gold] |  [Tile]     |     * R2..R4 podem conter peças
| [Tile]  | [Tile] | [Gold] | [Tile] |  [Tile]     |       Gold Plated (face dourada)
| [Tile]  | [Tile] | [Tile] | [Tile] |  [Tile]     |       que viram Wild após vitória
+---------+------+--+-------+--------+-------------+
|  <<  WIN UP TO X10 MULTIPLIER IN... / WIN 50.00>>|  <- Faixa banner + cantoneiras ouro
+--------------------------------------------------+
| [Wallet €107,861] | [Bet €50.00] | [Win €0.00]   |  <- Barra informativa HUD (3 colunas)
+--------------------------------------------------+
| (Turbo)    (-)    (( SPIN Jade ))    (+)   (Auto)|  <- Deck em madeira escura + [=]
|  (Em FS:       REMAINING FREE SPIN : [ 11 ]     )|     (no bônus substitui controles)
+--------------------------------------------------+ 100%
```
*(Reconstrução fiel às capturas das `[DOCUMENTADO — pp. 3, 5, 6, 7, 8]`; proporções verticais `[INFERIDO]`.)*

## 3. Tabela de Camadas Z (Ordem de Empilhamento)
| Z-Index | Camada | Conteúdo e Comportamento | Origem |
|---:|---|---|---|
| `0` | Fundo / Mesa | Madeira escura texturizada com moedas douradas gravadas nas laterais inferiores | `[DOCUMENTADO — pp. 5, 6, 7]` |
| `1` | Moldura & Cabeçalho | Cabeçalho laqueado vermelho + borda externa com cantoneiras chinesas douradas; fundo das colunas atrás das peças | `[DOCUMENTADO — pp. 3, 5, 6]` |
| `2` | Barra de Multiplicadores | Faixa fixa superior (`x1 x2 x3 x5` ou `x2 x4 x6 x10`) com destaque luminoso no degrau ativo | `[DOCUMENTADO — pp. 3, 7, 8]` |
| `3` | Peças de Mahjong | 8 peças regulares em marfim + variantes *Gold Plated* (cilindros `2..4`) + `WILD` + `Scatter` (`胡`) | `[DOCUMENTADO — pp. 5, 6, 9]` |
| `4` | Efeitos de Vitória / Transformação | Escurecimento das peças não vencedoras, brilho/explosão nas vencedoras e partículas douradas na conversão em `WILD` | `[DOCUMENTADO — pp. 6, 7]` |
| `5` | Faixa de Status / Ganho | Banner inferior da grade (`GET WILD WITH GOLD PLATED...`, `WIN 50.00`, `WIN 1,000.00` em faixa verde-ouro) | `[DOCUMENTADO — pp. 5, 6, 7]` |
| `6` | HUD Permanente | Barra de saldo/aposta/ganho e deck (`TURBO`, `-`, `SPIN` jade, `+`, `AUTO`, `=`) ou contador `REMAINING FREE SPIN` | `[DOCUMENTADO — pp. 3, 7, 8, 10]` |
| `7` | Overlays Modais | Splash screen, intro `FREE SPINS WON 12`, celebração `SUPER MEGA WIN 3,120.00`, tela final `TOTAL WIN 9,175.00` + `COLLECT` | `[DOCUMENTADO — pp. 3, 5, 8]` |

## 4. Transições de Estado da Cena
- **Main Game (`pp. 3, 5, 6, 7`)**: Barra superior exibe `x1 x2 x3 x5`; deck inferior exibe controles completos com botão `SPIN` em jade verde.
- **Free Spins (`pp. 3, 8`)**: Barra superior dobra para `x2 x4 x6 x10`; deck inferior oculta botões de giro/aposta e exibe `REMAINING FREE SPIN : N` (ex.: `11`, `40`, `23`).
- **Resumo Final (`p. 8`, dir.)**: Tela cheia dourada com peças e moedas empilhadas, texto `TOTAL WIN 9,175.00` e botão vermelho-ouro `COLLECT`.
