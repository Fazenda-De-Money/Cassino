# Inventário de Ativos — Fortune Ox (`pgsoft/fortune-ox`)

> **Aviso de governança:** Especificação descritiva para referência técnica; proibida qualquer extração, cópia ou distribuição de sprites/ativos proprietários em `apps/player/` `[DOCUMENTADO — manifest]`.

## 1. Tabela de Símbolos e Valores de Paytable (`p. 8`)
| ID | Nome Observado | Descrição Visual | Payout (3 em linha) | Função / Regra | Status |
|---|---|---|---|---|---|
| `SYM_WILD` | `Wild` (Boi) | Boi sorrindo de jaqueta vermelha com placa `"WILD"` | `200` | Substitui todos os símbolos | `[DOCUMENTADO — p. 5, p. 8]` |
| `SYM_INGOT` | Lingote de Ouro | `Sycee` dourado sobre base ornamentada com `福` | `100` | Símbolo alto | `[DOCUMENTADO — p. 8]` |
| `SYM_COINS_BOX` | Baú de Moedas | Caixa roxa aberta transbordando moedas chinesas ouro | `50` | Símbolo médio-alto | `[DOCUMENTADO — p. 8]` |
| `SYM_POUCH` | Saco da Sorte | Bolsa vermelha amarrada com cordão ouro e moedas | `20` | Símbolo médio | `[DOCUMENTADO — p. 8]` |
| `SYM_HONGBAO` | Envelopes Vermelhos | Par de envelopes vermelhos com moedas e ornamentos | `10` | Símbolo médio-baixo | `[DOCUMENTADO — p. 8]` |
| `SYM_ORANGES` | Prato de Tangerinas | Prato branco com duas tangerinas inteiras e gomo | `5` | Símbolo baixo | `[DOCUMENTADO — p. 8]` |
| `SYM_FIRECRACKER` | Fogos de Artifício | Par de rojões azul-turquesa com detalhes dourados | `3` | Símbolo mínimo | `[DOCUMENTADO — p. 8]` |

> Dimensões exatas em `px` dos símbolos não constam no PDF `[NÃO DOCUMENTADO]`. Note-se que cada célula tem altura menor que `Fortune Tiger` na coluna central (pois acomoda 4 linhas verticais no cilindro 2 `[INFERIDO]`).

## 2. Elementos de Cenário, Moldura e VFX
- **Moldura `3-4-3` com telhado e chifres:** `[DOCUMENTADO — p. 5]` Telhado curvo verde com chifres dourados nos cantos e plaqueta superior (`x10` em estado normal; `"RESPIN UNTIL WIN"` na feature).
- **Palco inferior do Boi:** `[DOCUMENTADO — p. 3, p. 5, p. 6]` Colunas vermelhas laterais com caracteres em lanternas verticais e pilha de lingotes de ouro em primeiro plano.
- **Variações do Mascote:** `[DOCUMENTADO — p. 1, p. 3, p. 5, p. 6, p. 7]`
  1. **Normal (`p. 5`):** Jaqueta vermelha, camisa branca, segurando grande lingote de ouro à direita.
  2. **Salto Dourado (`p. 3, p. 6`):** Corpo inteiro em ouro metálico levitando à frente do grid com faíscas elétricas na mão direita.
  3. **Comemoração na base (`p. 3, p. 6, p. 7`):** Boi dourado atrás dos lingotes apontando lateralmente em pose vitoriosa.
- **VFX e Overlays:** `[DOCUMENTADO — p. 6, p. 7]` Feixe de luz vertical âmbar na coluna 2 (`p. 6`) e medalhão grande `"x10"` com lingote sobre o grid cheio (`p. 7`).

## 3. Catálogo Completo de Controles e Submenus (`p. 5, p. 9`)
| Controle | Ícone Visual | Posição / Ação Documentada | Status |
|---|---|---|---|
| `SPIN` | Orbe verde com **chifres + argola** dourada | Centro inferior; inicia/para spin (`<Space>` no PC) | `[DOCUMENTADO — p. 5, p. 9]` |
| `STOP` | Quadrado verde-ouro com contador (`98`) | Substitui `SPIN` para parar Auto Spin | `[DOCUMENTADO — p. 9]` |
| `TURBO SPIN` | Círculo com raio + `TURBO` | Extrema esquerda; acelera giro no jogo base | `[DOCUMENTADO — p. 5, p. 9]` |
| `MINUS` / `PLUS` | Botões `-` e `+` em moldura vermelha/ouro | Ajustam `Bet Amount` lateralmente ao `SPIN` | `[DOCUMENTADO — p. 5, p. 9]` |
| `AUTO SPIN` | Círculo com seta `play` + `AUTO` | Direita do `+`; abre contagem e limites de parada | `[DOCUMENTADO — p. 5, p. 9]` |
| `WALLET BALANCE` | Ícone carteira + valor numérico | Exibe saldo das carteiras disponíveis | `[DOCUMENTADO — p. 5, p. 9]` |
| `BET AMOUNT` | Ícone moeda `$` + valor numérico | Abre `Bet Options` (Size, Level, Amount, Max Bet) | `[DOCUMENTADO — p. 5, p. 9]` |
| `WIN AMOUNT` | Ícone troféu `WIN` + valor numérico | Abre histórico de jogos (`Game History`) | `[DOCUMENTADO — p. 5, p. 9]` |
| `MORE SETTINGS` | Botão `≡` | Extrema direita; abre menu adicional | `[DOCUMENTADO — p. 5, p. 9]` |
| `SOUND` | Alto-falante com ondas sonoras | Alterna áudio ON / OFF (no submenu) | `[DOCUMENTADO — p. 9]` |
| `PAYTABLE` | Quadrado com linha de gráfico | Exibe combinações vencedoras e pagamentos | `[DOCUMENTADO — p. 9]` |
| `RULES` | Documento com marcador | Exibe regras do jogo e função dos botões | `[DOCUMENTADO — p. 9]` |
| `HISTORY` | Anel giratório com `WIN` | Lista rodadas anteriores + filtro por `<Calender Icon>` | `[DOCUMENTADO — p. 9]` |
| `CLOSE` | Círculo com `X` sobre fundo escuro | Fecha painel e retorna ao jogo principal | `[DOCUMENTADO — p. 9]` |
