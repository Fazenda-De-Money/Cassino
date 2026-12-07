# 02 — Composição de Cena: Gates of Olympus™

## 1. Geometria e Enquadramento Geral
- **Grade de jogo:** Matriz `6×5` (6 colunas/bobinas × 5 linhas = 30 posições simultâneas) com pagamento em qualquer posição (`Scatter Pays` / `Pay Anywhere`) `[DOCUMENTADO — web]`.
- **Proporção do palco do jogo:** Contêiner `game-details__iframe-container html5-ratio` em paisagem `16:9` nas capturas desktop (`1440px`) e mobile (`390px`) `[INFERIDO]` pela proporção observada nas fatias.
- **Posição do personagem:** Zeus em corpo inteiro flutuando no terço direito do palco, fora da moldura da grade `6×5`, segurando energia azul na mão esquerda `[DOCUMENTADO — web]`.
- **Arquitetura de cenário:** Colunas clássicas de mármore com braseiros acesos (fogo azul) nas bordas esquerda e direita, além de céu nublado crepuscular ao fundo `[DOCUMENTADO — web]`.

## 2. Diagrama Espacial da Cena (Splash + Wrapper Web)
```text
+------------------------------------------------------------------------------+
| [PRAGMATIC PLAY]      Início | Produtos v | Central | Empresa v | ...  [PT]  |
+------------------------------------------------------------------------------+
|        +------------------------------------------------------------+        |
|        |                   [ GATES of OLYMPUS ]                     |        |
|        |  [Pilar]   +---+---+---+---+---+---+  [Zeus flutuando]     |        |
|        |  (fogo     |C1 |C2 |C3 |C4 |C5 |C6 |  (coroa de louros,    |        |
|        |   azul)    |---+---+---+---+---+---|   toga branca/ouro,   |        |
|        |            |   Grade 6x5 (30 pos)  |   raio azul na mão)   |        |
|        |            |   *cols 2-5 cobertas  |      (  ↻  )          |        |
|        |            |    pelo modal 18+     |  [~ MEDIUM VOLATILITY]|        |
|        |            +-----------------------+  [] DON'T SHOW NEXT   |        |
|        |            SYMBOLS ...                                     |        |
|        +------------------------------------------------------------+        |
|        < Voltar para Jogos                            [ ] Ecrã Inteiro       |
+------------------------------------------------------------------------------+
| Gates of Olympus™ | Descrição | O que esperar: (3 bullets) | RTP: 96.50%     |
+------------------------------------------------------------------------------+
```
- **Oclusão na captura:** O modal `18+` central cobre as colunas `2` (parcial) a `5` da matriz `6×5`, preservando visíveis a coluna `1`, parte da coluna `2`, o logotipo superior, o pilar esquerdo e todo o terço direito com Zeus `[DOCUMENTADO — web]`.

## 3. Tabela de Camadas (Z-Index)
| Z-Layer | Camada / Elemento | Conteúdo Observado | Status |
| :--- | :--- | :--- | :--- |
| `Z0` | Backdrop / Skybox | Fundo `#16041c` da página; céu tempestuoso e nuvens do Olimpo no iframe | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| `Z1` | Arquitetura lateral | Colunas de mármore esquerda e direita com braseiros e chamas azuis | `[DOCUMENTADO — web]` |
| `Z2` | Backplate da grade `6×5` | Células azul-índigo escuras semitransparentes para destacar gemas | `[DOCUMENTADO — web]` |
| `Z3` | Camada de símbolos | 6 colunas × 5 linhas de símbolos (gemas geométricas e coroa) | `[DOCUMENTADO — web]` |
| `Z4` | Moldura e divisórias | Borda dourada ornamentada e linhas verticais finas entre as 6 bobinas | `[DOCUMENTADO — web]` |
| `Z5` | Personagem e título | Zeus flutuante à direita; logotipo `GATES of OLYMPUS` no topo central | `[DOCUMENTADO — web]` |
| `Z6` | Splash / HUD do jogo | Botão `↻`, texto `SYMBOLS ...`, pílula `MEDIUM VOLATILITY`, checkbox; HUD ativo de giro | `[DOCUMENTADO — web]` (splash) / `[NÃO DOCUMENTADO]` (HUD ativo) |
| `Z7` | Navegação do embed | Links `< Voltar para Jogos` e `Ecrã Inteiro` na faixa inferior do iframe | `[DOCUMENTADO — web]` |
| `Z8` | Overlays web | Botão CookieYes flutuante (esquerda) e modal Age-Gate `18+` com scrim | `[DOCUMENTADO — web]` |

## 4. Regras Espaciais e Contraste com Outros Layouts
- Diferente de slots verticais `3×3`, `Gates of Olympus` depende de palco largo (`16:9`) onde a grade `6×5` ocupa os ~60% centro-esquerdos e Zeus ocupa os ~30% direitos sem invadir células `[INFERIDO]`.
- Os controles de splash (`↻`, `MEDIUM VOLATILITY`, `DON'T SHOW NEXT TIME`) agrupam-se à direita sobre a metade inferior de Zeus, deixando a matriz `6×5` desobstruída `[DOCUMENTADO — web]`.
- Na página hospedeira abaixo do embed, a hierarquia vertical segue: barra de saída/tela cheia → título e descrição → `O que esperar:` → `RTP: 96.50%` → faixa de prêmios → rodapé regulatório `[DOCUMENTADO — web]`.
- Em uma adaptação portrait mobile nativa na suíte `CORE_ZERO`, Zeus precisará ser deslocado para cima da grade ou reduzido a busto lateral compacto para manter as 30 células clicáveis/legíveis `[INFERIDO]`.
- A barra inferior do HUD ativo do jogo (aposta/saldo/spin) é `[NÃO DOCUMENTADO]` nesta captura e deverá ocupar faixa dedicada abaixo da moldura `6×5` no protótipo `[INFERIDO]`.
- Área de respiro ao redor da moldura dourada evita que as colunas de mármore toquem os símbolos das bobinas `1` e `6` `[DOCUMENTADO — web]`.
- O posicionamento de `SYMBOLS ...` abaixo da borda inferior esquerda da grade confirma reserva de faixa inferior na tela de abertura `[DOCUMENTADO — web]`.
- A coluna direita de mármore com braseiro posiciona-se imediatamente atrás do ombro esquerdo estendido de Zeus, criando profundidade entre `Z1` e `Z5` `[DOCUMENTADO — web]`.
- As divisorias verticais finas entre as `6` colunas ajudam a orientar a leitura vertical das cascatas sem criar caixas fechadas individuais que pesariam o visual `[INFERIDO]`.
- O topo do cabeçalho web (`PP-white-logo.svg` + `6` links) permanece fixo acima do palco, separado apenas por uma faixa escura estreita de respiro `[DOCUMENTADO — web]`.
