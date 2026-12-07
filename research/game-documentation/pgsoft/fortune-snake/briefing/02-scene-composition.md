# 02 — Composição de Cena: Fortune Snake

## 1. Geometria de Grade Assimétrica (3-4-3) e Posição do Mascote
- **Grade Assimétrica:** `3 cilindros` com **3 linhas nos cilindros 1 e 3, e 4 linhas no cilindro 2 central** (`3-4-3` em cruz/degrau) e `10 linhas de pagamento` `[DOCUMENTADO — p. 4, 9]`.
- **Posição Dual do Personagem:**
  - **No Topo:** A cobra fica posicionada sobre o palco acima dos cilindros 1 e 3, contornando o topo saliente do cilindro 2 (na Feature usa óculos escuros e boné) `[DOCUMENTADO — p. 5, 6, 7]`.
  - **No Cilindro 2 (Stacked Wild):** Quando 4 Wilds caem no cilindro central, a cobra se ergue em corpo inteiro **dentro das 4 linhas do cilindro 2** com microfone e badge `x10` `[DOCUMENTADO — p. 5, 6]`.

## 2. Diagrama de Cena — Main Game & Stacked Wild (1080×2340, 19.5:9)
```text
+--------------------------------------------------+
| [Status: Fortune Snake | Hora]                   |  z6
| [Cobra Topo Esq.]    [Topo Reel 2]  [Cauda Dir.] |  z4 Mascote topo
+--------------------------------------------------+
| 2 | [Reel 1] |  [  Reel 2  ]  | [Reel 3] | 2     |  z2-z3
| 3 |  (3 lin) |  [ (4 lin)  ]  |  (3 lin) | 4     |  Marcadores
| 1 |          |  [ Cobra/   ]  |          | 1     |  laterais 1..10
| 6 |          |  [ Stacked  ]  |          | 6     |  nos trilhos
| 7 |          |  [ Wild x10 ]  |          | 8     |  esq. e dir.
| 4 |          |  [  WILD    ]  |          | 3     |
| 5 |          |                |          | 5     |
|10 |          |                |          | 10    |
| 8 |          |                |          | 7     |
| 9 |          |                |          | 9     |
+--------------------------------------------------+
|                     [ON/OFF] [BONUS BET]         |  z5 Toggle 1.5x
| [Banner: Fortune Snake Feature... / Win 180.00]  |  z5 Faixa verde/ouro
+--------------------------------------------------+
| [Wallet 7,686,778.42] [Bet 200.00] [Win 0.00]    |  z6 Telemetria
+--------------------------------------------------+
|  (TURBO)   (-)    ( SPIN )    (+)   (AUTO)  [=]  |  z6 Base azul/ouro
+--------------------------------------------------+
```

## 3. Diagrama de Cena — Fortune Snake Feature (Respin)
```text
+--------------------------------------------------+
| [Palco Neon]        [Cobra c/ óculos escuros]    |  z4 Topo Feature
+--------------------------------------------------+
|   [Reel 1: Símbolo]  | [Reel 2: 4x WILD] | [R3]  |  z2-z3 Símbolos
|   [   ou branco   ]  | [ ou branco/x10 ] |       |  travados (sticky)
+--------------------------------------------------+
| [     Banner: Fortune Snake Feature            ] |  z5
| [     Respin when [Símbolo] or [Wild] appear!  ] |  z5 Regra visual
+--------------------------------------------------+
| [Wallet]         [Bet]             [Win]         |  z6
| (TURBO)   (-)    ( SPIN )    (+)   (AUTO)  [=]   |  z6
+--------------------------------------------------+
```

## 4. Tabela de Camadas Z (Z-Order)
| Camada | Elemento Visual | Visibilidade por Estado | Status |
| :--- | :--- | :--- | :--- |
| `z0` | Palco neon roxo/rosa, painéis LED e holofotes | Permanente ao fundo | `[DOCUMENTADO — p. 5, 7]` |
| `z1` | Moldura dourada em cruz 3-4-3 + trilhos laterais `1..10` | Permanente | `[DOCUMENTADO — p. 5, 6]` |
| `z2` | Fundo das 10 células (`3+4+3`) + placas douradas de ganho | Permanente | `[DOCUMENTADO — p. 5, 6]` |
| `z3` | Símbolos em giro, slots vazios (Feature) e Stacked Wild `x10` | Main Game & Feature | `[DOCUMENTADO — p. 6, 7]` |
| `z4` | Cobra no topo + seleção em medalhão dourado (início Feature) | Medalhão apenas no trigger | `[DOCUMENTADO — p. 3, 5, 7]` |
| `z5` | Toggle `BONUS BET`, balão Bet `1.5x`, banner ticker e `Total Win` | `BONUS BET` no Main Game | `[DOCUMENTADO — p. 5, 8]` |
| `z6` | Barra de telemetria + base azul-petróleo com controles | Permanente no rodapé | `[DOCUMENTADO — p. 5, 10]` |
| `z-index` | Valores numéricos exatos de engine | Não especificados no PDF | `[NÃO DOCUMENTADO]` |
