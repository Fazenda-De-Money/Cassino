# 04 — Especificação de Animação: Pinata Wins

## Máquina de Estados Visuais
```text
[Splash] --fade-out--> [Main Idle] --SPIN/<Space>/FeatureBuy--> [Spinning / BonusBuy]
   ^                                                                   |
   | (OK / Fim)                                           (Parada / Tap-to-Stop)
[Max Win 5000x / Bonus End] <--(FS=0 / Cap)-- [Free Spins Active]      v
   ^                                               ^             [Payline Eval (20)]
   +--- [15 FreeSpins (START)] <-------------------+---(3+ Scatters)   |
                                                        (Não vence) <--+
                                                            |    (Vence + Cascata)
                                                            v          v
                                                     [Main Idle] <-- [Explode -> Cascade -> GF->Wild + Coleta Piñata]
```
- Fluxo derivado das sequências visuais e regras das páginas 3, 4, 5, 6, 7, 8, 9, 10 e 11 `[DOCUMENTADO — p. 3..11]` / `[INFERIDO]`.

## Ciclo de Giro, Paylines e Colapso (`Collapsing Reels`)
- **Splash → Main Game:** Fade-out da Splash Screen com a personagem e piñata de burrinho revela o grid `5×3` `[DOCUMENTADO — p. 5]`.
- **Giro e Parada Antecipada:** Acionado por `SPIN` ou `<Space>` (PC); tocar no botão `SPIN` ou na área do jogo para os rolos antes do tempo; `TURBO SPIN` reduz a duração no Main Game `[DOCUMENTADO — p. 4, 11]`.
- **Destaque de Payline + Explosão:** Linhas vencedoras (`01..20`) iluminam-se com traços azul-dourados conectando os símbolos e exibindo o ganho da linha (`25.00`, `40.00`), seguidas de explosão e queda dos símbolos superiores `[DOCUMENTADO — p. 3, 6, 7, 10]`.

## Mecânica Animada Principal: Gold Frame + Coleta na Piñata
- **Transformação em `Wild` (`p. 6`):** Qualquer `Gold Framed Symbol` em `C2, C3, C4` envolvido em vitória na rodada anterior transforma-se em símbolo `Wild` após a queda em cascata `[DOCUMENTADO — p. 6]`.
- **Coleta e Soma de Multiplicadores (`p. 3, 6, 7`):**
  - Se o `Gold Framed Symbol` vencedor possuir multiplicador (`x2..x100`), o valor é coletado até a Piñata no topo (feixe luminoso visível na `p. 3, 7`), somando ao total exibido (`x8` na `p. 6`; `x80 → +x2 → x82` na `p. 7`; `x10 → +x100 → x110` na `p. 3`) `[DOCUMENTADO — p. 3, 6, 7]`.
  - **Main Game:** Ao fim do giro (após todas as cascatas), o ganho total é multiplicado pelo total coletado (`10.00 → 50.00 → 125.00` na `p. 7`) `[DOCUMENTADO — p. 3, 7]`.
  - **Free Spins (`p. 8`):** A Piñata muda para estrela e **os multiplicadores coletados permanecem acumulados no topo até o fim do recurso** (`x8 → +x2 → x10` na `p. 8`) `[DOCUMENTADO — p. 8]`.
- **Teto e Celebração (`p. 8, 9`):** `Super Mega Win` traz a jovem mexicana no topo sobre moldura dourada (`18,400.00`) com confetes; ao atingir `5000x`, o giro encerra imediatamente com modal `"The maximum win limit has been reached!"` `[DOCUMENTADO — p. 8, 9]`.

## Lacunas Documentais
- Tempos exatos em `ms`, curvas `easing`, física pendular da piñata e taxa de quadros (`fps`): `[NÃO DOCUMENTADO]`.
