# 05 — Layout Responsivo: Sweet Bonanza®

## 1. Breakpoints Auditados nas Capturas Web
| Breakpoint | Dimensão Total | Fatias Auditadas | Organização Visual Observada | Status |
| :--- | :--- | :--- | :--- | :--- |
| Desktop (`1440px`) | `1440×1842` | `slice-desktop-01.png`, `slice-desktop-02.png` | Cabeçalho horizontal (logo + 6 links + bandeira BR); iframe centralizado (não pintado no frame); texto à esquerda; prêmios em 2 fileiras; rodapé em 2 linhas de links | `[DOCUMENTADO — web]` |
| Mobile (`390px`) | `390×2357` | `slice-mobile-01.png`, `slice-mobile-02.png` | Cabeçalho compacto (hambúrguer + logo + bandeira BR); iframe `16:9` pintado mostrando splash; prêmios em 2 colunas; rodapé empilhado | `[DOCUMENTADO — web]` |

## 2. Comportamento do Contêiner do Jogo (`vs20fruitsw`)
- **Estrutura DOM:** `.game-fullscreen > .game-details__iframe-container.html5-ratio > .game_wrapper > .game > iframe#iframe` `[DOCUMENTADO — web]` (`rendered.html`).
- **Aspect ratio do palco:** Contêiner paisagem `16:9` tanto em `1440px` quanto em `390px` `[INFERIDO]` pela proporção observada nas fatias e classe `html5-ratio`.
- **Controles externos de janela:** Faixa `.game-details__iframe-nav` com `< Voltar para Jogos` à esquerda e `Tela Cheia` (`Sair de Tela Cheia`) à direita `[DOCUMENTADO — web]`.
- **Adaptação em portrait nativo:** Como a página mobile encaixa o iframe `16:9` acima do título sem modo retrato dedicado, a reorganização do HUD interno em tela cheia vertical é `[NÃO DOCUMENTADO]`.

## 3. Comparativo Detalhado por Zona de Tela
| Zona | Desktop (`1440px`) | Mobile (`390px`) | Status |
| :--- | :--- | :--- | :--- |
| Cabeçalho do site | Logo + 6 links (`Página Inicial`..`Contato`) + seletor BR | Hambúrguer + logo central + seletor BR | `[DOCUMENTADO — web]` |
| Palco `16:9` do jogo | Bloco escuro pré-pintura centralizado com margens laterais | Faixa superior ~360×200px exibindo splash `SWEET BONANZA` | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Grade `6×5` interna | Não visível na captura desktop | Todas as `6` colunas visíveis nas linhas `1–3` à esquerda do botão `↻` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| Modal Age-Gate `18+` | Cartão centralizado com largura contida sobre scrim | Cartão ocupa quase toda a largura da tela | `[DOCUMENTADO — web]` |
| Botão CookieYes | Fixo na borda esquerda a meia altura | Fixo na borda esquerda tocando a margem do título `Que Esperar:` | `[DOCUMENTADO — web]` |
| Selos de prêmios | 6 selos na linha 1 + 5 selos na linha 2 | Dispostos em grade de 2 a 3 colunas | `[DOCUMENTADO — web]` |
| Rodapé e links | 8 links em 2 linhas + 4 ícones sociais horizontais + 3 selos | 8 links em coluna à esquerda + ícones sociais em coluna à direita | `[DOCUMENTADO — web]` |

## 4. Adaptação para Player Mobile CORE_ZERO
- **Vantagem estrutural de `Sweet Bonanza`:** Sem personagem fixo disputando espaço ao lado da grade, a transição entre `16:9` desktop e `9:16` mobile portrait é mais direta que em `Gates of Olympus` `[INFERIDO]`.
- **Layout alvo Mobile Portrait (`390px`):**
  - Centralizar a moldura `6×5` ocupando ~`90%` da largura útil com células quadradas legíveis (`~52px` cada em `390px`) `[INFERIDO]`.
  - Posicionar logotipo `SWEET BONANZA` compacto no topo e barra de ganho/aposta/`SPIN` (`>= 48×48px`) na zona inferior respeitando `env(safe-area-inset-bottom)` `[INFERIDO]`.
- **Layout alvo Desktop (`>= 1024px`):**
  - Manter palco `16:9` com a moldura candy centralizada ou levemente compensada se houver painel lateral de recurso/compra `[INFERIDO]`.
- **Prevenção de regressões observadas na captura web:**
  - Evitar estado de "tela escura vazia" durante carregamento do jogo (exibido em `slice-desktop-01`), exibindo skeleton/splash instantâneo local `[DOCUMENTADO — web]`, `[INFERIDO]`.
  - Garantir que `slice-mobile-02` não corte selos legais ou links sociais (`YouTube` ficou fora do corte inferior da fatia 2) por altura excessiva do rodapé `[DOCUMENTADO — web]`, `[INFERIDO]`.

## 5. Matriz de Quebras Recomendadas (Breakpoints CORE_ZERO)
- **Portrait compacto (`360px–430px`):** Matriz `6×5` centralizada com padding lateral mínimo de `12px`, logotipo `SWEET BONANZA` compacto acima da grade e barra de controle inferior fixa `[INFERIDO]`.
- **Landscape mobile (`568px–932px` baixa altura):** Reduzir margens superior/inferior do glacê e posicionar botão `SPIN` e ajustes de aposta à direita da grade `6×5` `[INFERIDO]`.
- **Tablet / Intermediário (`768px–1023px`):** Aumentar respiro do cenário Candy Land nas laterais mantendo células com tamanho máximo controlado para evitar dispersão ocular `[INFERIDO]`.
- **Desktop amplo (`>= 1024px`, ref. `1440px`):** Contêiner centralizado `16:9` alinhado ao padrão web capturado, com transição imediata para `Tela Cheia` sem barras de rolagem `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Compatibilidade `dvh`:** Usar `100dvh` em dispositivos móveis para impedir que a barra de endereço oculte o botão principal de giro ou o indicador de saldo `[INFERIDO]`.
- **Comportamento do dropdown de idiomas:** A página web lista `22` idiomas (incluindo `Português Brasileiro` e `Português`); na suíte `CORE_ZERO`, fixar textos em `pt-BR` sem menu flutuante redundante `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Margem do modal `18+`:** Manter espaçamento lateral seguro (~`25px` em `390px`) e rolagem interna caso o texto cresça com aumento de fonte do sistema `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Prevenção de overflow horizontal:** Todos os blocos de texto (`Que Esperar:`, `Info de jogo básica`, prêmios e copyright) devem fluir em largura `100%` sem scroll lateral `[DOCUMENTADO — web]`.
- **Área de toast/alerta:** Reservar faixa superior discreta para avisos de modo offline (`LOCAL_ONLY`), evitando sobrepor o topo da moldura `6×5` `[INFERIDO]`.
- **Alinhamento do bloco editorial:** Tanto em `1440px` quanto em `390px`, o texto `Sweet Bonanza®`, os 3 marcadores de `Que Esperar:` e `RTP: 96.48%` mantêm leitura linear em coluna única sem tabelas laterais `[DOCUMENTADO — web]`.
- **Escala das frutas em `390px`:** Na captura `slice-mobile-01`, as `6` colunas dentro do iframe `16:9` ficam com largura reduzida (~`30px` por símbolo na janela embutida), reforçando a necessidade de layout portrait dedicado ou fullscreen em dispositivos reais `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Consistência de rotação:** Permitir transição suave entre portrait (`9:16`) e landscape (`16:9`) preservando o estado atual das 30 posições da grade `[INFERIDO]`.
- **Espaçamento de rodapé mobile:** Organizar os `8` links institucionais (`Home`..`Termos de Uso`) e os `4` ícones sociais sem quebra desigual em viewports abaixo de `390px` `[DOCUMENTADO — web]`, `[INFERIDO]`.
