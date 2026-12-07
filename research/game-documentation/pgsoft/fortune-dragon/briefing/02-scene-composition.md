# 02 — Composição de Cena: Fortune Dragon

## 1. Geometria de Grade e Arquitetura Dual de Cena
- **Grade Base:** `3 cilindros × 3 linhas` (`Standard Spinning Reels`) com `5 linhas de pagamento` `[DOCUMENTADO — p. 4, 10]`.
- **Diferencial Mecânico-Visual:** Possui um **Multiplier Reel adicional abaixo da grade 3×3** no Main Game; ao disparar a **Fortune Dragon Feature** (8 Fortune Spins), **o Multiplier Reel expande para 3 posições e migra para o TOPO acima da grade**, enquanto os controles inferiores cedem lugar ao contador `Fortune Spin` `[DOCUMENTADO — p. 3, 6, 7]`.

## 2. Diagrama de Cena — Main Game (1080×2340, 19.5:9)
```text
+--------------------------------------------------+
| [Barra fina: Fortune Dragon | Net / Hora]        |  z6 Status topo
|  (Nuvens roxas / Pagode neon ao fundo)           |  z0-z1
+--------------------------------------------------+
| 4 | [Reel 1] | [Reel 2] | [Reel 3] | 5           |  z2-z3 Grade 3x3
| 2 |          |          |          | 2           |  Marcadores 1..5
| 1 |          |          |          | 1           |  nas bordas lat.
| 3 |          |          |          | 3           |
| 5 |          |          |          | 4           |
+--------------------------------------------------+
| [Multiplier Reel]   [Dragão]   [SURE WIN OFF/ON] |  z4 Rolo mult.
|   (blank/x2/x5/x10) (à dir.)   (badge aposta 5x) |     + mascote
+--------------------------------------------------+
| [  Ticker: FORTUNE DRAGON FEATURE... / WIN   ]   |  z5 Faixa azul/roxa
| [Wallet 90,076.50] [Bet 250.00] [Win 0.00]       |  z6 Telemetria
+--------------------------------------------------+
|  (TURBO)   (-)    ( SPIN )    (+)   (AUTO)  [=]  |  z6 Controles base
+--------------------------------------------------+
```

## 3. Diagrama de Cena — Fortune Dragon Feature (8 Fortune Spins)
```text
+--------------------------------------------------+
| [Portal Solar Dourado]           [Dragão Topo]   |  z1/z4
|         [ x5 ]   [ x10 ]   [ x2 ]   -> (x17)     |  z4 Multiplier Reel
+--------------------------------------------------+     expandido (topo)
| 4 | [Reel 1] | [Reel 2] | [Reel 3] | 5           |  z2-z3 Grade 3x3
| 2 |          |          |          | 2           |
| 1 |          |          |          | 1           |
+--------------------------------------------------+
| [    TOTAL WIN 3,400.00 / WIN 200.00         ]   |  z5 Faixa prêmio
| [Wallet]         [Bet]             [Win]         |  z6 Telemetria
+--------------------------------------------------+
|              Fortune Spin:  4                    |  z6 Substitui botões
+--------------------------------------------------+     de giro no rodapé
```

## 4. Tabela de Camadas Z (Z-Order)
| Camada | Elemento Visual | Visibilidade por Estado | Status |
| :--- | :--- | :--- | :--- |
| `z0` | Céu violeta/magenta, raios e silhueta de pagode | Permanente ao fundo | `[DOCUMENTADO — p. 5, 7]` |
| `z1` | Nuvens estilizadas, moldura neon e portal solar | Portal solar ativo na Feature | `[DOCUMENTADO — p. 5, 7]` |
| `z2` | Trilho escuro da grade 3×3 + marcadores `1..5` | Permanente | `[DOCUMENTADO — p. 5, 6]` |
| `z3` | Símbolos, conexões de linha e multiplicador pop-up | Main Game & Feature | `[DOCUMENTADO — p. 6, 8]` |
| `z4` | Dragão + Multiplier Reel (base: baixo; Feature: topo) | Reposicionamento entre modos | `[DOCUMENTADO — p. 6, 7]` |
| `z5` | Badge `SURE WIN`, balão Bet `5x`, faixa `WIN / TOTAL WIN` | `SURE WIN` apenas no Main Game | `[DOCUMENTADO — p. 7, 8]` |
| `z6` | Barra de telemetria + controles (ou `Fortune Spin: N`) | Rodapé adaptativo por modo | `[DOCUMENTADO — p. 6, 7]` |
| `z7` | Modais (`8 Fortune Spins` intro, `Max Win Limit` OK) | Modal bloqueante quando ativo | `[DOCUMENTADO — p. 7, 9]` |
| `z-index` | Valores numéricos exatos de engine | Não especificados no PDF | `[NÃO DOCUMENTADO]` |
