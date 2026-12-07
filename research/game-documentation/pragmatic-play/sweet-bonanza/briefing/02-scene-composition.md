# 02 — Composição de Cena: Sweet Bonanza®

## 1. Geometria e Enquadramento Geral
- **Grade de jogo:** Matriz `6×5` (6 rodilhos verticais × 5 linhas = 30 posições simultâneas) com pagamento em qualquer lugar (`Scatter Pays` / `Pay Anywhere`) e rodilhos em cascata `[DOCUMENTADO — web]`.
- **Proporção do palco do jogo:** Contêiner `game-details__iframe-container html5-ratio` em paisagem `16:9` nas capturas desktop (`1440px`) e mobile (`390px`) `[INFERIDO]` pela proporção observada nas fatias.
- **Presença de personagem:** **Sem personagem fixo na cena** — os flancos esquerdo e direito são ocupados exclusivamente por elementos do cenário Candy Land (casquinha de sorvete, colinas doces e confeitos) `[DOCUMENTADO — web]` (`slice-mobile-01`).
- **Centralização relativa da grade:** A moldura `6×5` ocupa posição levemente deslocada à esquerda do centro na splash para acomodar o botão circular `↻` no terço direito `[DOCUMENTADO — web]` (`slice-mobile-01`).

## 2. Diagrama Espacial da Cena (Splash + Wrapper Web)
```text
+------------------------------------------------------------------------------+
| [PRAGMATIC PLAY]      Página Inicial | Produtos v | Client Hub | ...   [BR]  |
+------------------------------------------------------------------------------+
|        +------------------------------------------------------------+        |
|        |                 [ SWEET BONANZA ]                          |        |
|        | [Sorvete]  +---+---+---+---+---+---+  [Colinas Doces]      |        |
|        | (esquerda) |C1 |C2 |C3 |C4 |C5 |C6 |  (sem personagem      |        |
|        |            |---+---+---+---+---+---|   fixo na cena)       |        |
|        |            | L1-L3 visíveis (mob)  |                       |        |
|        |            | Grade 6x5 (30 pos)    |      (  ↻  )          |        |
|        |            | *L4-L5 cobertas pelo  |   [coroa no topo]     |        |
|        |            |  modal 18+ na captura |                       |        |
|        |            +-----------------------+                       |        |
|        +------------------------------------------------------------+        |
|        < Voltar para Jogos                              [ ] Tela Cheia       |
+------------------------------------------------------------------------------+
| Sweet Bonanza® | Descrição | Que Esperar: (3 bullets) | RTP: 96.48%          |
+------------------------------------------------------------------------------+
```
- **Diferença entre capturas:** Em `slice-desktop-01`, o contêiner `16:9` aparece como bloco escuro `#180b23` pré-renderizado; a composição acima deriva da página desktop combinada ao palco visível em `slice-mobile-01` `[DOCUMENTADO — web]`.

## 3. Tabela de Camadas (Z-Index)
| Z-Layer | Camada / Elemento | Conteúdo Observado | Status |
| :--- | :--- | :--- | :--- |
| `Z0` | Backdrop / Céu Candy | Fundo `#16041c` da página; céu estrelado/pastel dentro do iframe | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| `Z1` | Cenário Candy Land | Casquinha/cone à esquerda, nuvens de algodão-doce e colinas de doces à direita | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `Z2` | Backplate da grade `6×5` | Painel lilás/violeta semitransparente atrás das 6 colunas | `[DOCUMENTADO — web]` |
| `Z3` | Camada de símbolos | 6 colunas × 5 linhas (bananas, coração, ameixas, uvas, maçãs verdes nas linhas 1–3) | `[DOCUMENTADO — web]` |
| `Z4` | Moldura e divisórias | Borda listrada rosa/branca estilo bengala doce, glacê superior e linhas verticais sutis | `[DOCUMENTADO — web]` |
| `Z5` | Logotipo do jogo | Letreiro 3D `SWEET BONANZA` apoiado acima da borda superior da grade | `[DOCUMENTADO — web]` |
| `Z6` | Splash / HUD do jogo | Botão circular `↻` com ícone de coroa à direita; HUD ativo de spin/aposta | `[DOCUMENTADO — web]` (splash) / `[NÃO DOCUMENTADO]` (HUD ativo) |
| `Z7` | Navegação do embed | Links `< Voltar para Jogos` e `Tela Cheia` abaixo do iframe | `[DOCUMENTADO — web]` |
| `Z8` | Overlays web | Botão CookieYes flutuante (esquerda) e modal Age-Gate `18+` com scrim | `[DOCUMENTADO — web]` |

## 4. Regras Espaciais para Adaptação (CORE_ZERO)
- Sem personagem lateral fixo disputando espaço horizontal, `Sweet Bonanza` permite centralizar a grade `6×5` no gameplay ativo ou expandir a matriz para preencher melhor viewports portrait `[INFERIDO]`.
- O topo com glacê branco/rosa funciona como âncora natural para o logotipo `SWEET BONANZA` e deve ser preservado acima da moldura em qualquer breakpoint `[INFERIDO]`.
- As linhas divisórias verticais entre os `6` rodilhos são discretas para reforçar o efeito de queda livre em cascata `[INFERIDO]`.
- A faixa inferior do HUD ativo é `[NÃO DOCUMENTADO]` na captura e deverá ser reservada abaixo da linha `5` sem invadir as frutas/doces `[INFERIDO]`.
- Na captura `slice-mobile-01`, o glacê branco e rosa no topo da moldura forma uma transição orgânica entre o logotipo `SWEET BONANZA` e a linha `1` da grade `[DOCUMENTADO — web]`.
- À esquerda da grade, o cone de sorvete inclinado preenche a borda lateral sem competir com a leitura da coluna `1` `[DOCUMENTADO — web]`.
- À direita da grade, o botão circular `↻` com a pequena coroa no canto superior esquerdo flutua sobre o fundo de doces e colinas pastel `[DOCUMENTADO — web]`.
- Na página hospedeira, a estrutura vertical segue exatamente o padrão da suíte web: barra de navegação superior → contêiner `16:9` → barra `< Voltar para Jogos` / `Tela Cheia` → título e descrição → `Que Esperar:` → `RTP: 96.48%` → prêmios → rodapé `[DOCUMENTADO — web]`.
