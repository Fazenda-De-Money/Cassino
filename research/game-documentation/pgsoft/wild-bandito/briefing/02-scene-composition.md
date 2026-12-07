# 02 — Composição de Cena: Wild Bandito

## Geometria e Posição do Personagem
- **Grade principal:** `5 cilindros × 4 linhas` (`20` células visíveis, `1.024 ways`, base bet `20`), com explosão de vencedores e cascata vertical `[DOCUMENTADO — p. 4, 9]`.
- **Posição do personagem:** **Ausente como mascote animado fixo acima ou ao lado do grid no Main Game.**
  - O esqueleto mariachi aparece em corpo inteiro na Capa (`p. 1`), na Splash Screen tocando violão com pistola (`p. 5`), no banner `12 FREE SPINS WON` e no banner `TOTAL WIN` (`p. 8`), além de ser o símbolo de maior pagamento nos cilindros (`p. 9`) `[DOCUMENTADO — p. 1, 5, 8, 9]`.
  - No cabeçalho do gameplay há apenas o **emblema estático da caveira de sombreiro com revólveres cruzados**, posicionado logo abaixo do trilho circular de multiplicadores `[DOCUMENTADO — p. 3, 5, 6, 7]`.

## Diagrama ASCII da Cena (Main Game & Free Spins — 19.5:9 Portrait)
```text
+---------------------------------------------------+
|   [ Fundo: Viela noturna roxa/magenta desfocada ] |
|      ( x0 )     ((  x1  ))     ( x2 )  <- Trilho  |
|           [ Emblema Caveira + Revólveres ]        |
|  +---------------------------------------------+  |
|  | WIN UP TO 1,024 WAYS!  /  WIN 378.00        |  |
|  +---------------------------------------------+  |
|  |   C1   |   C2   |   C3   |   C4   |   C5   |  |
|  |  [10]  |  [Q*]  |  [K*]  |  [10]  |  [ A ] |  |
|  |  [ J]  |  [A*]  |  [W ]  |  [Q*]  |  [ K ] |  |
|  |  [10]  |  [K*]  |  [W ]  |  [A*]  |  [ Q ] |  |
|  |  [ J]  |  [10]  |  [A*]  |  [K ]  |  [ J ] |  |
|  +--/\-------------------------------------/\--+  |
|    vela                                   vela    |
|  [Saldo: 22,313.33]  [Bet: 20.00]  [Win: 0.00]    |
|  (TURBO)   ( - )    ((  SPIN  ))   ( + )  (AUTO) =|
+---------------------------------------------------+
  * C2, C3 e C4 recebem Gold Framed Symbols; em Free Spins, TODO C3 (exceto
    Wild/Scatter) nasce Gold Framed e o cabeçalho acende velas extras.
  * Em Free Spins, o dock de botões é substituído pelo painel verde-escuro
    ornamentado "REMAINING FREE SPIN: N" acima da barra numérica [p. 3, 8].
```

## Tabela de Camadas Z (Z-Order)
| Camada | Elemento Visual | Comportamento | Origem |
|---|---|---|---|
| `Z0` | Cenário noturno de praça/viela festiva | Fundo desfocado estático | `[DOCUMENTADO — p. 5]` / `[INFERIDO]` |
| `Z1` | Painel escuro translúcido da grade `5×4` | Enquadra as 20 células | `[DOCUMENTADO — p. 5, 6]` |
| `Z2` | Símbolos regulares, `Wild`, `Scatter` e `Gold Framed` | Giro, explosão e cascata | `[DOCUMENTADO — p. 6, 9]` |
| `Z3` | Halo luminoso de vitória, explosão e conversão `Gold Frame → Wild` | Sobrepõe células vencedoras | `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]` |
| `Z4` | Moldura metálica/madeira, velas na base e faixa `WIN / WAYS` | Estrutura fixa do palco | `[DOCUMENTADO — p. 5, 6]` |
| `Z5` | Cabeçalho com emblema de caveira e trilho de multiplicadores (`x1..x22+`) | Desliza `+1` a cada cascata | `[DOCUMENTADO — p. 3, 7, 8]` |
| `Z6` | Faixa `Balance / Bet / Win` e dock inferior (`TURBO`, `-`, `SPIN`, `+`, `AUTO`, `=`) | Interativo no Main Game | `[DOCUMENTADO — p. 5, 10]` |
| `Z7` | Overlays: Splash (`p. 5`), `12 FREE SPINS WON` (`p. 8`), `TOTAL WIN` (`p. 8`), Menus (`p. 10`) | Bloqueiam o palco abaixo | `[DOCUMENTADO — p. 5, 8, 10]` |

## Regiões Funcionais e Estados Visuais
- **Cabeçalho (`Z5`):** Exibe simultaneamente o multiplicador atual ao centro (`x1`) e os adjacentes (`∞`/`x0` à esquerda, `x2` à direita), antecipando o próximo degrau `[DOCUMENTADO — p. 5, 6]`.
- **Faixa de Mensageria (`Z4`):** Alterna entre `WIN UP TO 1,024 WAYS!`, `GUARANTEED GOLD FRAMED SYMBOLS` e valores de ganho (`WIN 18.00`, `WIN 378.00`) `[DOCUMENTADO — p. 5, 6, 7]`.
- **Estado Main Game vs. Free Spins:** No bônus, velas laterais acendem no topo, a coluna `C3` fica dourada por inteiro e o dock de controle dá lugar ao contador `REMAINING FREE SPIN: N` `[DOCUMENTADO — p. 3, 8]`.
