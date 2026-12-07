# Layout Responsivo — Lucky Jaguar (TaDa Gaming)

- **Evidências de captura web:** Desktop `1440 x 5375 px` (`slice-desktop-01..04.png`) e Mobile `390 x 9648 px` (`slice-mobile-01..07.png`) `[DOCUMENTADO — web]`.
- **Estratégia declarada de produto:** *"Mobile first optimisation"* focada em redução de tamanho do pacote e tempo de carregamento para smartphones *low/mid-range* e conexões lentas `[DOCUMENTADO — web]`.

## 1. Comportamento Responsivo Observado na Captura Web

| Breakpoint / Componente | Evidência nas Fatias | Adaptação Observada | Origem |
|---|---|---|---|
| Desktop (`1440px`) | `slice-desktop-01..04.png` | Menu completo no header, artigo centralizado, grid de 3 cards em `Related News`, footer em 4 colunas + formulário inline | `[DOCUMENTADO — web]` |
| Mobile (`390px`) | `slice-mobile-01..07.png` | Menu hambúrguer no topo, coluna única de leitura, cards `Related News` empilhados (`1 col`), footer reorganizado em `2x2` colunas e bandeiras em grade `6+6+2` | `[DOCUMENTADO — web]` |
| Modal Age-Gate (`18+`) | `slice-desktop-01.png` / `slice-mobile-01.png` | Card branco centralizado (`WELCOME TO TADA` + botão `Let's GO`) sobre overlay escuro | `[DOCUMENTADO — web]` |
| Barra de Cookies | `slice-desktop-01.png` / `slice-mobile-01.png` | Faixa horizontal translúcida escura com botão `Accept` centralizado | `[DOCUMENTADO — web]` |

## 2. Adaptação do Palco In-Game (3x3 + Personagem)

Como a fonte web contém apenas a imagem horizontal `1920 x 780 px` (`slice-desktop-02.png`), a disposição exata do HUD in-game em portrait `390px` é `[NÃO DOCUMENTADO]`. Diretrizes para a suíte:

| Viewport Alvo | Adaptação do Palco do Jogo | Origem |
|---|---|---|
| Landscape / Desktop (`>= 1024px`) | Grade `3x3` à esquerda-centro + Deus Jaguar à direita (como na arte `1920 x 780 px`) | `[DOCUMENTADO — web]` |
| Mobile Portrait (`390px`) | Posicionar o Deus Jaguar acima da moldura `3x3` (ou em faixa superior compacta) para preservar células `3x3` amplas e barra de toque na base | `[INFERIDO]` |
| Orçamento de carregamento | Priorizar assets leves e carregamento progressivo conforme premissa *mobile-first* do artigo | `[DOCUMENTADO — web]` |

## 3. Pontos de Atenção e Checklist de QA

- Em `slice-desktop-01.png` e `slice-mobile-01.png`, a captura ocorreu antes do fechamento do modal `18+` e do banner de cookies, que cobrem o topo do banner `TaDa x GMB` e os parágrafos iniciais `[DOCUMENTADO — web]`.
- Em `slice-mobile-03.png`, a arte `1920 x 780 px` reduz proporcionalmente para `390px` mantendo o título `SUPER WIN` e o logo `LUCKY JAGUAR` nítidos `[DOCUMENTADO — web]`.
- **Meta `CORE_ZERO`:** Garantir que a grade `3x3` e a área interativa do Deus Jaguar permaneçam 100% visíveis sem overflow horizontal entre `360px` e `1440px`, preservando `safe-area-inset-bottom` para futuros controles `[INFERIDO]`.
