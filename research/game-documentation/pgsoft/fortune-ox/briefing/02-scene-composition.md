# Composição de Cena — Fortune Ox (`pgsoft/fortune-ox`)

> **Geometria real:** Grade assimétrica **3 cilindros em formato `3-4-3`** (cilindros 1 e 3 com 3 linhas; cilindro 2 central elevado com 4 linhas = 10 posições totais) e **10 linhas de pagamento** `[DOCUMENTADO — p. 4, p. 8]`.

## 1. Diagrama Espacial da Cena (`1080x2340` / `19.5:9`)

```text
+---------------------------------------------------+
|  ~~ Céu azul ~~   [x10 / RESPIN UNTIL WIN]        |  <- Telhado verde c/ chifres ouro
|  +-----+-----------+-----------+-----------+-----+ |     e medalhão/banner no topo
|  | 2,3 |           |  [S2,1]   |           | 2,4 | |  <- Row extra sup. do Reel 2
|  | 1,6 |  [S1,1]   +-----------+  [S3,1]   | 1,6 | |  <- Cols laterais c/ nº 1..10:
|  | 7,4 +-----------+  [S2,2]   +-----------+ 8,3 | |     esq: 2,3,1,6,7,4,5,10,8,9
|  | 5,10|  [S1,2]   +-----------+  [S3,2]   | 5,10| |     dir: 2,4,1,6,8,3,5,10,7,9
|  | 8,9 +-----------+  [S2,3]   +-----------+ 7,9 | |
|  |     |  [S1,3]   +-----------+  [S3,3]   |     | |
|  |     |           |  [S2,4]   |           |     | |  <- Row extra inf. do Reel 2
|  +-----+-----------+-----------+-----------+-----+ |
|  | (G)  "X10 MULTIPLIER WITH FULL SCREEN WIN" (G)| |  <- Faixa de status / "WIN ..."
|  +------+----------------------------------+-----+ |
|  | [牛] |       Palco / Pátio Aberto       | [好]| |  <- Colunas verticais c/ lanternas
|  | [轉] |     [ BOI DA FORTUNA (Mascote) ] | [運]| |     e Boi ABAIXO dos cilindros,
|  | [乾] |   [Lingotes de Ouro / Sycee]     | [常]| |     cercado por pilha de ouro
|  +------+----------------------------------+-----+ |
|  | [Cart] 106,632.18 | [Ap] 200.00 | [WIN] 0.00  | |  <- Barra HUD de valores
|  +-----------------------------------------------+ |
|  |  (⚡)    (-)    ((  SPIN c/ Chifres ))  (+) (▶)≡| |  <- Console inferior
|  +-----------------------------------------------+ |
+---------------------------------------------------+
```

## 2. Tabela de Camadas Z (Profundidade)
| Z-Index | Camada | Elementos Contidos | Comportamento | Status |
|---|---|---|---|---|
| `Z0` | Fundo distante | Céu azul superior + paisagem verde atrás do palco inf. | Estático; profundidade entre colunas | `[DOCUMENTADO — p. 5, p. 6]` |
| `Z1` | Arquitetura superior | Telhado verde curvo, chifres dourados, pilares `1..10` | Enquadra a silhueta em cruz `3-4-3` | `[DOCUMENTADO — p. 5, p. 7]` |
| `Z2` | Fundo das células | Painel creme `3-4-3` (ou vermelho escuro na Feature) | Reel 2 deslocado meia célula acima/abaixo | `[DOCUMENTADO — p. 5, p. 6]` |
| `Z3` | Símbolos nos cilindros | 7 símbolos (`Wild` + 6 comuns) | Rolo 1 e 3 espelhados durante Feature | `[DOCUMENTADO — p. 3, p. 8]` |
| `Z4` | Efeitos do grid | Feixe luminoso na coluna 2 e selos `x10` | Realce durante respin e tela cheia | `[DOCUMENTADO — p. 6, p. 7]` |
| `Z5` | Palco do Mascote (inf.) | Boi (normal ou dourado), colunas lanternas, lingotes | Mascote salta à frente do grid no gatilho (`Z7`) | `[DOCUMENTADO — p. 3, p. 5, p. 6]` |
| `Z6` | Faixa status + HUD | Banner `"X10..."` / `"WIN..."`, valores, botões base | Fixo; botão `SPIN` tem chifres + argola | `[DOCUMENTADO — p. 5, p. 9]` |
| `Z7` | Overlays especiais | Salto do Boi dourado, `x10` gigante, menus `≡` | Sobrepõe grade durante transição/bônus | `[DOCUMENTADO — p. 3, p. 6, p. 7]` |

## 3. Posição do Personagem e Mapeamento das 10 Linhas (`p. 8`)
- **Mascote:** `[DOCUMENTADO — p. 3, p. 5, p. 6, p. 7]` No estado padrão, o Boi ocupa o **compartimento inferior entre o banner de status e a barra de saldos**, cercado por montes de lingotes de ouro. Apenas no momento de ativação da `Fortune Ox Feature` (`p. 3, p. 6`), ele salta como estátua dourada animada sobrepondo o centro do grid.
- **10 Linhas de Pagamento (`Winning Bet Lines` — `[R1, R2, R3]` observadas na `p. 8`):** `[DOCUMENTADO — p. 8]`
  - `01`: `[1, 1, 1]` · `02`: `[1, 2, 1]` · `03`: `[1, 2, 2]` · `04`: `[2, 2, 1]` · `05`: `[2, 2, 2]`
  - `06`: `[2, 3, 2]` · `07`: `[2, 3, 3]` · `08`: `[3, 3, 2]` · `09`: `[3, 3, 3]` · `10`: `[3, 4, 3]`
- **Regra de pagamento:** `[DOCUMENTADO — p. 8]` Apenas o maior ganho por linha é pago; combinação em sucessão da esquerda para a direita.
