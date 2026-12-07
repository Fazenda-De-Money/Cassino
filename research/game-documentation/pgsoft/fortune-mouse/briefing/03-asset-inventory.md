# 03 — Inventário de Assets: Fortune Mouse

## 1. Símbolos de Grade e Multiplicadores (Paytable)
Valores para combinação de 3 símbolos iguais em linha ativa da esquerda para a direita `[DOCUMENTADO — p. 8]`:

| ID Sugerido | Nome / Descrição Visual | Payout (3x) | Papel / Comportamento | Status |
| :--- | :--- | :--- | :--- | :--- |
| `sym_wild` | Rato em traje vermelho com lingote (`WILD`) | `300` | Substitui todos os símbolos; 9 Wilds = `1000x` total | `[DOCUMENTADO — p. 5, 7, 8]` |
| `sym_ornament` | Ornamento dourado do Rato em fundo vermelho | `100` | Símbolo regular de maior valor | `[DOCUMENTADO — p. 8]` |
| `sym_redpack` | Envelopes vermelhos com notas verdes | `50` | Símbolo regular alto | `[DOCUMENTADO — p. 8]` |
| `sym_bag` | Saco vermelho da fortuna com moedas | `30` | Símbolo regular médio | `[DOCUMENTADO — p. 8]` |
| `sym_firecracker` | 3 tubos de fogos de artifício vermelhos | `15` | Símbolo regular médio-baixo | `[DOCUMENTADO — p. 8]` |
| `sym_tangerine` | Tangerina com folha e gomo descascado | `5` | Símbolo regular baixo | `[DOCUMENTADO — p. 8]` |
| `sym_peanut` | Amendoins abertos com grãos | `3` | Símbolo regular de menor valor | `[DOCUMENTADO — p. 8]` |

## 2. Mapeamento das 5 Linhas de Pagamento
| Linha | Posições (Reel 1, Reel 2, Reel 3) | Marcadores Laterais | Status |
| :--- | :--- | :--- | :--- |
| `01` | Centro, Centro, Centro | `1` (esq. e dir. meio) | `[DOCUMENTADO — p. 5, 8]` |
| `02` | Topo, Topo, Topo | `2` (esq. e dir. topo-baixo) | `[DOCUMENTADO — p. 5, 8]` |
| `03` | Base, Base, Base | `3` (esq. e dir. base-alto) | `[DOCUMENTADO — p. 5, 8]` |
| `04` | Topo, Centro, Base | `4` (esq. topo, dir. base) | `[DOCUMENTADO — p. 5, 8]` |
| `05` | Base, Centro, Topo | `5` (esq. base, dir. topo) | `[DOCUMENTADO — p. 5, 8]` |

## 3. Assets de Cenário, Personagem e Overlays
- **Cenário / Moldura:** Fundo de cerejeiras e brilho solar; telhado de pagode verde-esmeralda com ornamentos dourados nas pontas; 2 pilares vermelhos laterais com faixas chinesas e fogos de artifício pendurados; piso de moedas douradas `[DOCUMENTADO — p. 1, 5, 6]`.
- **Personagem (Poses por Estado):**
  - *Main Game (base):* Rato centralizado abaixo da grade segurando lingote de ouro `[DOCUMENTADO — p. 5]`.
  - *Fortune Mouse Feature (topo):* Rato apoiado sobre a cumeeira do telhado verde-dourado `[DOCUMENTADO — p. 3, 6]`.
  - *Splash / Capa:* Render completo sobre montanha de moedas com lingotes erguidos `[DOCUMENTADO — p. 1, 5]`.
- **Overlays de Vitória:** Placa `Super MegaWin` em tipografia colorida com caixa vermelha de valor (`250,000.00`), moedas girando, faíscas e raios dourados `[DOCUMENTADO — p. 7]`.

## 4. Inventário Completo de Controles de HUD (p. 9)
| Controle | Ícone / Visual | Função Documentada | Status |
| :--- | :--- | :--- | :--- |
| `SPIN` / `STOP` | Disco vermelho-ouro c/ setas / quadrado `98` | Inicia/para giro; `STOP` exibe giros restantes | `[DOCUMENTADO — p. 9]` |
| `TURBO SPIN` / `AUTO SPIN` | Raio amarelo / triângulo play | Reduz duração de giro / abre painel de Auto Spin | `[DOCUMENTADO — p. 9]` |
| `MINUS` / `PLUS` | Círculos `-` e `+` | Reduz / aumenta o Bet Amount | `[DOCUMENTADO — p. 9]` |
| `WALLET` / `BET` / `WIN` | Carteira / moeda `$` / troféu `WIN` | Abre carteiras, Bet Options ou Game History | `[DOCUMENTADO — p. 9]` |
| `MORE SETTINGS` (`≡`) | Botão menu 3 linhas / `X` fechar | Acessa `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `CLOSE` | `[DOCUMENTADO — p. 9]` |

- **Gaps de Asset:** Dimensões em px dos sprites, *spritesheets* e lista de arquivos de SFX/BGM não constam no PDF `[NÃO DOCUMENTADO]`.
