# 03 — Inventário de Assets: Mahjong Ways 2 (`pgsoft/mahjong-ways-2`)

## 1. Símbolos de Jogo (`[DOCUMENTADO — pp. 5, 6, 9]`)
| ID / Nome | Aparência Visual | Regras Especiais | Pagamento (3 / 4 / 5) | Origem |
|---|---|---|---|---|
| `Scatter` (Caractere `胡`) | Ideograma vermelho `胡` com halo de fogo | 3+ em qualquer posição ativam `10` Free Spins (`+2` por Scatter extra) | Gatilho de bônus | `[DOCUMENTADO — pp. 3, 8, 9]` |
| `Wild` (Lingote *Sycee* + `WILD`) | Lingote dourado com texto `WILD` em ouro | Substitui todos exceto Scatter; gerado por conversão *Gold Plated* | Sem pagamento direto | `[DOCUMENTADO — pp. 5, 6, 9]` |
| `Green Dragon` (`發` / *Fa*) | Peça branca com ideograma verde `發` | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `10 / 25 / 50` | `[DOCUMENTADO — pp. 6, 9]` |
| `Red Dragon` (`中` / *Zhong*) | Peça branca com ideograma vermelho `中` | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `8 / 20 / 40` | `[DOCUMENTADO — pp. 6, 9]` |
| `White Dragon` (`白板`) | Peça branca com moldura ornamental azul/roxa | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `6 / 15 / 30` | `[DOCUMENTADO — pp. 6, 9]` |
| `8 of Characters` (`八萬`) | Peça branca com `八` azul e `萬` vermelho | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `5 / 10 / 15` | `[DOCUMENTADO — pp. 6, 9]` |
| `5 Dots` (`5 Círculos`) | Peça branca com 4 círculos verdes e 1 vermelho | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `3 / 5 / 12` | `[DOCUMENTADO — pp. 6, 9]` |
| `5 Bamboo` (`5 Bambus`) | Peça branca com 4 bambus verdes e 1 vermelho | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `3 / 5 / 12` | `[DOCUMENTADO — pp. 6, 9]` |
| `3 Dots` (`3 Círculos`) *(novo)* | Peça branca com 2 círculos verdes e 1 vermelho | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `2 / 4 / 10` | `[DOCUMENTADO — pp. 6, 9]` |
| `2 Dots` (`2 Círculos`) | Peça branca com 2 círculos azul-esverdeados | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `1 / 3 / 6` | `[DOCUMENTADO — pp. 6, 9]` |
| `2 Bamboo` (`2 Bambus`) | Peça branca com 2 bambus verdes verticais | Pode ser *Gold Plated* nos rolos `2, 3, 4` | `1 / 3 / 6` | `[DOCUMENTADO — pp. 6, 9]` |

## 2. Variantes de Estado e Ornamentação Temática
- **Versão Padrão vs. *Gold Plated***: Peças normais com face branca/marfim e dorso verde; *Gold Plated* com face dourada brilhante nos rolos `2, 3, 4` (e obrigatória em todo o rolo `3` durante Free Spins) `[DOCUMENTADO — pp. 3, 6, 8]`.
- **Dragão Dourado (Asset de Cenário)**: Ilustração completa na Cover/Splash/Free Spins Won e relevos ornamentais nos 4 cantos da moldura de jogo (com pérolas no topo) `[DOCUMENTADO — pp. 1, 3, 5, 8]`.
- **Estado Vencedor vs. Inativo**: Peças participantes brilham em ouro/branco; peças inativas escurecem em sombra profunda `[DOCUMENTADO — pp. 6, 7]`.

## 3. Assets de UI, Modais e Controles (`[DOCUMENTADO — pp. 3, 5, 8, 10]`)
- **Micro-barra superior**: Nome `Mahjong Ways 2` à esquerda e relógio do sistema (`10:03:10` / `10:03:43`) à direita sobre faixa translúcida `[DOCUMENTADO — pp. 5, 6, 8]`.
- **Modais**: Tela `FREE SPINS WON 10` (`START`), overlay de retrigger `12 FREE SPINS WON`, celebração `SUPER MEGA WIN 22,180.00` `[DOCUMENTADO — pp. 3, 8]`.
- **Botões principais (`p. 10`)**:
  - `SPIN` (turquesa-jade com setas brancas e anel dourado) e `STOP` (turquesa-jade com contador numérico em amarelo/vermelho).
  - `TURBO` (raio), `MINUS (-)`, `PLUS (+)`, `AUTO` (play circular), `MORE SETTINGS` (`≡`), `CLOSE` (`X`).
- **Ícones de menu (`p. 10`)**:
  - `WALLET BALANCE` (carteira), `BET AMOUNT` (moeda `$`), `WIN AMOUNT` (faixa `WIN`).
  - `SOUND` (alto-falante), `PAYTABLE` (gráfico), `RULES` (documento), `HISTORY` (setas circulares com `WIN`).

## 4. Lacunas de Inventário
- **Dimensões em px dos sprites, atlas e peças**: `[NÃO DOCUMENTADO]` (apenas `1080x2340` do viewport consta na `p. 4`).
- **Lista de áudios (BGM / SFX)**: `[NÃO DOCUMENTADO]` (apenas toggle `SOUND ON/OFF` na `p. 10`).
- **Assets isolados de partículas/dragão**: `[NÃO DOCUMENTADO]` (visíveis apenas compostos nos screenshots).
