# Inventário de Ativos — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Aviso de governança:** Todos os itens abaixo descrevem ativos **observados** na documentação oficial apenas para especificação de referência; nenhum ativo proprietário pode ser copiado ou empacotado em `apps/player/` `[DOCUMENTADO — manifest]`.

## 1. Tabela de Símbolos e Valores de Paytable (`p. 8`)
| ID | Nome Observado | Descrição Visual | Payout (3 em linha) | Função / Regra | Status |
|---|---|---|---|---|---|
| `SYM_WILD` | `Wild` (Tigre) | Tigre sorrindo de boca aberta com placa `"WILD"` dourada | `250` | Substitui todos os símbolos | `[DOCUMENTADO — p. 5, p. 8]` |
| `SYM_INGOT` | Lingote de Ouro | `Sycee` dourado maciço sobre almofada roxa com laço | `100` | Símbolo alto | `[DOCUMENTADO — p. 8]` |
| `SYM_JADE` | Ornamento de Jade | Pingente/cetro `Ruyi` verde-jade com ouro e cordão vermelho | `25` | Símbolo médio-alto | `[DOCUMENTADO — p. 8]` |
| `SYM_POUCH` | Saco da Sorte | Bolsa vermelha com moedas de ouro e selo `福` (`Fu`) | `10` | Símbolo médio | `[DOCUMENTADO — p. 8]` |
| `SYM_HONGBAO` | Envelopes Vermelhos | Par de envelopes vermelhos com moedas e selos dourados | `8` | Símbolo médio-baixo | `[DOCUMENTADO — p. 8]` |
| `SYM_FIRECRACKER` | Fogos de Artifício | Três bombinhas azuis amarradas com fita vermelha | `5` | Símbolo baixo | `[DOCUMENTADO — p. 8]` |
| `SYM_ORANGE` | Tangerina | Tangerina inteira com folha verde e dois gomos à frente | `3` | Símbolo mínimo | `[DOCUMENTADO — p. 8]` |

> Dimensões exatas em pixels (`px`) dos sprites individuais não constam no PDF `[NÃO DOCUMENTADO]`. Proporção visual aproximada de cada célula no grid `3x3`: quadrada/levemente vertical (~1:1 a 1:1.08) `[INFERIDO]`.

## 2. Elementos de Cenário, Moldura e VFX
- **Telhado e pátio chinês:** `[DOCUMENTADO — p. 5]` Telhado côncavo verde com borda dourada, colunas laterais vermelhas com numeração das 5 linhas e nuvens/pétalas ao fundo.
- **Mascote em múltiplos estados:** `[DOCUMENTADO — p. 1, p. 5, p. 6, p. 7]`
  1. Neutro no telhado segurando pequeno envelope/plaqueta vermelha (`p. 5`).
  2. Comemorativo de braços abertos sobre o telhado com brilho solar (`p. 6, p. 7`).
  3. Pose de vitória sobre banner `SUPER MEGA WIN` com selo hexagonal `虎` (`p. 3, p. 6`).
- **Overlays especiais:** `[DOCUMENTADO — p. 3, p. 6, p. 7]`
  - Card central `x10` sobre pilha de envelopes vermelhos e moedas dentro de aura circular dourada (`p. 7`).
  - Banner `SUPER MEGA WIN` com contagem numérica (`55,500.00`), fundo rosado com nuvens e botão `SHARE` (`p. 3, p. 6`).
  - Splash screen vertical com logo `FORTUNE TIGER`, tigre saltando e fogos acesos na base (`p. 5`).

## 3. Catálogo Completo de Controles e Submenus (`p. 9`)
| Controle | Ícone Visual | Posição / Ação Documentada | Status |
|---|---|---|---|
| `SPIN` | Orbe verde com setas e orelhas de tigre douradas | Centro inferior; inicia/para spin (`<Space>` no PC) | `[DOCUMENTADO — p. 5, p. 9]` |
| `STOP` | Quadrado verde-ouro com contagem (`98`) | Substitui `SPIN` para parar Auto Spin | `[DOCUMENTADO — p. 9]` |
| `TURBO SPIN` | Círculo com raio + `TURBO` | Extrema esquerda; reduz duração do giro base | `[DOCUMENTADO — p. 5, p. 9]` |
| `MINUS` / `PLUS` | Círculos dourados `-` e `+` | Ajustam `Bet Amount` lateralmente ao `SPIN` | `[DOCUMENTADO — p. 5, p. 9]` |
| `AUTO SPIN` | Círculo com seta `play` + `AUTO` | Direita do `+`; abre contagem e limites de parada | `[DOCUMENTADO — p. 5, p. 9]` |
| `WALLET BALANCE` | Ícone carteira + valor numérico | Exibe saldo das carteiras disponíveis | `[DOCUMENTADO — p. 5, p. 9]` |
| `BET AMOUNT` | Ícone moeda `$` + valor numérico | Abre `Bet Options` (Size, Level, Amount, Max Bet) | `[DOCUMENTADO — p. 5, p. 9]` |
| `WIN AMOUNT` | Ícone troféu `WIN` + valor numérico | Abre histórico de jogos (`Game History`) | `[DOCUMENTADO — p. 5, p. 9]` |
| `MORE SETTINGS` | Botão `≡` (três barras horizontais) | Extrema direita; abre menu adicional | `[DOCUMENTADO — p. 5, p. 9]` |
| `SOUND` | Alto-falante com ondas sonoras | Alterna áudio ON / OFF (no submenu) | `[DOCUMENTADO — p. 9]` |
| `PAYTABLE` | Quadrado com linha de gráfico | Exibe combinações vencedoras e pagamentos | `[DOCUMENTADO — p. 9]` |
| `RULES` | Documento com marcador | Exibe regras do jogo e função dos botões | `[DOCUMENTADO — p. 9]` |
| `HISTORY` | Anel giratório com `WIN` | Lista rodadas anteriores + filtro por `<Calender Icon>` | `[DOCUMENTADO — p. 9]` |
| `CLOSE` | Círculo com `X` sobre fundo escuro | Fecha painel e retorna ao jogo principal | `[DOCUMENTADO — p. 9]` |
