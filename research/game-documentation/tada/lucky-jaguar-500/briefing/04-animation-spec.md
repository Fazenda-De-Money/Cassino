# Especificação de Animação — Lucky Jaguar 500 (TaDa Gaming)

A página oficial exibe dois quadros estáticos de gameplay e descreve textualmente as duas features principais, sem tabela numérica de durações em milissegundos ou FPS `[NÃO DOCUMENTADO]`.

## 1. Fluxos de Animação Identificados

| Evento / Estado | Evidência na Fonte | Comportamento Esperado | Origem |
|---|---|---|---|
| Giro padrão e Turbo | Ícone de raio verde com dica `Press turbo spin` na barra inferior | Giro dos 3 cilindros em cascata; modo Turbo reduz significativamente o tempo de parada | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| `Super Wild` (`up to 500x`) | `Super Wild` central exibindo `x500` e ganhos `400000` / `150000` nas células adjacentes | Pulso luminoso no Jaguar Negro, revelação do multiplicador (`x500`) e roll-up dos prêmios sobre os símbolos | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Gatilho aleatório `Bonus Game` | Mão direita do Jaguar irradiando brilho dourado e overlay `BONUS GAME / LOCK & RESPIN!` | Clarão dourado na palma do personagem → escurecimento da grade `3x3` → entrada do banner e seleção do símbolo no pedestal | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Loop `Lock & Respin` | Texto: *"triggers randomly on any main game spin, then selects a symbol for 'Lock & Respin'"* | Símbolo selecionado é travado nas células onde aparece enquanto as demais posições executam respins | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Idle do Deus Jaguar | Personagem em pé à direita segurando orbe roxo próximo ao baú de gemas | Respiração contínua suave, rotação/pulso do orbe roxo e cintilação sutil nas gemas do baú | `[INFERIDO]` |

## 2. Parâmetros Técnicos e Lacunas

| Parâmetro | Estado na Fonte | Origem |
|---|---|---|
| Runtime / tecnologia | `HTML 5` (`Devices: All`) | `[DOCUMENTADO — p. 1]` |
| Tempo exato de spin, respin e roll-up | Não informado no PDF | `[NÃO DOCUMENTADO]` |
| Curva de revelação do símbolo no `LOCK & RESPIN!` | Sorteio/ciclagem rápida no card central antes de fixar o símbolo vencedor | `[INFERIDO]` |
| Telas de Big / Mega / Super Win | Não ilustradas nesta ficha de 1 página | `[NÃO DOCUMENTADO]` |

## 3. Máquina de Estados de Animação (`CORE_ZERO`)

1. **`IDLE`:** Deus Jaguar em respiração lenta segurando o orbe roxo; blocos superiores em repouso `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
2. **`SPINNING`:** Giro dos 3 cilindros; se Turbo ativo, parada acelerada e botão `Spin` exibe estado ativo `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
3. **`SUPER_WILD_MULTIPLY`:** Destaque do Jaguar Negro central (`x500`) e contagem dos valores sobrepostos (`400000`, `150000`) `[DOCUMENTADO — p. 1]`.
4. **`BONUS_TRIGGER_AND_LOCK_RESPIN`:** Orbe roxo dá lugar ao brilho dourado na palma → overlay `BONUS GAME / LOCK & RESPIN!` sorteia o símbolo → execução dos respins com células travadas `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.

## 4. Diretrizes de Implementação CORE_ZERO

- **Hierarquia de foco durante o bônus:** O escurecimento da grade `3x3` sob o portal `BONUS GAME / LOCK & RESPIN!` elimina competição visual e deve ser preservado antes do retorno ao tabuleiro `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
- **Sincronização personagem-grade:** A transição do orbe roxo para o brilho dourado na mão direita deve preceder em ~150–250ms a abertura do overlay para estabelecer nexo causal claro `[INFERIDO]`.
- **Redução de movimento:** Sob `prefers-reduced-motion: reduce`, atenuar o brilho da palma e trocar entradas com zoom/bounce do banner `BONUS GAME` por fade direto `[INFERIDO]`.
