# 04 — Especificação de Animação: Mahjong Ways (`pgsoft/mahjong-ways`)

## 1. Ciclo de Giro e Cascata
1. **Giro padrão (`Standard Spinning Reels`)**: Acionado por `SPIN` (ou `<Space>` / segurar `<Space>` no PC); `TURBO SPIN` reduz a duração do giro no Main Game `[DOCUMENTADO — pp. 4, 10]`.
2. **Parada antecipada**: Tocar no botão `SPIN` ou na área de jogo durante o giro para os rolos imediatamente `[DOCUMENTADO — p. 10]`.
3. **Destaque de vitória e escurecimento**: Na rodada vencedora (`1024 ways`, exemplo `1 x 3 x 2 = 6` na `p. 9`), peças não envolvidas escurecem significativamente enquanto as peças vencedoras recebem borda luminosa e brilho branco-dourado `[DOCUMENTADO — pp. 6, 7, 9]`.
4. **Explosão e cascata**: Após o pagamento, os símbolos vencedores explodem e os acima caem (`cascade down`) para formar nova rodada até não haver mais combinações `[DOCUMENTADO — pp. 6, 9]`.

## 2. Máquina de Estados de Features e Multiplicador
| Evento / Feature | Sequência Visual Observada | Origem |
|---|---|---|
| **Gold Plated -> Wild** | Peças douradas envolvidas em vitória nos rolos `2..4` explodem deixando nuvem de faíscas douradas e transformam-se em lingote `WILD` antes da avaliação da rodada seguinte | `[DOCUMENTADO — p. 6]` |
| **Escalada da Barra de Multiplicadores (Base)** | Começa em `x1`; cada cascata consecutiva ilumina e amplia o próximo degrau acima da grade: `x1 -> x2 -> x3 -> x5` (4ª rodada em diante permanece em `x5`) | `[DOCUMENTADO — p. 7]` |
| **Gatilho e Loop de Free Spins** | 3+ Scatters (`胡`) em qualquer posição acendem em fogo dourado (`p. 8`) -> tela `FREE SPINS WON 12` (`ALL MULTIPLIERS DOUBLED!`) + `START` -> barra superior dobra para `x2, x4, x6, x10`; cada cascata avança `x2 -> x4 -> x6 -> x10` | `[DOCUMENTADO — pp. 3, 8]` |
| **Retrigger & Celebrações** | Free Spins podem ser reativados (`+12` / `+2` por Scatter extra, visto até `REMAINING FREE SPIN : 40` na `p. 8`); ganhos altos exibem `SUPER MEGA WIN` com moedas e peças voando; encerramento mostra `TOTAL WIN` + `COLLECT` | `[DOCUMENTADO — pp. 4, 8]` |

## 3. Parâmetros de Economia Ligados à Animação
- **Tiers de celebração**: `Big Win` (`x20` a `x35`), `Mega Win` (`x35` a `x50`), `Super Mega Win` (`x50` e acima — `1/287`, `1/970`, `1/1222`) `[DOCUMENTADO — p. 4]`.
- **Hit Rates**: `28.54%` geral (`28.05%` Main Game / `0.49%` Free Spins Feature) `[DOCUMENTADO — p. 4]`.
- **Transição Splash -> Main Game**: `fade-out` da splash screen (`"when the splash screen fades out"`) `[DOCUMENTADO — p. 5]`.

## 4. Lacunas de Especificação Temporal
- **Tempos exatos (ms), curvas de easing, FPS e atraso sequencial entre os 5 cilindros**: `[NÃO DOCUMENTADO]` no PDF oficial.
- **Duração do `TURBO SPIN` e velocidade da queda em cascata**: `[NÃO DOCUMENTADO]`.
- **Tempo de contagem do rollup de `WIN` / `TOTAL WIN`**: `[NÃO DOCUMENTADO]`.
- **Feature Buy**: Inexistente neste título `[DOCUMENTADO — pp. 1–10]`.
