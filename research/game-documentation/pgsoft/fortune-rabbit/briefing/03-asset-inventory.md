# Inventário de Ativos — Fortune Rabbit (`pgsoft/fortune-rabbit`)

> **Aviso de governança:** Inventário descritivo exclusivamente para especificação técnica de referência; proibido copiar, extrair ou empacotar sprites proprietários em `apps/player/` `[DOCUMENTADO — manifest]`.

## 1. Tabela de Símbolos e Valores de Paytable (`p. 5, p. 8`)
| ID | Nome Observado | Descrição Visual | Payout / Valor | Função / Regra | Status |
|---|---|---|---|---|---|
| `SYM_WILD` | `Wild` (Coelho) | Coelho com boné vermelho e placa `"WILD"` dourada | `200` | Substitui todos **exceto `Prize`** | `[DOCUMENTADO — p. 5, p. 8]` |
| `SYM_INGOT` | Lingote Coelho | `Sycee` dourado em formato de coelho sorridente (`PG`) | `100` | Símbolo alto | `[DOCUMENTADO — p. 8]` |
| `SYM_POUCH` | Saco da Sorte | Bolsa vermelha/verde com moedas de ouro e selo `PG` | `50` | Símbolo médio-alto | `[DOCUMENTADO — p. 8]` |
| `SYM_HONGBAO` | Envelopes Vermelhos | Par de envelopes vermelhos com silhueta de coelho ouro | `10` | Símbolo médio | `[DOCUMENTADO — p. 8]` |
| `SYM_COINS` | Moedas de Jade | Par de moedas chinesas verdes/jade com furo quadrado | `5` | Símbolo médio-baixo | `[DOCUMENTADO — p. 8]` |
| `SYM_FIRECRACKER` | Fogos Futuristas | Par de foguetes/cenouras neon roxo e verde | `3` | Símbolo baixo | `[DOCUMENTADO — p. 8]` |
| `SYM_CARROT` | Cenoura | Cenoura alaranjada com mordida e ramas verdes | `2` | Símbolo mínimo | `[DOCUMENTADO — p. 8]` |
| `SYM_PRIZE` | `Prize Symbol` | Placa/lingote retangular dourado com valor impresso | `0.5x` a `500x` | Paga a soma se `>= 5` no grid | `[DOCUMENTADO — p. 5, p. 6]` |

> Dimensões exatas em `px` dos sprites não são informadas `[NÃO DOCUMENTADO]`. Nas capturas (`p. 5, 6`), os `Prize Symbols` preenchem toda a largura da célula retangular com moldura grega dourada e número central legível `[INFERIDO]`.

## 2. Elementos de Cenário, Moldura e VFX
- **Pagode urbano neon (`p. 5, p. 6`):** Telhado curvo roxo/azul com pilares laterais em degradê magenta-roxo contendo marcadores numéricos `1..10` e lanternas vermelhas com caracteres chineses.
- **Faixa inferior de status (`p. 5, p. 6`):** Placa branca/dourada flanqueada por dois pequenos coelhos dourados em relevo (`"WIN UP TO 5000x!"`, `"5 TO WIN!"`, `"FORTUNE RABBIT FEATURE!"` ou valor ganho).
- **Variações do Mascote e Bônus (`p. 1, p. 3, p. 5, p. 6, p. 7`):**
  1. Coelho atrás do telhado segurando cenoura/envelope ou comemorando (`p. 5`).
  2. Pergaminho vermelho de introdução `"8 FORTUNE SPINS"` com fogos de artifício vermelhos laterais (`p. 3, p. 6`).
  3. Coelho no topo do overlay `"SUPER MEGA WIN"` com chuvas de moedas e tigela/lingote na base (`p. 7`).

## 3. Catálogo Completo de Controles e Submenus (`p. 3, p. 5, p. 9`)
| Controle | Ícone Visual | Posição / Ação Documentada | Status |
|---|---|---|---|
| `SPIN` | Orbe verde com **orelhas brancas de coelho** | Centro inferior; inicia/para spin (`<Space>` no PC) | `[DOCUMENTADO — p. 5, p. 9]` |
| `STOP` | Quadrado verde-ouro com contador (`98`) | Substitui `SPIN` para parar Auto Spin | `[DOCUMENTADO — p. 9]` |
| `FORTUNE SPIN` | Texto grande `"FORTUNE SPIN: <N>"` rosa/ouro | Substitui botões durante as 8 rodadas bônus | `[DOCUMENTADO — p. 3, p. 6, p. 7]` |
| `TURBO SPIN` | Círculo com raio + `TURBO` | Extrema esquerda; acelera giro no jogo base | `[DOCUMENTADO — p. 5, p. 9]` |
| `MINUS` / `PLUS` | Botões `-` e `+` sobre faixa vermelha | Ajustam `Bet Amount` lateralmente ao `SPIN` | `[DOCUMENTADO — p. 5, p. 9]` |
| `AUTO SPIN` | Círculo com seta `play` + `AUTO` | Direita do `+`; abre contagem e limites de parada | `[DOCUMENTADO — p. 5, p. 9]` |
| `WALLET BALANCE` | Ícone carteira + valor numérico | Exibe saldo das carteiras disponíveis | `[DOCUMENTADO — p. 5, p. 9]` |
| `BET AMOUNT` | Ícone moeda `$` + valor numérico | Abre `Bet Options` (Size, Level, Amount, Max Bet) | `[DOCUMENTADO — p. 5, p. 9]` |
| `WIN AMOUNT` | Ícone troféu `WIN` + valor numérico | Abre histórico de jogos (`Game History`) | `[DOCUMENTADO — p. 5, p. 9]` |
| `MORE SETTINGS` | Botão `≡` | Extrema direita; abre menu adicional | `[DOCUMENTADO — p. 5, p. 9]` |
| `SOUND` / `PAYTABLE` / `RULES` | Ícones de som, gráfico e documento | Opções dentro do menu adicional | `[DOCUMENTADO — p. 9]` |
| `HISTORY` / `CLOSE` | Anel `WIN` e círculo `X` | Histórico com `<Calender Icon>` e fechar painel | `[DOCUMENTADO — p. 9]` |
