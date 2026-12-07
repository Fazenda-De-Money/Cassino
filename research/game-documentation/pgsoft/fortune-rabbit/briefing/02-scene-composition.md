# Composição de Cena — Fortune Rabbit (`pgsoft/fortune-rabbit`)

> **Geometria real:** Grade assimétrica **3 cilindros em formato `3-4-3`** (cilindros 1 e 3 com 3 linhas; cilindro 2 central elevado com 4 linhas = 10 posições totais) e **10 linhas de pagamento**, combinada com coleta global de `Prize Symbols` (`5+` em qualquer posição) `[DOCUMENTADO — p. 4, p. 5, p. 8]`.

## 1. Diagrama Espacial da Cena (`1080x2340` / `19.5:9`)

```text
+---------------------------------------------------+
| Fortune Rabbit                          15:41:53  |  <- Barra sistema/título (p. 5)
|  ~~ Céu urbano neon + luzes + fogos (bônus) ~~    |
|           [ COELHO DA FORTUNA ]                   |  <- Mascote ACIMA do grid,
|    +====+=======================+====+            |     sobre telhado neon roxo/azul
|    | 恭 |     Telhado Pagode    | 發 |            |     (na Feature: medalhão topo
|  +-v----+-------+-------+-------+----v-+          |      + selo "5 TO WIN!" acima
|  | 2,3  |       |[S2,1] |       | 2,4  |          |      do Reel 2 — p. 3, 6, 7)
|  | 1,6  |[S1,1] +-------+ [S3,1]| 1,6  |          |  <- Cols laterais neon magenta:
|  | 7,4  +-------+[S2,2] +-------+ 8,3  |          |     esq: 2,3,1,6,7,4,5,10,8,9
|  | 5,10 |[S1,2] +-------+ [S3,2]| 5,10 |          |     dir: 2,4,1,6,8,3,5,10,7,9
|  | 8,9  +-------+[S2,3] +-------+ 7,9  |          |  <- Símbolos comuns, WILD ou
|  |      |[S1,3] +-------+ [S3,3]|      |          |     [Prize Symbols: 1..10,000]
|  |      |       |[S2,4] |       |      |          |
|  +------+-------+-------+-------+------+          |
|  | [🐇]  "WIN UP TO 5000x!" / "5 TO WIN!"  [🐇] |  <- Faixa status c/ coelhinhos
|  +---------------------------------------------+  |
|  | [Cart] 316,816.48 | [Ap] 200.00 | [WIN] 0.00|  |  <- Barra HUD de valores
|  +---------------------------------------------+  |
|  | (⚡) (-) (( SPIN c/ Orelhas )) (+) (▶)  ≡   |  |  <- Console (na Feature vira
|  +---------------------------------------------+  |     "FORTUNE SPIN: 7" c/ nuvens)
+---------------------------------------------------+
```

## 2. Tabela de Camadas Z (Profundidade)
| Z-Index | Camada | Elementos Contidos | Comportamento | Status |
|---|---|---|---|---|
| `Z0` | Fundo urbano noturno | Céu roxo-azulado, luzes neon, fogos de artifício | Estático no base; fogos ativos no bônus | `[DOCUMENTADO — p. 3, p. 5, p. 6]` |
| `Z1` | Arquitetura pagode neon | Telhado roxo/azul, lanternas `恭`/`發`/`財`, pilares `1..10` | Enquadra o recorte `3-4-3` | `[DOCUMENTADO — p. 5, p. 6]` |
| `Z2` | Mascote superior | Coelho com boné e moletom sobre o telhado | Reage a prêmios e dá lugar ao selo bônus | `[DOCUMENTADO — p. 3, p. 5, p. 6]` |
| `Z3` | Fundo das células | Painel azul-índigo `3-4-3` (padrão vazado na Feature) | Reel 2 deslocado meia célula cima/baixo | `[DOCUMENTADO — p. 3, p. 5, p. 6]` |
| `Z4` | Símbolos + `Prize` | 7 símbolos de paytable + placas `Prize` (`0.5x–500x`) | `Prize` aparece direto nas células do grid | `[DOCUMENTADO — p. 5, p. 8]` |
| `Z5` | Destaques e moldura | Brilho dourado nos `Prize Symbols` (`>= 5`) e paylines | Realça coleta global ou linhas | `[DOCUMENTADO — p. 5, p. 6, p. 7]` |
| `Z6` | Console / HUD inferior | Faixa status + coelhinhos, saldo/aposta, botões ou `FORTUNE SPIN` | Botão `SPIN` exibe orelhas brancas | `[DOCUMENTADO — p. 3, p. 5, p. 9]` |
| `Z7` | Overlays e modais | Pergaminho `"8 FORTUNE SPINS"`, `SUPER MEGA WIN`, menu `≡` | Sobrepõe grade em gatilhos e vitórias | `[DOCUMENTADO — p. 3, p. 6, p. 7]` |

## 3. Posição do Personagem e Regra Híbrida de Pagamento (`p. 5, p. 8`)
- **Mascote:** `[DOCUMENTADO — p. 5, p. 6]` Posicionado **acima do grid `3-4-3`**, no centro do telhado pagode (similar em altura ao `Fortune Tiger`, porém sobre grade `3-4-3` e estética neon). Durante as 8 `Fortune Spins`, o espaço superior passa a exibir um medalhão circular com o badge `"5 TO WIN!"` logo abaixo (`p. 3, p. 6, p. 7`).
- **Símbolos de Prêmio (`Prize Symbols`):** `[DOCUMENTADO — p. 5]` Não ficam em painel lateral externo — aparecem **como células dentro dos 3 cilindros** com valores entre `0.5x` e `500x` da aposta total; ao reunir **5 ou mais** em qualquer posição do grid `3-4-3`, todos os valores exibidos são pagos.
- **10 Linhas de Pagamento (`Winning Bet Lines` — `[R1, R2, R3]` observadas na `p. 8`):** `[DOCUMENTADO — p. 8]`
  - `01`: `[1, 1, 1]` · `02`: `[1, 2, 1]` · `03`: `[1, 2, 2]` · `04`: `[2, 2, 1]` · `05`: `[2, 2, 2]`
  - `06`: `[2, 3, 2]` · `07`: `[2, 3, 3]` · `08`: `[3, 3, 2]` · `09`: `[3, 3, 3]` · `10`: `[3, 4, 3]`
- **Regra de combinação:** `[DOCUMENTADO — p. 8]` Apenas o maior ganho por linha é pago; combinação da esquerda para a direita; `Wild` substitui todos os símbolos **exceto `Prize Symbol`**.
