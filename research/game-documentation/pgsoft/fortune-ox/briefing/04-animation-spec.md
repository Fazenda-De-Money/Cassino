# Especificação de Animação — Fortune Ox (`pgsoft/fortune-ox`)

> **Regra documental:** Os estados e regras mecânicas de transição são `[DOCUMENTADO — p. 3, 5, 6, 7, 9]`; tempos exatos em ms e curvas de easing não são informados `[NÃO DOCUMENTADO]`.

## 1. Ciclo Principal de Giro (Main Game)
1. **Splash → Main Game:** `[DOCUMENTADO — p. 5]` Transição em fade-out da tela inicial (`The main game is started when the splash screen fades out`).
2. **Giro dos 3 cilindros assimétricos (`3-4-3`):** `[DOCUMENTADO — p. 4, p. 9]` Acionado por toque em `SPIN` (ou `<Space>` no PC; segurar `<Space>` gira continuamente). Cilindros 1 e 3 giram 3 linhas visíveis; cilindro 2 gira 4 linhas visíveis.
3. **Parada rápida e Turbo:** `[DOCUMENTADO — p. 9]` Tocar no botão `SPIN` ou na área do jogo interrompe o giro; `TURBO SPIN` acelera a duração da rolagem no jogo base.
4. **Exibição de ganhos:** `[DOCUMENTADO — p. 3, p. 7]` Faixa abaixo do grid muda de vermelho (`FORTUNE OX FEATURE!`) para verde (`WIN 2,000.00`) ou roxo/magenta (`WIN 20,000.00` após `x10`), acompanhada de brilho nos símbolos vencedores.

## 2. Mecânica de Respin (`Fortune Ox Feature`)
- **Gatilho:** `[DOCUMENTADO — p. 3, p. 6]` Acionada aleatoriamente durante qualquer giro enquanto os cilindros estão rodando. Hit rate da feature: `0.77%` `[DOCUMENTADO — p. 4]`.
- **Sequência visual documentada (`p. 3, p. 6`):**
  1. O Boi salta da base inferior em forma dourada elétrica sobre o centro do palco (`p. 3, p. 6` esquerda).
  2. O topo muda para o banner `"RESPIN UNTIL WIN"` e a faixa inferior exibe `"FORTUNE OX FEATURE!"`.
  3. **Sincronia de cilindros (`p. 3, p. 6`):** Os cilindros **1 e 3 compartilham exatamente os mesmos símbolos** (`the first and third reel will share the same symbols`; na `p. 6` centro, ambos exibem 3 sacos da sorte idênticos enquanto a coluna central exibe 4 `WILD`).
  4. O cilindro central (coluna 2) recebe coluna de luz vertical intensa com símbolo `x10` translúcido enquanto gira (`p. 6` direita).
  5. **Loop garantido (`p. 3, p. 6`):** Todos os cilindros repetem o respin automaticamente **até que ocorra um ganho** (`all reels will respin until there is a win`).

## 3. Multiplicador `x10` e Celebrações (`p. 4, p. 7`)
- **Condição `x10`:** `[DOCUMENTADO — p. 7]` Quando um único símbolo (e/ou `Wild`) ocupa todas as **10 posições** da grade `3-4-3`, o prêmio total da rodada é multiplicado por `x10` (até `2000x` da aposta).
- **Sequência de aplicação (`p. 7`):**
  1. Tela exibe o ganho base (ex.: `WIN 2,000.00` em barra verde com 10 envelopes vermelhos preenchendo toda a grade `3-4-3`) e o selo gigante `"x10"` com lingote de ouro sobreposto ao centro.
  2. O prêmio é atualizado para `10x` (ex.: `WIN 20,000.00` em barra roxa/dourada) enquanto o Boi dourado comemora abaixo sobre os lingotes.
- **Faixas de Big Win:** `[DOCUMENTADO — p. 4]` `Big Win` (`x20–x35`, `1/132`), `Mega Win` (`x35–x50`, `1/1220`), `Super Mega Win` (`>= x50`, `1/409`).

## 4. Diretrizes de Implementação para Protótipo CORE_ZERO `[INFERIDO]`
- Tratar a assimetria `3-4-3` com máscaras individuais por coluna (`h_col2 = 4/3 * h_col1`) para manter o alinhamento diagonal das 10 linhas.
- Sob `prefers-reduced-motion`, substituir o salto do Boi dourado e o feixe pulsante da coluna 2 por mudança de destaque estática e transições curtas (`150ms–250ms`) `[INFERIDO]`.
- Em modo neutro CORE_ZERO (`14D`), animar apenas sequências sintéticas predefinidas sem aposta real.
