# 04 — Especificação de Animação: Wild Bandito

## Máquina de Estados Visuais
```text
[Splash] --fade-out--> [Main Idle (x1)] --SPIN/<Space>--> [Spinning]
   ^                                                           |
   | (Collect)                                    (Parada / Tap-to-Stop)
[Total Win Modal] <--(FS=0)-- [Free Spins Active]              v
   ^                               ^                     [Win Evaluation]
   +--- [12 Free Spins Won] <------+---(3+ Scatters)           |
                                        (Não vence) <----------+
                                            |            (Vence + Cascata)
                                            v                  v
                                       [Main Idle] <-- [Explode -> Cascade -> +1 Mult / GF->Wild]
```
- Fluxo derivado diretamente das descrições e telas sequenciais das páginas 3, 5, 6, 7, 8, 9 e 10 `[DOCUMENTADO — p. 3, 5..10]` / `[INFERIDO]`.

## Ciclo de Giro, Explosão e Cascata
- **Splash → Main Game:** A Splash Screen (`p. 5`) faz fade-out automático para liberar o palco `5×4` `[DOCUMENTADO — p. 5]`.
- **Giro e Parada Antecipada:** `Standard Spinning Reels` disparam ao tocar `SPIN` ou pressionar `<Space>` (PC); tocar novamente em `SPIN` ou na área do jogo para os rolos antes do tempo; `TURBO SPIN` reduz o tempo de giro no Main Game `[DOCUMENTADO — p. 4, 10]`.
- **Explosão e Queda (`Cascade Down`):** Após pagar os ganhos `1,024 ways`, todos os símbolos vencedores explodem e os acima descem para preencher as lacunas, avaliando novas combinações em loop `[DOCUMENTADO — p. 6, 7, 9]`.

## Mecânicas Animadas Específicas
- **Conversão `Gold Framed → Wild` (`p. 6`):**
  - Qualquer `Gold Framed Symbol` em `C2, C3, C4` participante de vitória explode e, após os novos símbolos caírem em cascata, reaparece convertido em `Wild` na nova rodada `[DOCUMENTADO — p. 6]`.
  - Exemplo documentado (`p. 6–7`): molduras douradas em `C2/C3/C4` formam vitória e convertem-se em `Wild` empilhados no cilindro `3` (`WIN 378.00` em `x7`) `[DOCUMENTADO — p. 6, 7]`.
- **Incremento Progressivo do Multiplicador (`p. 3, 7, 8`):**
  - Todo giro no Main Game e o início dos Free Spins começam em `x1` `[DOCUMENTADO — p. 3, 7, 8]`.
  - Havendo vitória, após pagamento e queda em cascata, o multiplicador incrementa `+1` e o trilho superior gira para o próximo medalhão (`x1 → x3 → x7` na `p. 7`; `x2 → x11 → x22` na `p. 3, 8`) `[DOCUMENTADO — p. 3, 7, 8]`.
  - Nos Free Spins (`3+ Scatters` = `12+` giros, retriggerável), o cilindro `3` inteiro nasce com molduras douradas (exceto Wild/Scatter) e o multiplicador acumula até o popup `TOTAL WIN` (`SHARE` / `COLLECT`) `[DOCUMENTADO — p. 3, 8]`.

## Microinterações e Lacunas
- **Efeitos ambientais:** Chamas nas velas da base e velas extras acesas no cabeçalho durante Free Spins; escurecimento de não-vencedores e brilho dourado nas células pagantes `[DOCUMENTADO — p. 3, 6, 8]` / `[INFERIDO]`.
- **Feedback de botões:** Controles `-`, `+` e `AUTO` ficam esmaecidos durante o giro/cascata `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]`.
- **Durações em `ms`, curvas `easing` e taxa de quadros (`fps`):** `[NÃO DOCUMENTADO]`.
