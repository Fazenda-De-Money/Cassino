# 02 — Composição de Cena: Ganesha Gold

## Geometria e Posição do Personagem
- **Grade principal:** `5 cilindros × 3 linhas` (`15` células visíveis, `243 Ways`, base bet `30`), cilindros giratórios padrão sem colapso/cascata `[DOCUMENTADO — p. 4, 7]`.
- **Posição do personagem:** **Ganesha centralizado no terço superior da viewport (acima do grid `5×3`)**, sentado em pose de bênção dentro de um pórtico de templo com duas colunas e tochas acesas nas laterais `[DOCUMENTADO — p. 3, 5, 6]`.
  - No **Main Game**, Ganesha ocupa toda a altura do nicho superior acima da faixa `WIN UP TO 243 WAYS!` `[DOCUMENTADO — p. 3, 5]`.
  - Nos **Free Spins**, uma mandala luminosa surge atrás de Ganesha e o **mostrador de multiplicador (`x2..x20`) + medidor de coleta de `3 Wilds`** sobrepõem a base do personagem `[DOCUMENTADO — p. 3, 6]`.
  - Nas telas dedicadas (`Capa`, `Splash`, `20 FREE SPINS!`), Ganesha ocupa o centro em tela cheia `[DOCUMENTADO — p. 1, 3, 5, 6]`.

## Diagrama ASCII da Cena (Main Game & Free Spins — 19.5:9 Portrait)
```text
+---------------------------------------------------+
|                   Ganesha Gold                    |
|  | Coluna |    [ Personagem Ganesha ]    | Coluna |
|  |  tocha |   (FS: Mandala + [ x2..x20 ])|  tocha |
|  |        |   (FS: [Wild] [==barra==] [x4])       |
|  +---------------------------------------------+  |
|  | WIN UP TO 243 WAYS!   /   WIN 1,350.00      |  |
|  +---------------------------------------------+  |
|  |   C1   |   C2   |   C3   |   C4   |   C5   |  |
|  | [ Q  ] | [ K  ] | [ J  ] | [ K  ] | [ A  ] |  |
|  | [Guir] | [ K  ] | [Mulh] | [ J  ] | [Diya] |  |
|  | [ K  ] | [ K  ] | [ A  ] | [ A  ] | [Guir] |  |
|  +---------------------------------------------+  |
|   (<-)    ( > )     ((  SPIN  ))     ($)    (=)   |
|         Spin Options            Bet €90.00        |
|   Balance €1,000.00                  Win €0.00    |
+---------------------------------------------------+
  * Wild aparece apenas em C2, C3 e C4 [DOCUMENTADO — p. 5, 7].
  * Em Free Spins, a linha dos botões dá lugar ao texto "REMAINING FREE SPIN: N"
    mantendo Balance e Win na linha inferior [DOCUMENTADO — p. 3, 6].
```

## Tabela de Camadas Z (Z-Order)
| Camada | Elemento Visual | Comportamento | Origem |
|---|---|---|---|
| `Z0` | Templo ensolarado ao fundo (Main) / nuvens violetas (banner FS) | Fundo atmosférico | `[DOCUMENTADO — p. 3, 5]` |
| `Z1` | Fundo mogno-escuro da grade `5×3` + mandala luminosa atrás de Ganesha (FS) | Mandala ativa no bônus | `[DOCUMENTADO — p. 3, 5, 6]` |
| `Z2` | Personagem Ganesha (topo) e símbolos dos 5 rolos (`5×3`) | Idle no topo; giro vertical nos rolos | `[DOCUMENTADO — p. 3, 5]` / `[INFERIDO]` |
| `Z3` | Colunas do templo, tochas laterais, moldura dourada e barra de coleta de `3 Wilds` | Atualiza ao coletar cada Wild | `[DOCUMENTADO — p. 3, 5, 6]` |
| `Z4` | Realce luminoso de `Scatter`/`Wild` e rótulos sobre os símbolos | Destaque em gatilhos e vitórias | `[DOCUMENTADO — p. 3, 6]` |
| `Z5` | Faixa de mensagem (`243 WAYS` / `WIN`) e dock inferior preto (`SPIN`, `Balance`, `Win`) | Fixo no rodapé | `[DOCUMENTADO — p. 3, 5]` |
| `Z6` | Modais: Splash (`p. 5`), `20 FREE SPINS!` (`p. 6`), `SUPER MEGA WIN` (`p. 3`), Menus (`p. 8`) | Ocupam tela cheia ou overlay central | `[DOCUMENTADO — p. 3, 5, 6, 8]` |

## Regiões Funcionais e Estados Visuais
- **Nicho do Personagem (`Z2/Z3`):** Serve como âncora temática no Main Game e transforma-se em HUD de progressão (`x2..x20` + barra de `3 Wilds`) nos Free Spins `[DOCUMENTADO — p. 3, 5, 6]`.
- **Faixa de Mensageria (`Z5`):** Alterna entre `WIN UP TO 243 WAYS!`, `4 TRIGGERS 15 FREE SPINS` e valores de ganho (`WIN 54.00`, `WIN 273.00`, `WIN 1,350.00`) `[DOCUMENTADO — p. 3, 5, 6]`.
- **Estado Free Spins:** Substitui os botões de aposta/giro por `REMAINING FREE SPIN: N`, preservando `Balance` e `Win` na linha inferior `[DOCUMENTADO — p. 3, 6]`.
