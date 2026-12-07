# Layout Responsivo — Fortune Rabbit (`pgsoft/fortune-rabbit`)

> **Resolução alvo oficial:** `1080 x 2340 px` (`19.5:9`, portrait mobile) `[DOCUMENTADO — p. 4]`.

## 1. Plataformas e Viewport
- **Plataformas suportadas:** `[DOCUMENTADO — p. 4]` `iOS`, `Android`, `HTML5`, `MacOS`, `Windows`.
- **Orientação e enquadramento:** `[DOCUMENTADO — p. 4, p. 5]` Retrato (`19.5:9`) com cabeçalho de sistema/título visível no topo (`Fortune Rabbit` à esquerda, hora à direita nas capturas `p. 5–7`).
- **Desktop (`MacOS`/`Windows`):** `[INFERIDO]` O canvas preserva a razão vertical `19.5:9` centralizada na tela com atalho `<Space>` (`p. 9`). Variante landscape expandida não aparece na documentação oficial `[NÃO DOCUMENTADO]`.

## 2. Distribuição Vertical do Palco (`19.5:9`) `[INFERIDO a partir de p. 5–7]`
| Zona Vertical | Faixa Aproximada | Conteúdo | Prioridade de Escala |
|---|---|---|---|
| Safe-area + Céu urbano | `0% – 8%` | Barra título/hora + céu neon + fogos | Absorve variações de notch |
| Topo pagode + Mascote | `8% – 25%` | Coelho sobre telhado (ou badge `5 TO WIN!` no bônus) | Escala vinculada ao grid |
| Grade assimétrica `3-4-3` | `25% – 72%` | Cols `3-4-3` + pilares neon `1..10` + lanternas | Núcleo rígido proporcional |
| Faixa status (`5 TO WIN!`) | `72% – 77%` | Banner branco/ouro flanqueado por coelhinhos | Largura travada à moldura |
| HUD de valores + Botões | `77% – 96%` | `Balance/Bet/Win` + `Turbo/-/Spin/+/Auto/≡` ou `FORTUNE SPIN` | Ancorado na base |
| Safe-area inferior | `96% – 100%` | Margem inferior / nuvens douradas da base | Respeita home indicator |

## 3. Adaptação entre Aspect Ratios, Modais e Estados `[INFERIDO]` / `[DOCUMENTADO — p. 9]`
- **Transição Base → Fortune Rabbit Feature (`p. 3, p. 6`):** A altura do console inferior permanece estável (mesma faixa de `Balance/Bet/Win`), mas os 5 controles de aposta/giro dão lugar ao contador `"FORTUNE SPIN: N"`, evitando salto de layout (`layout shift`) na grade `3-4-3`.
- **Telas mais curtas (`16:9`):** Reduzir suavemente o espaço de céu acima das orelhas do coelho no topo, preservando 100% da visibilidade das 4 linhas centrais (`Reel 2`) e das placas `Prize`.
- **Modais (`p. 9`):** `Bet Options` (Size, Level, Amount, Max Bet), `Auto Spin` (limites de parada em `More`), `Paytable`, `Rules` e `History` (paginação por scroll + `<Calender Icon>`) em painel vertical com botão `CLOSE` (`X`).

## 4. Alvos Táteis e Legibilidade de `Prize Symbols`
- **Placas `Prize` em células estreitas:** `[INFERIDO — p. 5, p. 7]` Valores de até 6 caracteres (`10,000`) dentro de uma coluna de `1/3` da largura útil mobile requerem fonte condensada e tabular para evitar quebra de linha em `360px` de largura.
- **Console inferior (`p. 5, p. 9`):** Botão central `SPIN` com orelhas brancas é o maior ponto focal tátil; botões auxiliares (`TURBO`, `-`, `+`, `AUTO`, `≡`) formam arco baixo alinhado às nuvens douradas.
