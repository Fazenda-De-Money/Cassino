# 04 — Especificação de Animação: Ganesha Gold

## Máquina de Estados Visuais
```text
[Splash] --fade-out--> [Main Idle] --SPIN/<Space>--> [Spinning]
   ^                                                     |
   |                                        (Parada / Tap-to-Stop)
[Bonus End] <--(FS=0)-- [Free Spins Active]              v
   ^                        ^                      [Win Evaluation (243 Ways)]
   +--- [20 Free Spins!] <--+---(3/4/5 Scatters)         |
                             (Wild -> Coleta 3x -> +2)   v
                                                   [Main Idle / Celebração]
```
- Fluxo derivado das sequências visuais e regras das páginas 3, 4, 5, 6, 7 e 8 `[DOCUMENTADO — p. 3..8]` / `[INFERIDO]`.

## Fluxo de Transição e Ciclo de Giro (Sem Cascata)
- **Splash → Main Game:** Fade-out da Splash Screen vertical (`p. 5`) revela Ganesha no arco do templo acima da grade `5×3` `[DOCUMENTADO — p. 5]`.
- **Giro e Parada Antecipada:** `Standard Spinning Reels` disparam por `SPIN` ou `<Space>` (PC); toque no botão `SPIN` ou na área do jogo para os rolos imediatamente; `TURBO SPIN` reduz a duração no Main Game `[DOCUMENTADO — p. 4, 8]`.
- **Avaliação direta `243 Ways`:** Sem explosão ou colapso — os símbolos vencedores permanecem fixos nas células com realce luminoso enquanto símbolos não-vencedores escurecem (`p. 3, 6`) `[DOCUMENTADO — p. 4, 6]` / `[INFERIDO]`.

## Mecânica Animada Principal: Coleta de Wilds (`x2 → x20`)
- **Gatilho (`p. 3, 5, 6`):** `3, 4 ou 5 Scatters` brilham com aura rosa-dourada e rótulo `Scatter` ampliado, disparando `12, 15 ou 20` Free Spins na tela roxa de nuvens (`Collect 3 Wild To Increase Multiplier! X2, X4, X6, X8... X20`, botão `START`) `[DOCUMENTADO — p. 3, 5, 6]`.
- **Progressão do Multiplicador (`p. 3, 6`):**
  - Inicia em `x2` com a mandala dourada acesa atrás de Ganesha e barra exibindo `Wild` à esquerda e próximo degrau `x4` à direita `[DOCUMENTADO — p. 3, 6]`.
  - Cada `Wild` que aterrissa nos cilindros `2, 3 ou 4` é coletado para a barra de progresso; ao completar `3 Wilds`, a barra preenche, o multiplicador sobe `+2` (`x2 → x4 → ... → x20`) e o contador reseta para zero `[DOCUMENTADO — p. 3, 6]`.
  - Exemplos observados: barra quase completa em `x18` com `WIN 54.00` (`p. 3`), `x2` com `WIN 273.00` (`p. 6`), e teto `x20 MAX` com três `Wilds` na linha central pagando `WIN 1,350.00` (`p. 6`) `[DOCUMENTADO — p. 3, 6]`.
- **Celebração (`p. 3`):** `SUPER MEGA WIN` exibe mandala vermelho-dourada concêntrica girando atrás do valor `27,000.00`, mantendo o contador `REMAINING FREE SPIN: 8` no rodapé `[DOCUMENTADO — p. 3]`.

## Lacunas Documentais
- Durações exatas em `ms` do giro base/turbo, curva `easing` da parada, animação de voo do `Wild` até a barra e FPS das chamas/mandala: `[NÃO DOCUMENTADO]`.
