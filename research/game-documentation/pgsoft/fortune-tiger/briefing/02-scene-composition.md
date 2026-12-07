# Composição de Cena — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Geometria real:** Grade simétrica **3 cilindros × 3 linhas** (`3x3`, 9 posições) com **5 linhas de pagamento** `[DOCUMENTADO — p. 4, p. 8]`. Não utiliza grade `3-4-3`.

## 1. Diagrama Espacial da Cena (`1080x2340` / `19.5:9`)

```text
+---------------------------------------------------+
| [Hora]                          [Rede/Bateria]    |  <- Barra sistema/topo (p. 5)
|  ~~~~ Céu azul + nuvens + pétalas rosadas ~~~~    |
|          \   [ TIGRE DOURADO ]   /                |  <- Mascote SOBRE o telhado
|     +=====+=====================+=====+           |     (segura pergaminho/acena)
|     |     |  Telhado Verde-Jade |     |           |
|  +--v-----v---------------------v-----v--+        |
|  | 4 | [S1,1]  | [S2,1]  | [S3,1]  | 5 |        |  <- Row 1 (marcadores laterais:
|  | 2 |---------+---------+---------| 2 |        |     esq: 4,2,1,3,5 | dir: 5,2,1,3,4)
|  | 1 | [S1,2]  | [S2,2]  | [S3,2]  | 1 |        |  <- Row 2 (grid 3x3 simétrico)
|  | 3 |---------+---------+---------| 3 |        |
|  | 5 | [S1,3]  | [S2,3]  | [S3,3]  | 4 |        |  <- Row 3
|  +---+---------+---------+---------+---+        |
|  | (G)    "Win up to 2500x!" / "Win ..."   (G) |  <- Pergaminho de status/ganho
|  +---------------------------------------------+  |
|  | [Carteira] 9,750 | [Moeda] 250 | [WIN] 0.00 |  |  <- Barra HUD de valores (3 cols)
|  +---------------------------------------------+  |
|  |  (⚡)    (-)    ((  SPIN  ))    (+)    (▶) ≡ |  |  <- Barra de controles inferior
|  +---------------------------------------------+  |     (orbe verde c/ orelhas ouro)
+---------------------------------------------------+
```

## 2. Tabela de Camadas Z (Profundidade)
| Z-Index | Camada | Elementos Contidos | Comportamento | Status |
|---|---|---|---|---|
| `Z0` | Fundo distante | Céu azul, nuvens, pétalas em queda, templo distante | Estático + partículas suaves | `[DOCUMENTADO — p. 5]` / `[INFERIDO]` |
| `Z1` | Arquitetura do palco | Telhado verde curvo, vigas vermelhas, pilares laterais | Enquadra o topo e laterais do grid | `[DOCUMENTADO — p. 5, p. 6]` |
| `Z2` | Mascote superior | Tigre Dourado atrás do beiral / sobre o telhado | Reage a giros, Feature e vitórias | `[DOCUMENTADO — p. 5, p. 6, p. 7]` |
| `Z3` | Fundo e células do grid | Painel bege `3x3` (ou âmbar brilhante na Feature) | Máscara de recorte dos 3 cilindros | `[DOCUMENTADO — p. 5, p. 6]` |
| `Z4` | Símbolos nos cilindros | 7 símbolos (`Wild` + 6 comuns) ou `blank space` | Rola verticalmente; fixa em respin | `[DOCUMENTADO — p. 3, p. 8]` |
| `Z5` | Moldura, linhas e VFX | Colunas laterais (`1..5`), feixes de payline, selo `x10` | Destaca linhas vencedoras e auras | `[DOCUMENTADO — p. 6, p. 7]` |
| `Z6` | Console / HUD inferior | Faixa de status, barra 3 indicadores, botões de ação | Fixo na base do viewport `19.5:9` | `[DOCUMENTADO — p. 5, p. 9]` |
| `Z7` | Overlays e modais | `x10` central, `SUPER MEGA WIN`, `Bet Options`, `History` | Sobrepõe cena inteira com dim | `[DOCUMENTADO — p. 3, p. 7, p. 9]` |

## 3. Posição do Personagem e Mapeamento de Linhas (`p. 8`)
- **Mascote:** `[DOCUMENTADO — p. 5, p. 6, p. 7]` Posicionado **no terço superior, acima do grid 3x3**, apoiado atrás da cumeeira verde. Na Feature, inclina-se para frente com as patas erguidas e exibe um pequeno emblema `x10` no canto superior esquerdo da área do telhado (`p. 6, p. 7`).
- **5 Linhas de Pagamento (`Winning Bet Lines`):** `[DOCUMENTADO — p. 8]`
  - `01`: Horizontal central `(1,2)-(2,2)-(3,2)`
  - `02`: Horizontal superior `(1,1)-(2,1)-(3,1)`
  - `03`: Horizontal inferior `(1,3)-(2,3)-(3,3)`
  - `04`: Diagonal descendente `(1,1)-(2,2)-(3,3)`
  - `05`: Diagonal ascendente `(1,3)-(2,2)-(3,1)`
- **Regra de pagamento:** `[DOCUMENTADO — p. 8]` Somente o maior ganho por linha é pago; símbolos em sucessão da esquerda para a direita (3 iguais ou combinados com `Wild`).
