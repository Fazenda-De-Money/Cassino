# 05 — Layout Responsivo: Lucky Neko (`pgsoft/lucky-neko`)

## 1. Resolução e Proporção Alvo
- **Resolução ótima declarada**: `1080x2340` pixels `[DOCUMENTADO — p. 4]`.
- **Aspect Ratio obrigatório**: `19.5:9` (portrait mobile-first) `[DOCUMENTADO — p. 4]`.
- **Plataformas suportadas**: `iOS, Android, HTML5, MacOS, Windows` `[DOCUMENTADO — p. 4]`.

## 2. Zonas do Viewport Portrait (`1080x2340`)
| Zona | Altura Aproximada | Conteúdo e Comportamento | Origem |
|---|---:|---|---|
| **Topo / Cabeçalho** | ~8% `[INFERIDO]` | Flores de *sakura* nos cantos e placa central dinâmica de *Ways* (`3,375 WAYS` .. `22,500 WAYS`) | `[DOCUMENTADO — pp. 3, 5–9]` |
| **Rolo Adicional Superior** | ~8% `[INFERIDO]` | 4 células horizontais (`1x1`) alinhadas exatamente sobre as colunas `2, 3, 4 e 5` | `[DOCUMENTADO — pp. 3, 4, 5]` |
| **Grade Principal (`6x5`)** | ~38% `[INFERIDO]` | 6 colunas ocupando ~100% da largura útil, com células variáveis de `1` a `4` linhas nas colunas `2..5` | `[DOCUMENTADO — pp. 3, 5–9]` |
| **Faixa de Banner & Feature** | ~24% `[INFERIDO]` | Faixa de status (`WIN 8.00`), corda *shimenawa* + `FEATURE BUY` (Base) ou caixa luminosa `x12` + `REMAINING FREE SPIN` (FS) | `[DOCUMENTADO — pp. 3, 6, 8, 9]` |
| **HUD Numérico & Controles** | ~22% `[INFERIDO]` | Barra `Wallet / Bet / Win` (`€`) + deck inferior (`TURBO`, `-`, `SPIN`, `+`, `AUTO`, `≡`) | `[DOCUMENTADO — pp. 3, 9, 11]` |

## 3. Adaptação Desktop / Tablet / Outras Proporções
- **Desktop (`MacOS, Windows, HTML5`)**: Suporte explícito a teclado (`<Space>` para iniciar/manter giros `[DOCUMENTADO — p. 11]`). O PDF traz apenas capturas portrait `19.5:9`; em viewports *landscape*, o frame `19.5:9` é centralizado com fundo/pilares laterais `[INFERIDO]`.
- **Safe Areas & Notch**: A placa `WAYS` posiciona-se logo abaixo da borda superior entre os ramos de *sakura*, deixando folga visual para recortes de câmera em aparelhos `19.5:9` `[INFERIDO — observado nas pp. 3, 5–9]`.
- **Legibilidade em grade densa**: Por acomodar `6` colunas e subdivisões de até `5+1` linhas, os símbolos baixos (`10..A`) utilizam traço espesso e cores distintas para leitura rápida em telas móveis `[DOCUMENTADO — pp. 3, 10]`, `[INFERIDO]`.
- **Proporção dos botões de deck**: O botão `SPIN` central destaca-se em escala ~2x maior que os botões laterais (`TURBO`, `-`, `+`, `AUTO`) e muito maior que o ícone `≡` no canto direito `[DOCUMENTADO — pp. 3, 9]`, `[INFERIDO]`.

## 4. Fluxo de Menus e Opções de Aposta
- **Bet Options (`BET AMOUNT` / `pp. 4, 11`)**:
  - `Bet Size`: `0.01, 0.05, 0.1` (seleção por scroll).
  - `Bet Level`: `1, 2, 3, 4, 5, 6, 7, 8, 9, 10` (seleção por scroll).
  - `Base Bet`: `20` fixo; `Bet Amount` resultante de `€0.20` a `€20.00`, além de atalho `Max Bet` `[DOCUMENTADO — pp. 4, 11]`.
- **Auto Spin (`p. 11`)**: Seleção numérica de giros + seção `More` com 3 limites de parada (*balance decreases by*, *balance increases by*, *single win exceeds*) `[DOCUMENTADO — p. 11]`.
- **Telas auxiliares (`p. 11`)**: `PAYTABLE`, `RULES`, `HISTORY` (carregamento infinito ao rolar até o fim e filtro por data) e `MORE SETTINGS` (`≡`), retornando ao jogo via `CLOSE` (`X`) `[DOCUMENTADO — p. 11]`.
