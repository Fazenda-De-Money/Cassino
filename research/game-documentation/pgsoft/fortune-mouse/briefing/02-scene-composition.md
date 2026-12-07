# 02 — Composição de Cena: Fortune Mouse

## 1. Geometria de Grade e Particularidade Cênica
- **Grade Base:** `3 cilindros × 3 linhas` (`Standard Spinning Reels`) com `5 linhas de pagamento` `[DOCUMENTADO — p. 4, 8]`.
- **Diferencial de Posição do Personagem:** Ao contrário de outros títulos 3×3 da linha Fortune, no **Main Game** o Rato da Fortuna fica **ABAIXO da grade** (área central inferior, entre os pilares vermelhos); na **Fortune Mouse Feature**, o personagem **migra para o TOPO sobre o telhado verde-esmeralda** enquanto a placa `Respin Until Win` assume a zona inferior `[DOCUMENTADO — p. 3, 5, 6]`.

## 2. Diagrama de Cena — Main Game (1080×2340, 19.5:9)
```text
+--------------------------------------------------+
| [Cerejeiras / Fundo Solar]                       |  z0-z1
|      _.-^-._  [Fortune Mouse]  _.-^-._           |  Telhado verde/ouro
+--------------------------------------------------+
| 4 | [Reel 1] | [Reel 2] | [Reel 3] | 5           |  z2-z3
| 2 |  (3x3)   |  (3x3)   |  (3x3)   | 2           |  Marcadores 1..5
| 1 |          |          |          | 1           |  nas colunas lat.
| 3 |          |          |          | 3           |
| 5 |          |          |          | 4           |
+--------------------------------------------------+
|  [Banner: Reels respin until win / WIN 750.00]   |  z5 Faixa evento
+--------------------------------------------------+
|  ||  [Rato da Fortuna sobre moedas]         ||   |  z4 Mascote +
|  ||  (Pilar Esq.)         (Pilar Dir.)      ||   |  pilares fogos
+--------------------------------------------------+
| [Wallet €223,207.90] [Bet €250.00] [Win €0.00]   |  z6 Telemetria
+--------------------------------------------------+
|  (TURBO)   (-)    ( SPIN )    (+)   (AUTO)  [=]  |  z6 Controles
+--------------------------------------------------+
```

## 3. Diagrama de Cena — Fortune Mouse Feature (Respin)
```text
+--------------------------------------------------+
|           [Rato segurando o telhado]             |  z4 Topo ativo
|      _.-^-._  (telhado verde/ouro)  _.-^-._      |
+--------------------------------------------------+
| 4 | [Respin] | [ WILD ] | [Respin] | 5           |  z2-z3 Reel 2
| 2 | [Reel 1] | [ WILD ] | [Reel 3] | 2           |  travado c/
| 1 | [      ] | [ WILD ] | [      ] | 1           |  3 Wilds
+--------------------------------------------------+
|         [Banner: Fortune Mouse Feature!]         |  z5
|         [   Placa: Respin Until Win   ]          |  z5 Substitui rato
+--------------------------------------------------+
| [Wallet]         [Bet]             [Win]         |  z6
| (TURBO)   (-)    ( SPIN )    (+)   (AUTO)  [=]   |  z6
+--------------------------------------------------+
```

## 4. Tabela de Camadas Z (Z-Order)
| Camada | Elemento Visual | Visibilidade por Estado | Status |
| :--- | :--- | :--- | :--- |
| `z0` | Céu luminoso, cerejeiras e folhagem | Permanente ao fundo | `[DOCUMENTADO — p. 5]` |
| `z1` | Telhado pagode, pilares laterais, fogos | Permanente (moldura cênica) | `[DOCUMENTADO — p. 5, 6]` |
| `z2` | Fundo creme dos cilindros + 9 células | Permanente sob símbolos | `[DOCUMENTADO — p. 5]` |
| `z3` | Símbolos em rotação + moldura de ganho | Main Game & Feature | `[DOCUMENTADO — p. 5, 6]` |
| `z4` | Mascote Rato (base no Main; topo na Feature) | Muda posição conforme estado | `[DOCUMENTADO — p. 5, 6]` |
| `z5` | Banner de mensagem + placas de prêmio | Dinâmico por estado | `[DOCUMENTADO — p. 5, 6, 7]` |
| `z6` | Barra de telemetria + controles + menu `≡` | Permanente no rodapé | `[DOCUMENTADO — p. 5, 9]` |
| `z7` | Overlays (`Super MegaWin`, `Auto Spin`, `Rules`) | Modal quando ativo | `[DOCUMENTADO — p. 7, 9]` |
| `z-index` | Valores numéricos exatos de engine | Não especificados no PDF | `[NÃO DOCUMENTADO]` |
