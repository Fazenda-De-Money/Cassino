# 04 — Especificação de Animações: Fortune Snake

## 1. Fluxo de Estados e Transições Visuais
1. **Splash → Main Game:** A Splash Screen desaparece em *fade out* para iniciar o Main Game com a moldura 3-4-3 e a cobra no topo `[DOCUMENTADO — p. 5]`.
2. **Stacked Wild (`x10`) no Reel 2:** Quando 4 símbolos Wild preenchem todas as 4 linhas do cilindro 2, o cilindro central transforma-se no sprite em corpo inteiro da Cobra com microfone e badge `x10`, multiplicando o ganho da rodada por `x10` `[DOCUMENTADO — p. 5, 6]`.
3. **Trigger da Fortune Snake Feature:** Durante qualquer giro, o recurso pode disparar aleatoriamente:
   - Um **medalhão dourado central** gira/seleciona 1 símbolo regular aleatório (ex. fogos) `[DOCUMENTADO — p. 3, 7]`.
   - O banner inferior muda para `"Fortune Snake Feature"` + `"Respin when [símbolo] or [Wild] appear!"` `[DOCUMENTADO — p. 3, 7]`.
   - Cilindros 1 e 3 passam a conter apenas o símbolo escolhido ou espaços vazios (`blank`); cilindro 2 contém apenas `Wild` ou espaços vazios `[DOCUMENTADO — p. 3, 7]`.
   - **Loop de Respin:** Se após a parada aparecerem `1 ou mais` novos símbolos válidos (escolhido ou Wild), todos os cilindros giram novamente mantendo os símbolos anteriores travados nas posições; ao não surgir nenhum novo símbolo, o recurso encerra e paga os ganhos acumulados `[DOCUMENTADO — p. 3, 7]`.

## 2. Catálogo de Animações por Elemento
| Elemento | Comportamento Observado / Inferido | Gatilho | Status |
| :--- | :--- | :--- | :--- |
| Cilindros 3-4-3 | Giro vertical padrão (3 linhas em R1/R3, 4 em R2); `Turbo Spin` reduz duração | `SPIN` / `<Space>` | `[DOCUMENTADO — p. 4, 10]` |
| Stacked Wild Reel 2 | Fusão dos 4 Wilds na cobra em corpo inteiro + brilho dourado + pop-up `x10` | 4 Wilds no Reel 2 | `[DOCUMENTADO — p. 6]` |
| Medalhão de Sorteio | Expansão central com aura dourada para revelar o símbolo escolhido da Feature | Trigger Fortune Snake Feature | `[DOCUMENTADO — p. 3, 7]` |
| Respins Sticky (Feature) | Travamento visual de símbolos válidos nos slots e giro dos demais espaços vazios | `>=1` novo símbolo após parada | `[DOCUMENTADO — p. 3, 7]` |
| Cobra no Topo | Troca visual na Feature (óculos escuros + boné); reação a vitórias | Estado Main ↔ Feature | `[DOCUMENTADO — p. 5, 7]` / `[INFERIDO]` |
| Toggle `BONUS BET` | Estado `OFF` ↔ `ON` verde com destaque nas bordas e balão `1.5x` bet | Toque do jogador | `[DOCUMENTADO — p. 8]` |
| `Big / Mega / Super Mega Win` | Limiares `x20–x35`, `x35–x50`, `>= x50`; `Total Win` acumulado ao fim | Multiplicador de ganho | `[DOCUMENTADO — p. 4, 7]` |

## 3. Estados do Banner e Feedback Visual
| Estado | Conteúdo no Banner / Grade | Status |
| :--- | :--- | :--- |
| `IDLE` / `BONUS_BET_ON` | `"Fortune Snake Feature may be randomly awarded!"` / `"Double the chance..."` | `[DOCUMENTADO — p. 5, 8]` |
| `FEATURE_SELECT` | Medalhão dourado central + `"Respin when [Símbolo] or [Wild] appear!"` | `[DOCUMENTADO — p. 3, 7]` |
| `FEATURE_RESPIN` | Slots vazios vermelhos + símbolos travados; `x10` se Reel 2 completar 4 Wilds | `[DOCUMENTADO — p. 6, 7]` |
| `FEATURE_PAYOUT` | `"Win 600.00"` → `"Total Win 6,000.00"` em faixa dourada | `[DOCUMENTADO — p. 6, 7]` |

## 4. Parâmetros Temporais e Curvas (Gaps)
- **Timings / FPS / Easing:** Milissegundos exatos de giro, duração do sorteio do medalhão e curvas de desaceleração não constam no PDF `[NÃO DOCUMENTADO]`.
- **Diferença de Modo:** A barra de controles inferiores permanece visível durante os respins da Fortune Snake Feature (diferente dos Fortune Spins do Dragon) `[DOCUMENTADO — p. 7]`.
