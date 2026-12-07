# 05 — Layout Responsivo: Mahjong Ways 2 (`pgsoft/mahjong-ways-2`)

## 1. Resolução e Proporção Alvo
- **Resolução ótima declarada**: `1080x2340` pixels `[DOCUMENTADO — p. 4]`.
- **Aspect Ratio obrigatório**: `19.5:9` (portrait mobile-first) `[DOCUMENTADO — p. 4]`.
- **Plataformas suportadas**: `iOS, Android, HTML5, MacOS, Windows` `[DOCUMENTADO — p. 4]`.

## 2. Zonas do Viewport Portrait (`1080x2340`)
| Zona | Altura Aproximada | Conteúdo e Comportamento | Origem |
|---|---:|---|---|
| **Micro-Header & Multiplicadores** | ~12% `[INFERIDO]` | Faixa superior (`Mahjong Ways 2` / relógio), placa `2000 WAYS` e barra `x1 x2 x3 x5` (ou `x2 x4 x6 x10`) com dragões/pérolas | `[DOCUMENTADO — pp. 3, 5, 8]` |
| **Grade Assimétrica (`4-5-5-5-4`)** | ~49% `[INFERIDO]` | Colunas `2, 3, 4` estendem-se meia linha acima e meia linha abaixo das colunas `1 e 5`, exigindo alinhamento centralizado vertical | `[DOCUMENTADO — pp. 4, 5, 6]` |
| **Faixa Banner entre Dragões** | ~8% `[INFERIDO]` | Banner de mensagens (`GUARANTEED GOLD PLATED SY...`) ou `WIN 285.00` / `TOTAL WIN 390.68` | `[DOCUMENTADO — pp. 5, 6, 8]` |
| **Barra de Métricas (`€`)** | ~7% `[INFERIDO]` | 3 células para `Wallet Balance`, `Bet Amount` e `Win Amount` | `[DOCUMENTADO — pp. 3, 5, 10]` |
| **Deck de Controles** | ~24% `[INFERIDO]` | Base: `TURBO`, `-`, `SPIN` turquesa, `+`, `AUTO`, `≡`. Free Spins: fundo esmeralda com `REMAINING FREE SPIN : N` | `[DOCUMENTADO — pp. 3, 5, 8, 10]` |

## 3. Adaptação entre Plataformas e Detalhes Geométricos
- **Alinhamento vertical da matriz `4-5-5-5-4`**: Diferente de grids com rolo horizontal separado (`Lucky Neko`), aqui as colunas `2, 3 e 4` compartilham o mesmo espaçamento vertical de linha e ficam simetricamente deslocadas por `+0.5` linha no topo e na base em relação às colunas `1` e `5` `[DOCUMENTADO — pp. 5, 6, 8]`, `[INFERIDO]`.
- **Desktop (`HTML5, MacOS, Windows`)**: Tecla `<Space>` suportada apenas na versão PC `[DOCUMENTADO — p. 10]`. Não há capturas *landscape* no PDF; adaptação em tela larga mantém frame central `19.5:9` `[INFERIDO]`.
- **Micro-header e Safe Area**: A faixa com `Mahjong Ways 2` e relógio fica colada ao limite superior (`p. 5–8`), o que exige compensação de *safe area* / *notch* em mobile `[INFERIDO]`.
- **Proporção dos controles**: Botão `SPIN` turquesa central tem ~2x o diâmetro dos botões adjacentes (`TURBO`, `-`, `+`, `AUTO`) e ícone `≡` compacto à direita `[DOCUMENTADO — pp. 5, 6]`, `[INFERIDO]`.

## 4. Fluxo de Menus e Opções de Aposta
- **Bet Options (`BET AMOUNT` / `pp. 4, 10`)**:
  - `Bet Size`: `0.01, 0.05, 0.25` (scroll).
  - `Bet Level`: `1..10` (scroll).
  - `Base Bet`: `20` fixo; `Bet Amount` padrão de `€0.20` a `€50.00`, com atalho `Max Bet` `[DOCUMENTADO — pp. 4, 10]`.
- **Auto Spin (`p. 10`)**: Seleção numérica + seção `More` com 3 limites de parada (*balance decreases by*, *balance increases by*, *single win exceeds*) `[DOCUMENTADO — p. 10]`.
- **Telas auxiliares (`p. 10`)**: `History` (scroll infinito e filtro de datas), `Paytable`, `Rules` e `More Settings` (`≡`), retornando via `CLOSE` (`X`) `[DOCUMENTADO — p. 10]`.
