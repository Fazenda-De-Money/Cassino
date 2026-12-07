# 03 — Inventário de Assets: Mahjong Ways (`pgsoft/mahjong-ways`)

## 1. Símbolos de Jogo (`[DOCUMENTADO — pp. 5, 6, 9]`)
| ID / Nome | Aparência Visual | Regras Especiais | Pagamento (3 / 4 / 5) | Origem |
|---|---|---|---|---|
| `Wild` (Lingote *Sycee* + `WILD`) | Lingote dourado com letras `WILD` em ouro | Substitui todos exceto Scatter; gerado via conversão de *Gold Plated* (e rolos) | Sem pagamento direto | `[DOCUMENTADO — pp. 6, 9]` |
| `Scatter` (Caractere `胡`) | Ideograma vermelho `胡` com halo de fogo dourado | 3+ em qualquer posição ativam `12` Free Spins (`+2` por Scatter extra) | Gatilho de bônus | `[DOCUMENTADO — pp. 3, 8, 9]` |
| `Green Dragon` (`發` / *Fa*) | Peça branca com ideograma verde `發` | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `15 / 60 / 100` | `[DOCUMENTADO — pp. 6, 9]` |
| `Red Dragon` (`中` / *Zhong*) | Peça branca com ideograma vermelho `中` | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `10 / 40 / 80` | `[DOCUMENTADO — pp. 6, 9]` |
| `White Dragon` (`白板`) | Peça branca com retângulo ornamental azul/roxo | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `8 / 20 / 60` | `[DOCUMENTADO — pp. 6, 9]` |
| `8 of Characters` (`八萬`) | Peça branca com `八` azul e `萬` vermelho | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `6 / 15 / 40` | `[DOCUMENTADO — pp. 6, 9]` |
| `5 Dots` (`5 Círculos`) | Peça branca com 4 círculos verdes e 1 vermelho | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `4 / 10 / 20` | `[DOCUMENTADO — pp. 6, 9]` |
| `5 Bamboo` (`5 Bambus`) | Peça branca com 4 bambus verdes e 1 vermelho | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `4 / 10 / 20` | `[DOCUMENTADO — pp. 6, 9]` |
| `2 Dots` (`2 Círculos`) | Peça branca com 2 círculos (azul/verde) | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `2 / 5 / 10` | `[DOCUMENTADO — pp. 6, 9]` |
| `2 Bamboo` (`2 Bambus`) | Peça branca com 2 bambus verdes verticais | Pode aparecer *Gold Plated* nos rolos `2, 3, 4` | `2 / 5 / 10` | `[DOCUMENTADO — pp. 6, 9]` |

## 2. Variantes de Estado dos Símbolos
- **Versão Padrão (Marfim)**: Corpo claro em perspectiva sutil com lateral verde indicando espessura 3D da peça de Mahjong `[DOCUMENTADO — pp. 1, 5, 6]`.
- **Versão *Gold Plated***: Mesmos 8 glifos pagantes sobre face amarelo-ouro metálica, exclusiva dos cilindros `2, 3 e 4` `[DOCUMENTADO — pp. 5, 6, 9]`.
- **Estado Vencedor vs. Inativo**: Peças participantes recebem borda luminosa e brilho claro; demais peças da grade sofrem escurecimento forte `[DOCUMENTADO — pp. 6, 7]`.

## 3. Assets de Cenário, Modais e Controles (`[DOCUMENTADO — pp. 1, 3, 5, 7, 8, 10]`)
- **Elementos estruturais**: Placa superior `Mahjong Ways / 1024 WAYS`, indicadores de multiplicador (`x1, x2, x3, x5` e `x2, x4, x6, x10`), faixa de status/vitória com variantes vermelha e verde-esmeralda (ganhos altos na `p. 7`), fundo carmesim e moedas douradas `[DOCUMENTADO — pp. 3, 5, 7, 8]`.
- **Modais e CTA**: Tela `FREE SPINS WON 12` (`START`), overlay `SUPER MEGA WIN` (`3,120.00`), tela final `TOTAL WIN` (`9,175.00` + `COLLECT`) `[DOCUMENTADO — pp. 3, 8]`.
- **Controles principais (`p. 10`)**:
  - `SPIN` (pedra jade verde com setas e aro dourado) e `STOP` (jade verde com número vermelho/ouro de giros restantes).
  - `TURBO` (raio), `MINUS (-)`, `PLUS (+)`, `AUTO` (play circular), `MORE SETTINGS` (`≡`), `CLOSE` (`X`).
- **Ícones informativos (`p. 10`)**:
  - `WALLET BALANCE` (carteira), `BET AMOUNT` (moeda `$`), `WIN AMOUNT` (faixa `WIN`).
  - `SOUND` (alto-falante), `PAYTABLE` (gráfico), `RULES` (documento), `HISTORY` (setas circulares com `WIN`).

## 4. Lacunas de Inventário
- **Dimensões em px de sprites, atlas e malhas 3D**: `[NÃO DOCUMENTADO]` (apenas `1080x2340` do viewport consta na `p. 4`).
- **Arquivos de áudio (SFX de peças batendo, BGM oriental)**: `[NÃO DOCUMENTADO]` (apenas botão `SOUND ON/OFF` documentado na `p. 10`).
- **Sprites individuais de partículas/moedas**: `[NÃO DOCUMENTADO]` (observados apenas compostos nos screenshots de `pp. 6–8`).
