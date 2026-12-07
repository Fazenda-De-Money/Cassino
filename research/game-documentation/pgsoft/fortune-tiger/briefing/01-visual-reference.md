# Referência Visual — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Política CORE_ZERO:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE`
> **Fonte primária:** `research/game-documentation/pgsoft/fortune-tiger/source.pdf` (`Version 1.0 r5`, `08/07/2025`, 9 páginas lidas integralmente).

## 1. Identidade Visual e Atmosfera
- **Tema e gênero:** `[DOCUMENTADO — p. 2]` `CLASSIC / ASIAN / CHINA`, protagonizado por um tigre antropomórfico estilizado com óculos escuros e jaqueta vermelha (`PG`).
- **Clima e iluminação:** `[DOCUMENTADO — p. 1, p. 5]` Cenário diurno festivo de pátio/templo chinês sob céu azul com nuvens claras e pétalas rosadas de cerejeira em queda. Durante o bônus (`Fortune Tiger Feature`), a iluminação muda para tons âmbar/fogo incandescente com raios radiais dourados `[DOCUMENTADO — p. 3, p. 6, p. 7]`.
- **Posicionamento comparativo (`p. 2`):** `[DOCUMENTADO — p. 2]` RTP `96.81%` (faixa média do portfólio), Max Win `2500x` (`LOW` na escala comparativa até `100000x`), Win Multiplier `x10` (`MEDIUM` na escala `x2..x120`) e Session Volatility `ENGAGING (MEDIUM)`.
- **Diferencial estético:** `[INFERIDO]` Contraste entre a leveza diurna do topo (céu azul + telhado verde-jade) e o peso quente da moldura e do console inferior (carmesim profundo + ouro metálico).

## 2. Paleta Cromática Observada
| Camada / Elemento | Cor Dominante | Acento / Borda | Status |
|---|---|---|---|
| Céu e fundo superior | Azul celeste / nuvens brancas | Pétalas magenta-rosado | `[DOCUMENTADO — p. 1, p. 5]` |
| Telhado arquitetônico | Verde jade / esmeralda | Friso dourado brilhante | `[DOCUMENTADO — p. 1, p. 5, p. 6]` |
| Colunas e HUD inferior | Vermelho carmesim escuro | Filigranas e filetes ouro | `[DOCUMENTADO — p. 5, p. 6, p. 7]` |
| Fundo do grid (base) | Pergaminho bege-creme claro | Divisórias douradas finas | `[DOCUMENTADO — p. 5]` |
| Fundo do grid (Feature) | Âmbar / laranja incandescente | Brilho solar radial `x10` | `[DOCUMENTADO — p. 3, p. 6, p. 7]` |
| Células vazias (`blank`) | Marrom-bronze escuro texturizado | Contraste para símbolos fixos | `[DOCUMENTADO — p. 3, p. 6]` |
| Botão central `SPIN` | Verde esmeralda translúcido | Aro com orelhas de tigre ouro | `[DOCUMENTADO — p. 5, p. 9]` |
| Faixa de prêmio / `WIN` | Vermelho (neutro) / verde-ouro (win) | Tipografia amarela com contorno | `[DOCUMENTADO — p. 5, p. 6, p. 7]` |

> Valores hexadecimais exatos não são especificados no PDF `[NÃO DOCUMENTADO]`.

## 3. Tipografia e Legibilidade
- **Logo título (`FORTUNE TIGER`):** `[DOCUMENTADO — p. 1, p. 5]` Lettering caligráfico tridimensional dourado com contorno vermelho-marrom e cauda de tigre estilizada prolongando o `T`/`R`.
- **Números de HUD e ganhos:** `[DOCUMENTADO — p. 5, p. 6, p. 7]` Fonte display arredondada amarela com contorno escuro na faixa `Win`, e fonte sans-serif branca tabular nos três mostradores inferiores (`Saldo`, `Aposta`, `Ganho`).
- **Paytable e regras (documentação):** `[DOCUMENTADO — p. 8, p. 9]` Cartões em cinza grafite escuro (`#2D2E37` aprox. `[INFERIDO]`) com texto branco/cinza-claro e valores numéricos em dourado.

## 4. Referências de Estado Visual (Screenshots Oficiais)
| Estado | Página | Características Visuais Chave | Status |
|---|---|---|---|
| `Game Cover` | `p. 1` | Tigre em pose diagonal à dir., logo à esq., moedas e pétalas | `[DOCUMENTADO — p. 1]` |
| `Splash Screen` | `p. 5` | Tela vertical `19.5:9`, fogos de artifício na base, texto `x10 / 2500x` | `[DOCUMENTADO — p. 5]` |
| `Main Game` | `p. 5` | Grid `3x3` visível, faixa `"Win up to 2500x!"`, tigre no telhado | `[DOCUMENTADO — p. 5]` |
| `Feature Respin` | `p. 3, p. 6` | Celas vazias escurecidas, símbolo alvo + `WILD` travados com aura | `[DOCUMENTADO — p. 3, p. 6]` |
| `Full Grid x10` | `p. 7` | Selo `x10` no topo esq. ou cartão central gigante com envelopes | `[DOCUMENTADO — p. 7]` |
| `Super Mega Win` | `p. 3, p. 6` | Overlay rosa/dourado, selo `虎`, valor `55,500.00`, botão `SHARE` | `[DOCUMENTADO — p. 3, p. 6]` |

## 5. Parâmetros Matemáticos e Operacionais de Referência (`p. 4`)
| Parâmetro | Valor Documentado | Observação | Status |
|---|---|---|---|
| RTP Total / Base / Feature | `96.81%` / `64.96%` / `31.85%` | Simulado longo prazo | `[DOCUMENTADO — p. 4]` |
| Hit Rate Total / Base / Feature | `23.15%` / `22.16%` / `0.99%` | Frequência média de acerto | `[DOCUMENTADO — p. 4]` |
| `Bet Size` / `Bet Level` | `0.05, 0.5, 5` / `1..10` | Aposta padrão `€0.25` a `€250` | `[DOCUMENTADO — p. 4]` |
| `Max Exposure` / `Max Win` | `2500x` / `2500x` | Simulado em 1 bilhão de giros | `[DOCUMENTADO — p. 4]` |
