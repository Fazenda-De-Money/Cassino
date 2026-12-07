# 05 — Layout Responsivo: Gates of Olympus™

## 1. Breakpoints Auditados nas Capturas Web
| Breakpoint | Dimensão Total | Fatias Auditadas | Organização Visual Observada | Status |
| :--- | :--- | :--- | :--- | :--- |
| Desktop (`1440px`) | `1440×1863` | `slice-desktop-01.png`, `slice-desktop-02.png` | Cabeçalho horizontal completo (logo + 6 links + idioma); iframe centralizado em `container`; texto à esquerda; prêmios em 2 fileiras; rodapé horizontal | `[DOCUMENTADO — web]` |
| Mobile (`390px`) | `390×2311` | `slice-mobile-01.png`, `slice-mobile-02.png` | Cabeçalho compacto (hambúrguer + logo central + bandeira); iframe `16:9` reduzido para caber em `390px`; prêmios em 2–3 colunas; rodapé empilhado | `[DOCUMENTADO — web]` |

## 2. Comportamento do Contêiner do Jogo (`vs20olympgate`)
- **Estrutura DOM:** `.game-fullscreen > .game-details__iframe-container.html5-ratio > .game_wrapper > .game > iframe#iframe` `[DOCUMENTADO — web]` (`rendered.html`).
- **Aspect ratio do embed:** Paisagem `16:9` mantida em ambos os viewports capturados `[INFERIDO]` pela proporção das fatias e classe `html5-ratio`.
- **Controles externos de janela:** Faixa `.game-details__iframe-nav` abaixo do iframe com `< Voltar para Jogos` à esquerda e `Ecrã Inteiro` (`Sair do ecrã inteiro`) à direita `[DOCUMENTADO — web]`.
- **Adaptação interna em portrait nativo:** Na captura mobile (`390×2311`), a página mantém o contêiner `16:9` horizontal; o rearranjo interno do HUD do jogo em tela cheia portrait é `[NÃO DOCUMENTADO]`.

## 3. Comparativo Detalhado por Zona de Tela
| Zona | Desktop (`1440px`) | Mobile (`390px`) | Status |
| :--- | :--- | :--- | :--- |
| Cabeçalho do site | Logo à esquerda + 6 links + seletor PT à direita | Hambúrguer à esquerda + logo central + seletor PT à direita | `[DOCUMENTADO — web]` |
| Palco `16:9` do jogo | Faixa central ampla com margens laterais escuras | Largura quase total (~360px) e altura proporcional (~200px) | `[INFERIDO]` |
| Grade `6×5` + Zeus | Grade ocupa ~60% esquerdo-centro; Zeus ~30% direito | Mesma cena `16:9` escalada proporcionalmente | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Modal Age-Gate `18+` | Cartão central estreito sobre scrim cobrindo o centro | Cartão quase de ponta a ponta com margens laterais estreitas | `[DOCUMENTADO — web]` |
| Botão CookieYes | Círculo laranja fixo na borda esquerda a meia altura | Círculo laranja fixo na borda esquerda tocando a margem do texto | `[DOCUMENTADO — web]` |
| Seção de texto e RTP | Alinhada à largura do container abaixo do embed | Empilhada em coluna única ocupando toda a largura útil | `[DOCUMENTADO — web]` |
| Selos de prêmios | 6 selos na linha 1 + 5 selos na linha 2 | Quebrados em blocos menores de 1 a 3 itens por linha | `[DOCUMENTADO — web]` |
| Rodapé e compliance | Links legais + 4 ícones sociais em linha; 3 selos abaixo | Links legais à esquerda + sociais empilhados à direita | `[DOCUMENTADO — web]` |

## 4. Adaptação de Safe Zones e Ergonomia para CORE_ZERO
- **Problema do embed `16:9` em `390px`:** Em altura aproximada de `200px`, controles internos do jogo ficam abaixo de `44×44px`, prejudicando toque direto sem acionar `Ecrã Inteiro` `[INFERIDO]`.
- **Layout alvo Desktop (`>= 1024px`):**
  - Preservar palco `16:9` com grade `6×5` deslocada do centro para a esquerda e Zeus no terço direito `[INFERIDO]`.
  - Reservar faixa inferior dedicada para HUD (aposta, saldo, `SPIN`, configurações) sem cobrir a linha 5 da grade `[INFERIDO]`.
- **Layout alvo Mobile Portrait (`390px`):**
  - Elevar Zeus/tema para faixa superior compacta (ou fundo atrás do título) e alocar `>= 85%` da largura útil à matriz `6×5` com células quadradas legíveis `[INFERIDO]`.
  - Posicionar botão principal `SPIN` e controles de aposta na zona inferior do polegar (`touch target >= 48×48px`), respeitando `env(safe-area-inset-bottom)` `[INFERIDO]`.
  - Evitar elementos flutuantes laterais (como o badge CookieYes observado em `slice-mobile-01`) sobre áreas de leitura ou toque `[INFERIDO]`.

## 5. Matriz de Quebras Recomendadas (Breakpoints CORE_ZERO)
- **Portrait compacto (`360px–430px`):** Grade `6×5` dominante ao centro, barra de multiplicador/status no topo, barra de aposta + `SPIN` fixada no rodapé `[INFERIDO]`.
- **Landscape mobile (`568px–932px` baixa altura):** Reduzir margens verticais e compactar barra de HUD na lateral direita abaixo/sobre a área de ação para manter 5 linhas visíveis `[INFERIDO]`.
- **Tablet / Landscape médio (`768px–1023px`):** Transição gradual para composição lateral com Zeus à direita da grade `[INFERIDO]`.
- **Desktop amplo (`>= 1024px`, ref. `1440px`):** Contêiner centralizado `16:9` com margem externa limpa e opção de tela cheia sem barra de rolagem vertical `[INFERIDO]`.
- **Prevenção de overflow horizontal:** Todos os elementos de texto, tabelas de prêmios e rodapé devem quebrar em colunas flexíveis sem ultrapassar `390px` `[DOCUMENTADO — web]` (`slice-mobile-01/02`).
- **Teste de proporção em tela cheia:** Validar que o botão `Ecrã Inteiro` recalcula `scale` sem cortar a borda dourada superior (`GATES of OLYMPUS`) nem os controles inferiores `[INFERIDO]`.
- **Alinhamento de texto e badges:** Na versão desktop, o título `Gates of Olympus™` e os 3 marcadores de `O que esperar:` ocupam coluna central alinhada ao contêiner do jogo `[DOCUMENTADO — web]`.
- **Comportamento do seletor de idioma:** Menu dropdown no canto superior direito lista `22` idiomas (incluindo `Português` e `Português Brasileiro`) com bandeiras `1×1` lazy-loaded `[DOCUMENTADO — web]`.
- **Proteção contra recorte vertical:** Em `slice-mobile-02.png`, os selos finais (`18+`, `GAMECHECK`, `Gibraltar`) ficam abaixo da área capturada; garantir rolagem completa e rodapé acessível `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Escalabilidade de células `6×5`:** Em largura mínima de `360px` com `16px` de padding lateral, cada célula da matriz de 6 colunas dispõe de ~`50px` de largura útil em layout portrait dedicado `[INFERIDO]`.
- **Consistência de orientação:** Permitir rotação automática para landscape quando o usuário estiver com o aparelho na horizontal sem perder o estado da rodada em andamento `[INFERIDO]`.
- **Margem do modal `18+`:** No viewport `390px`, o modal etário mantém ~`25px` de respiro lateral em relação às bordas, garantindo leitura sem corte de texto `[DOCUMENTADO — web]` (`slice-mobile-01`).
- **Espaçamento de texto legal:** O bloco de copyright à Veridian (Gibraltar) Limited centraliza-se no rodapé tanto em `1440px` (2 linhas) quanto em `390px` (4 linhas) `[DOCUMENTADO — web]` (`slice-desktop-02`, `slice-mobile-02`).
- **Reserva de área para notificações:** Em layouts responsivos `CORE_ZERO`, posicionar toasts de erro ou modo offline no topo da viewport para nunca cobrir o botão `SPIN` `[INFERIDO]`.
- **Compatibilidade com barras de sistema:** Utilizar `100dvh` em vez de `100vh` em mobile browsers para evitar corte do HUD inferior pela barra de endereço `[INFERIDO]`.
