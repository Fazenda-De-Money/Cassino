# 03 — Inventário de Assets: Fortune Snake

## 1. Símbolos de Grade e Multiplicadores (Paytable)
Valores para combinação de 3 símbolos iguais em linha ativa da esquerda para a direita `[DOCUMENTADO — p. 9]`:

| ID Sugerido | Nome / Descrição Visual | Payout (3x) | Papel / Comportamento | Status |
| :--- | :--- | :--- | :--- | :--- |
| `sym_wild` | Cobra verde com boné rosa `PG` e texto `WILD` | `500` | Substitui todos os símbolos; 4 no Reel 2 = `x10` | `[DOCUMENTADO — p. 5, 6, 9]` |
| `sym_ingot` | Lingote dourado com pérola branca | `100` | Símbolo regular de maior valor | `[DOCUMENTADO — p. 9]` |
| `sym_chain` | Corrente grossa de ouro com cifrão `$` | `50` | Símbolo regular alto | `[DOCUMENTADO — p. 9]` |
| `sym_redpack` | Envelope vermelho com cédulas verdes | `20` | Símbolo regular médio | `[DOCUMENTADO — p. 9]` |
| `sym_mic` | Microfone dourado e verde | `10` | Símbolo regular médio-baixo | `[DOCUMENTADO — p. 9]` |
| `sym_coins` | Moedas chinesas vermelhas/douradas | `5` | Símbolo regular baixo | `[DOCUMENTADO — p. 9]` |
| `sym_firecracker` | Fogos de artifício azuis e roxos | `3` | Símbolo regular de menor valor | `[DOCUMENTADO — p. 9]` |

## 2. Mapeamento das 10 Linhas de Pagamento (Grade 3-4-3)
Conforme os diagramas da p. 9 e os marcadores laterais das pp. 5–6 (`R1`/`R3`: linhas `1..3`; `R2`: linhas `1..4` de cima para baixo) `[DOCUMENTADO — p. 5, 9]`:

| Linha | Posição `[R1, R2, R3]` | Marcadores Laterais (Esq. → Dir.) | Status |
| :--- | :--- | :--- | :--- |
| `1` | `[1, 2, 1]` | Topo R1 → Topo R3 | `[DOCUMENTADO — p. 5, 9]` |
| `2` | `[1, 1, 1]` | Topo R1 → Topo R3 | `[DOCUMENTADO — p. 5, 9]` |
| `3` | `[1, 2, 2]` | Topo R1 → Meio R3 | `[DOCUMENTADO — p. 5, 9]` |
| `4` | `[2, 1, 1]` | Meio R1 → Topo R3 | `[DOCUMENTADO — p. 5, 9]` |
| `5` | `[2, 2, 2]` | Meio R1 → Meio R3 | `[DOCUMENTADO — p. 5, 9]` |
| `6` | `[2, 3, 2]` | Meio R1 → Meio R3 | `[DOCUMENTADO — p. 5, 9]` |
| `7` | `[2, 3, 3]` | Meio R1 → Base R3 | `[DOCUMENTADO — p. 5, 9]` |
| `8` | `[3, 3, 2]` | Base R1 → Meio R3 | `[DOCUMENTADO — p. 5, 9]` |
| `9` | `[3, 3, 3]` | Base R1 → Base R3 | `[DOCUMENTADO — p. 5, 9]` |
| `10` | `[3, 4, 3]` | Base R1 → Base R3 | `[DOCUMENTADO — p. 5, 9]` |

## 3. Assets Específicos de Mecânica e Personagem
- **Toggle `BONUS BET`:** Botão oval `OFF`/`ON` (verde quando ativo) abaixo do Reel 3, com balão `"Double the chance of Fortune Snake Feature / BET 300.00"` `[DOCUMENTADO — p. 5, 8]`.
- **Medalhão de Seleção (Feature):** Disco dourado central que sorteia o símbolo ativo da Fortune Snake Feature e exibe `"Respin when [Símbolo] or [Wild] appear!"` `[DOCUMENTADO — p. 3, 7]`.
- **Stacked Wild `x10`:** Sprite animado em corpo inteiro da cobra no Reel 2 (4 linhas) com placa `WILD` na base e badge `x10` `[DOCUMENTADO — p. 5, 6]`.
- **Cobra no Topo:** Pose base com boné rosa e corrente (p. 5) e pose Feature usando óculos escuros e boné (p. 7) `[DOCUMENTADO — p. 5, 7]`.

## 4. Inventário Completo de Controles de HUD (p. 10)
| Controle | Ícone / Visual | Função Documentada | Status |
| :--- | :--- | :--- | :--- |
| `SPIN` / `STOP` | Disco magenta-verde / quadrado `98` | Inicia/para giro; `STOP` exibe giros restantes | `[DOCUMENTADO — p. 10]` |
| `TURBO SPIN` / `AUTO SPIN` | Raio amarelo / triângulo play | Reduz duração no Main Game / abre Auto Spin | `[DOCUMENTADO — p. 10]` |
| `MINUS` / `PLUS` | Círculos `-` e `+` | Reduz / aumenta o Bet Amount | `[DOCUMENTADO — p. 10]` |
| `WALLET` / `BET` / `WIN` | Carteira / moeda `$` / troféu `WIN` | Abre carteiras, Bet Options ou Game History | `[DOCUMENTADO — p. 10]` |
| `MORE SETTINGS` (`≡`) | Botão menu 3 linhas / `X` fechar | Acessa `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `CLOSE` | `[DOCUMENTADO — p. 10]` |

- **Gaps de Asset:** Dimensões em px dos sprites e arquivos SFX/BGM não constam no PDF `[NÃO DOCUMENTADO]`.
