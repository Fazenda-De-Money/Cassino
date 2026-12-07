# 02 — Composição de Cena: Pinata Wins

## Geometria e Posição do Personagem
- **Grade principal:** `5 cilindros × 3 linhas` (`15` células visíveis, `20` linhas de pagamento fixas, *Collapsing Reels*) `[DOCUMENTADO — p. 4, 10]`.
- **Posição da personagem vs. Piñata de topo:**
  - A **jovem mexicana** de vestido colorido aparece na Capa (`p. 1`), Splash Screen (`p. 5`), banner `15 FreeSpins` (`p. 8`), celebração `Super Mega Win 18,400.00` (`p. 8`) e como **símbolo `Wild`** nos rolos (`p. 5, 10`), **não** permanecendo fixa acima do grid durante os giros `[DOCUMENTADO — p. 1, 5, 8, 10]`.
  - **Centralizada no terço superior acima do grid** fica a **Piñata suspensa por corda** (burrinho no Main Game; estrela nas Free Spins), ladeada por bandeirinhas *papel picado* e flores *cempasúchil*, servindo como **acumulador visual de multiplicadores** (`x8..x110`) `[DOCUMENTADO — p. 3, 5, 8]`.

## Diagrama ASCII da Cena (Main Game & Free Spins — 19.5:9 Portrait)
```text
+---------------------------------------------------+
|  [ Bandeirinhas Papel Picado + Céu Festivo ]      |
|        ( Corda ) -> [ Piñata Burrinho ]           |
|                      [    x80 / x110   ]          |
|  +-- flores -----------------------------------+  |
|  |   C1   |   C2   |   C3   |   C4   |   C5   |  |
|  | [Taco] | [ J  ] | [ K* ] | [Pim ] | [ A  ] |  |
|  | [Pim ] | [ K  ] | [Cal*] | [Cal ] | [Pim ] |  |
|  | [ A  ] | [Mar ] | [ A* ] | [Taco] | [Taco] |  |
|  +--------------------------------------------+  |
|              [ Feature Buy (badge) ]              |
|  (Maraca)  [ Win up to x5000! / Win 95.00 ]  (Mar)|
|  [Saldo: 36,364.18]  [Bet: 100.00]  [Win: 0.00]   |
|  (TURBO)   ( - )    ((  SPIN  ))   ( + )  (AUTO) =|
+---------------------------------------------------+
  * C2, C3 e C4 recebem Gold Framed Symbols com badge de multiplicador (x2..x100).
  * Em Free Spins: Piñata muda para Estrela, céu escurece para entardecer roxo,
    Feature Buy oculta-se e o dock inferior dá lugar a "Remaining Free Spin: N"
    [DOCUMENTADO — p. 3, 5, 8, 9].
```

## Tabela de Camadas Z (Z-Order)
| Camada | Elemento Visual | Comportamento | Origem |
|---|---|---|---|
| `Z0` | Rua colonial mexicana e céu (claro no Main; entardecer roxo no FS) | Fundo desfocado estático | `[DOCUMENTADO — p. 5, 8]` |
| `Z1` | Painel escuro da grade `5×3` | Base contrastante dos rolos | `[DOCUMENTADO — p. 3, 5]` |
| `Z2` | Símbolos regulares, *papel picado*, `Wild`, `Scatter` e `Gold Framed` (+ badge `xN`) | Explosão e cascata vertical | `[DOCUMENTADO — p. 6, 7, 10]` |
| `Z3` | Traços luminosos de payline (`01..20`), valor da linha e feixes de coleta para o topo | Ativos durante vitória/coleta | `[DOCUMENTADO — p. 3, 6, 7]` |
| `Z4` | Bandeirinhas, flores *cempasúchil* e Piñata suspensa exibindo `xN` total | Atualiza a cada coleta | `[DOCUMENTADO — p. 3, 6, 7]` |
| `Z5` | Botão `Feature Buy`, faixa com maracas, telemetria e dock inferior (`SPIN`) | Fixo no Main Game | `[DOCUMENTADO — p. 5, 9, 11]` |
| `Z6` | Modais: Splash (`p. 5`), `15 FreeSpins`, `Super Mega Win` (`p. 8`), `Feature Buy`, `Max Win` (`p. 9`) | Sobrepõem o palco completo | `[DOCUMENTADO — p. 5, 8, 9]` |

## Regiões Funcionais e Estados Visuais
- **Piñata de Topo (`Z4`):** No Main Game é um burrinho colorido que reseta seu multiplicador a cada giro; no Free Spins transforma-se em piñata estrela e mantém a soma acumulada até o fim do bônus `[DOCUMENTADO — p. 3, 7, 8]`.
- **Faixa de Ação (`Z5`):** Exibe o botão compacto `Feature Buy` sobre a faixa turquesa (`Win up to x5000!` / `Get Wild with Gold Framed symbols!` / `Win X.XX`) fora do bônus `[DOCUMENTADO — p. 5, 7, 9]`.
- **Estado Free Spins:** Oculta `Feature Buy` e controles de giro, substituindo o dock por `Remaining Free Spin: N` acima da barra numérica `[DOCUMENTADO — p. 8]`.
