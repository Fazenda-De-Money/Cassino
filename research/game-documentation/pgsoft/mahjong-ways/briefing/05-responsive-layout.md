# 05 — Layout Responsivo: Mahjong Ways (`pgsoft/mahjong-ways`)

## 1. Resolução e Proporção Alvo
- **Resolução ótima declarada**: `1080x2340` pixels `[DOCUMENTADO — p. 4]`.
- **Aspect Ratio obrigatório**: `19.5:9` (portrait mobile-first) `[DOCUMENTADO — p. 4]`.
- **Plataformas suportadas**: `iOS, Android, HTML5, MacOS, Windows` `[DOCUMENTADO — p. 4]`.

## 2. Zonas do Viewport Portrait (`1080x2340`)
| Zona | Altura Aproximada | Conteúdo e Comportamento | Origem |
|---|---:|---|---|
| **Cabeçalho & Multiplicadores** | ~14% `[INFERIDO]` | Título `Mahjong Ways`, badge `1024 WAYS` e barra de multiplicadores (`x1 x2 x3 x5` ou `x2 x4 x6 x10`) | `[DOCUMENTADO — pp. 3, 5, 7, 8]` |
| **Grade Principal (`5x4`)** | ~44% `[INFERIDO]` | 5 colunas × 4 linhas simétricas com margem lateral estreita; peças brancas/douradas bem legíveis | `[DOCUMENTADO — pp. 3, 5–7]` |
| **Faixa de Banner / Win** | ~8% `[INFERIDO]` | Faixa horizontal com cantoneiras douradas exibindo dicas rotativas ou `WIN XX.XX` | `[DOCUMENTADO — pp. 3, 5, 6, 7]` |
| **Barra de Métricas (`€`)** | ~8% `[INFERIDO]` | 3 células semitransparentes para `Wallet Balance`, `Bet Amount` e `Win Amount` | `[DOCUMENTADO — pp. 3, 5, 10]` |
| **Deck de Controles** | ~26% `[INFERIDO]` | Base: `TURBO`, `-`, `SPIN` jade, `+`, `AUTO`, `≡`. Free Spins: substitui controles por `REMAINING FREE SPIN : N` | `[DOCUMENTADO — pp. 3, 5, 8, 10]` |

## 3. Adaptação entre Plataformas e Proporções
- **Desktop (`HTML5, MacOS, Windows`)**: Controles de teclado (`<Space>`) habilitados apenas na versão PC `[DOCUMENTADO — p. 10]`. Não há screenshots *landscape* no PDF; em telas largas presume-se centralização da moldura `19.5:9` `[INFERIDO]`.
- **Simetria `5x4` vs. Mahjong Ways 2**: Como `Mahjong Ways` usa grade uniforme `5x4` (`4` linhas em todos os 5 cilindros), todas as células têm altura idêntica e não há variação vertical nas colunas centrais `[DOCUMENTADO — pp. 4, 5]`.
- **Margens superiores e Safe Area**: O título `Mahjong Ways` posiciona-se muito próximo ao topo absoluto da tela (`pp. 5–8`), exigindo atenção a recortes de câmera/*notch* em smartphones `19.5:9` `[INFERIDO]`.
- **Hierarquia do deck inferior**: Botão `SPIN` jade ocupa posição central proeminente (~2x maior que `TURBO`/`AUTO`/`-`/`+`), com ícone `≡` compacto à direita `[DOCUMENTADO — pp. 3, 5]`, `[INFERIDO]`.

## 4. Fluxo de Menus e Opções de Aposta
- **Bet Options (`BET AMOUNT` / `pp. 4, 10`)**:
  - `Bet Size`: `0.01, 0.05, 0.25` (scroll).
  - `Bet Level`: `1..10` (scroll).
  - `Base Bet`: `20` fixo; `Bet Amount` padrão de `€0.20` a `€50.00`, com atalho `Max Bet` `[DOCUMENTADO — pp. 4, 10]`.
- **Auto Spin (`p. 10`)**: Seleção numérica + seção `More` com 3 limites de parada (*balance decreases by*, *balance increases by*, *single win exceeds*) `[DOCUMENTADO — p. 10]`.
- **Telas auxiliares (`p. 10`)**: `History` (scroll infinito e filtro de datas), `Paytable`, `Rules` e `More Settings` (`≡`), retornando via `CLOSE` (`X`) `[DOCUMENTADO — p. 10]`.
