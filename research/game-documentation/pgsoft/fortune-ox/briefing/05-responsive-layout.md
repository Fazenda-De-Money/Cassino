# Layout Responsivo — Fortune Ox (`pgsoft/fortune-ox`)

> **Resolução alvo oficial:** `1080 x 2340 px` (`19.5:9`, portrait mobile) `[DOCUMENTADO — p. 4]`.

## 1. Plataformas e Viewport
- **Plataformas suportadas:** `[DOCUMENTADO — p. 4]` `iOS`, `Android`, `HTML5`, `MacOS`, `Windows`.
- **Orientação e proporção:** `[DOCUMENTADO — p. 4, p. 5]` Retrato (`19.5:9`). Como a UI vertical divide a altura entre o bloco `3-4-3` (metade superior) e o palco do Boi (metade inferior), o enquadramento portrait é estrutural para a legibilidade simultânea de ambos `[INFERIDO]`.
- **Desktop (`MacOS`/`Windows`):** `[INFERIDO]` Renderização em viewport centralizado `19.5:9` com atalho `<Space>` ativo (`p. 9`). Layout landscape expandido não é apresentado no PDF `[NÃO DOCUMENTADO]`.

## 2. Distribuição Vertical do Palco (`19.5:9`) `[INFERIDO a partir de p. 5–7]`
| Zona Vertical | Faixa Aproximada | Conteúdo | Prioridade de Escala |
|---|---|---|---|
| Safe-area + Telhado | `0% – 10%` | Céu superior + telhado verde + chifres + `x10`/`RESPIN` | Flexível no topo |
| Grade assimétrica `3-4-3` | `10% – 53%` | Cols `3-4-3` + marcadores laterais `1..10` | Núcleo rígido proporcional |
| Faixa de status / `WIN` | `53% – 59%` | Banner `"X10 MULTIPLIER..."` / `"WIN..."` | Largura alinhada à moldura |
| Palco do Mascote (Boi) | `59% – 78%` | Colunas com lanternas + Boi + pilha de lingotes | Zona expansível secundária |
| HUD de valores + Botões | `78% – 96%` | `Balance/Bet/Win` + `Turbo/-/Spin/+/Auto/≡` | Ancorado na base |
| Safe-area inferior | `96% – 100%` | Barra indicadora do sistema mobile | Margem segura inferior |

## 3. Adaptação entre Aspect Ratios e Painéis Modais `[INFERIDO]` / `[DOCUMENTADO — p. 9]`
- **Diferença crítica frente ao `Fortune Tiger`:** Em `Fortune Ox`, o **palco inferior do Boi** atua como amortecedor vertical natural em telas mais curtas (`16:9` vs `19.5:9`), podendo comprimir levemente a altura entre o banner e a barra de saldo sem cortar a coluna central de 4 linhas (`Reel 2`).
- **Telas extra-altas (`20:9` / `21:9`):** Expandir sutilmente o céu acima do telhado e a base sob o console mantendo a grade `3-4-3` centralizada no terço superior-médio.
- **Painéis modais (`p. 9`):**
  - `Bet Options`: scroll de `Bet Size`, `Bet Level`, `Bet Amount` e botão `Max Bet` `[DOCUMENTADO — p. 9]`.
  - `Auto Spin`: seleção de giros + `More` (parar por queda de saldo, aumento de saldo ou ganho único) `[DOCUMENTADO — p. 9]`.
  - `History`: carregamento incremental ao rolar até o fim e filtro de datas via `<Calender Icon>` `[DOCUMENTADO — p. 9]`.

## 4. Ergonomia e Densidade de Elementos
- **Marcadores laterais `1..10`:** `[DOCUMENTADO — p. 5]` Como são 10 dígitos empilhados por coluna vermelha lateral (`2,3,1,6,7,4,5,10,8,9` à esquerda e `2,4,1,6,8,3,5,10,7,9` à direita), os rótulos possuem altura reduzida em relação a `Fortune Tiger` (`5` dígitos); devem preservar contraste alto em telas menores (`360px` de largura) `[INFERIDO]`.
- **Console de polegar:** `[DOCUMENTADO — p. 5, p. 9]` Botão `SPIN` central com chifres dourados mantém destaque máximo, flanqueado por `-`, `+`, `TURBO`, `AUTO` e `≡`.
