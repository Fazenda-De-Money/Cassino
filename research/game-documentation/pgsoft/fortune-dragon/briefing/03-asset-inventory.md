# 03 — Inventário de Assets: Fortune Dragon

## 1. Símbolos de Grade e Multiplicadores (Paytable)
Valores para combinação de 3 símbolos iguais em linha ativa da esquerda para a direita `[DOCUMENTADO — p. 10]`:

| ID Sugerido | Nome / Descrição Visual | Payout (3x) | Papel / Comportamento | Status |
| :--- | :--- | :--- | :--- | :--- |
| `sym_wild` | Dragão verde/dourado com texto `Wild` | `100` | Substitui todos os símbolos | `[DOCUMENTADO — p. 5, 10]` |
| `sym_ingot` | Lingote de ouro com jade verde e moedas | `50` | Símbolo regular de maior valor | `[DOCUMENTADO — p. 10]` |
| `sym_redpack` | Envelopes vermelhos com notas e mini lingote | `25` | Símbolo regular alto | `[DOCUMENTADO — p. 10]` |
| `sym_lantern` | Lanterna chinesa vermelha/azul brilhante | `10` | Símbolo regular médio | `[DOCUMENTADO — p. 10]` |
| `sym_firecracker` | Fogo de artifício azul com caractere dourado 福 | `5` | Símbolo regular médio-baixo | `[DOCUMENTADO — p. 10]` |
| `sym_knot` | Nó místico chinês roxo/magenta | `3` | Símbolo regular baixo | `[DOCUMENTADO — p. 10]` |
| `sym_coins` | Par de moedas chinesas de bronze | `2` | Símbolo regular de menor valor | `[DOCUMENTADO — p. 10]` |

## 2. Mapeamento das 5 Linhas de Pagamento
| Linha | Posições (Reel 1, Reel 2, Reel 3) | Marcadores Laterais | Status |
| :--- | :--- | :--- | :--- |
| `1` | Centro, Centro, Centro | `1` (centro esq. e dir.) | `[DOCUMENTADO — p. 6, 10]` |
| `2` | Topo, Topo, Topo | `2` (topo-baixo esq. e dir.) | `[DOCUMENTADO — p. 6, 10]` |
| `3` | Base, Base, Base | `3` (base-alto esq. e dir.) | `[DOCUMENTADO — p. 6, 10]` |
| `4` | Topo, Centro, Base | `4` (esq. topo, dir. base) | `[DOCUMENTADO — p. 6, 10]` |
| `5` | Base, Centro, Topo | `5` (esq. base, dir. topo) | `[DOCUMENTADO — p. 6, 10]` |

## 3. Assets Específicos de Mecânica, Personagem e Modais
- **Multiplier Reel (Base):** Orbe/tambor facetado rosa-ciano exibindo `blank` (nuvem/estrela), `x2`, `x5` ou `x10`, girando com rastro luminoso `[DOCUMENTADO — p. 3, 6]`.
- **Multiplier Reel Expandido (Feature):** Trilho horizontal no topo com 3 posições simultâneas (`x2 x2 x2`, `x5 x10 x2`) e badge de soma total (ex. `x17`) `[DOCUMENTADO — p. 3, 7]`.
- **Toggle `SURE WIN`:** Botão oval no canto direito inferior da zona do dragão com estado `OFF` (roxo/dourado) e `ON` (verde brilhante + balão `"GUARANTEED WIN EVERY SPIN! BET 1,250.00"`) `[DOCUMENTADO — p. 8]`.
- **Dragão Mascote:** Pose lateral junto ao globo inferior (`Main Game`, p. 5–6) e pose superior envolto em aura dourada (`Feature`, p. 7) `[DOCUMENTADO — p. 5, 7]`.
- **Modal de Limite Máximo:** Caixa escura `"The maximum win limit has been reached! You have won 625,000.00!"` com botão amarelo `OK` `[DOCUMENTADO — p. 9]`.

## 4. Inventário Completo de Controles de HUD (p. 11)
| Controle | Ícone / Visual | Função Documentada | Status |
| :--- | :--- | :--- | :--- |
| `SPIN` / `STOP` | Disco roxo-ciano c/ espiral / quadrado `98` | Inicia/para giro; `STOP` exibe giros restantes | `[DOCUMENTADO — p. 11]` |
| `TURBO SPIN` / `AUTO SPIN` | Raio amarelo / triângulo play | Reduz duração no Main Game / abre Auto Spin | `[DOCUMENTADO — p. 11]` |
| `MINUS` / `PLUS` | Círculos `-` e `+` | Reduz / aumenta o Bet Amount | `[DOCUMENTADO — p. 11]` |
| `WALLET` / `BET` / `WIN` | Carteira / moeda `$` / troféu `WIN` | Abre carteiras, Bet Options ou Game History | `[DOCUMENTADO — p. 11]` |
| `MORE SETTINGS` (`≡`) | Botão menu 3 linhas / `X` fechar | Acessa `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `CLOSE` | `[DOCUMENTADO — p. 11]` |

- **Gaps de Asset:** Dimensões em px dos sprites e arquivos SFX/BGM não constam no PDF `[NÃO DOCUMENTADO]`.
