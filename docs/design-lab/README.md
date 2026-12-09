# Design Lab: redesign do frontend da Esmeralda Bet

**Status:** `DESIGN_REVIEW_STATUS = WAITING_OWNER_APPROVAL` · `CANONICAL_FRONTEND_UPDATE = FALSE`

Três propostas navegáveis do frontend do player, em ambiente isolado e com dados sintéticos.
O frontend oficial **não foi alterado**: todo o código novo está em `apps/player/src/design-lab/` e `apps/player/src/app/design-lab/`.
Esta branch não teve push, merge nem deploy.

## 1. Ambiente

| Item | Valor |
|---|---|
| Worktree | `/home/curto-circuito/Documentos/DEV/Cassino-design-lab` |
| Branch | `design-lab/frontend-redesign-preview` (local, sem push) |
| Base | `309a0ecb` (`feat/t04-guardian-lynx-v2`) |
| App | `apps/player`: Next.js 16.2 · React 19.2 · Tailwind 4 · lucide-react 1.88 |
| Servidor | `DESIGN_LAB=1 npx next start -H 127.0.0.1 -p 3700` (build de produção) |
| Servidor oficial | `127.0.0.1:3002` permaneceu intocado |

### URLs

| Entrega | URL |
|---|---|
| URL_INTERFACE_ATUAL | http://127.0.0.1:3700/design-lab/current (iframe de `/` no mesmo commit) · original em http://127.0.0.1:3002/ |
| URL_DESIGN_LAB | http://127.0.0.1:3700/design-lab |
| URL_PROPOSTA_A | http://127.0.0.1:3700/design-lab/proposta-a |
| URL_PROPOSTA_B | http://127.0.0.1:3700/design-lab/proposta-b |
| URL_PROPOSTA_C | http://127.0.0.1:3700/design-lab/proposta-c |

As telas de cada proposta usam os mesmos sufixos: `/catalogo`, `/catalogo?cat=slots|classicos|outros|destaques`, `/favoritos`, `/recentes`, `/conta?secao=perfil|dados|seguranca|preferencias|notificacoes|privacidade|historico|uso-responsavel`, `/notificacoes`, `/suporte` e `/acesso?etapa=entrar|cadastro|recuperar|mfa|expirada|erro`.

Também dá para abrir estados direto pela URL: `?estado=menu-aberto`, `?estado=menu-recolhido`, `?estado=busca`, `?estado=notificacoes` ou `?estado=perfil`.

O hub `/design-lab` traz atalhos para as 13 telas pedidas (por proposta) e um comparador Desktop (1440×900), Tablet (820×1180) e Mobile (320 a 430). O comparador abre cada versão em **largura real**, num iframe escalado, e não em imagem estática.

## 2. Skills usadas (auditadas, sem instalação global)

| Skill | Repositório | Commit | Licença | Uso |
|---|---|---|---|---|
| frontend-design | anthropics/skills | `c82f95bc9d46711013adb11f692bcd915f559ce0` | ver `LICENSE.txt` | Plano em dois passos, crítica contra padrões genéricos, um "momento" por página |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | `21d014575319fbfe42a16a2f087c28683fdbca25` (v2.15.0) | MIT | Checklist de acessibilidade, toque, performance e navegação (prioridades 1 a 9) |
| design-taste-frontend | Leonxlnx/taste-skill | `952435f63acece7d2fcb4b4d3c1786c1c43603e0` (v2.5.1) | MIT | Inspeção em navegador real e regras de micro-interação (lift de 2px, zoom de 1,03 na capa) |

Como cada skill foi tratada:
- **Leitura completa** de `SKILL.md`, `README` e `LICENSE`. Nenhum instalador foi executado.
- **taste-skill:** registra um hook global `Stop` (`gate.mjs`), por isso não foi instalada. Contraria "não sobrescrever configurações globais".
- **ui-ux-pro-max:** o script `search.py` foi auditado (sem rede nem `subprocess`) e rodado com `python3 -I`. A paleta que ele sugeriu (roxo neon + rosa) e as fontes Google foram **rejeitadas** por contrariarem a marca e o briefing.
- **taste-skill (regras de página):** "one section per screen" e "shader effects" são regras de landing page e foram ignoradas, porque esta é uma interface de produto.

## 3. Auditoria da interface atual (medida em Chrome real, 12 viewports)

Evidências: `evidencias/atual-*.webp`.

| # | Problema | Medida / origem |
|---|---|---|
| 1 | Container fixo em 1230px de 1280 a 1920px | Em 1920 sobram 345px vazios de cada lado |
| 2 | Hero com metade esquerda vazia | Banner de 1230×334: texto em ~40% e fundo escuro sem conteúdo |
| 3 | Capas duplicadas na home | "Jogos em destaque" (6) repete os mesmos títulos de "Todos os jogos" (15), logo abaixo |
| 4 | Duas buscas na mesma tela | Header (`Buscar jogos`) + campo da seção "Todos os jogos" |
| 5 | Linguagem visual das capas misturada | 5 capas com moldura dourada e título embutido convivem com 10 fotografias sem moldura e legenda em sobreposição |
| 6 | Grade de 6 colunas com 3 órfãos | 15 títulos ÷ 6 colunas = 2 linhas cheias + 3 |
| 7 | Títulos truncados no mobile | 390px: "Coelho Lun…", "Tigre Imper…", "Multiplicad…" (capas de 111×139) |
| 8 | Chips de filtro cortados na borda | 390px: "Slots demonstrat…" sai da tela sem indicação de rolagem |
| 9 | Logo truncado em 320px | "Esmerald…" no header mobile |
| 10 | Texto de 10 a 11px | Escala do home: 10, 11, 12, 13, 14, 15, 16, 24 e 44px (9 tamanhos) |
| 11 | Alvos de toque abaixo de 44px | 16 no desktop e 9 no mobile |
| 12 | Rodapé com caixa alta espaçada em serifa | "EXPERIÊNCIAS" e "CONTA & SUPORTE" renderizam com espaçamento irregular |
| 13 | Ícones de categoria pouco semânticos | `compass` usado para Início e Clássicos; `flask` para Slots; `user-check` para Favoritos (`src/config/navigation.ts`) |

Medidas-base: header desktop de 69px · capas de 190×238 (1440) e 111×139 (390) · LCP mobile de 2,03 s · CLS mobile de 0,028.

## 4. Referências estudadas

- **bc.game/pt:** o acesso a partir do Brasil está **bloqueado** (aviso de suspensão regulatória). O bloqueio não foi contornado. Pelo fundo visível do aviso foi possível medir a estrutura: sidebar flutuante de ~207px recolhível, banners de 676×260, cards de 115×154 (~3:4) no mobile e prateleiras horizontais com "Todos" e setas. Nada de marca, código, promoção ou mecânica de retenção foi reproduzido.
- **Steam, Xbox e Epic:** princípios conhecidos (prateleiras, densidade, capas como protagonistas). Não houve nova pesquisa extensa nesta missão.

## 5. As três propostas

Base comum preservada: paleta aprovada (`#10C27A`, `#0A5B3F`, `#0B1411`, `#D9B56A`, `#F5F7F4`), logotipo oficial (`public/brand/*.svg`), as 15 capas reais 4:5 (480×600 WebP) e ícones Lucide (contorno, um único traço por proposta).

Regra para títulos já impressos na arte: as 5 capas com título embutido mostram **o formato** (ex.: "Grade 3-4-3 · Respin") na legenda, nunca o nome repetido.

### Proposta A: Compact Pro

- **Conceito:** catálogo com navegação lateral, alta densidade e foco em aproveitar o espaço.
- **Desktop:** sidebar de 232px recolhível para 72px (transição de 240 ms, estado salvo) · header de 56px com busca integrada e resultados em dropdown · banner panorâmico moderado (máx. 300px) · chips de categoria · **prateleiras horizontais** com setas e scroll-snap.
- **Mobile:** header de 52px · bottom nav de 5 itens (Início, Catálogo, Buscar, Favoritos, Menu) com ícones de 22px e alvos de 56px · drawer complementar · busca em tela cheia.
- **Tipografia:** Ubuntu Sans variável. O eixo `wdth 87%` deixa os rótulos densos condensados e o corpo fica em 100%.
- **Raios:** 4 (badge) · 8 (controles e capas) · 12 (banner e painéis) · 16 (diálogos).
- **Espaço:** container de 32/24/16px · gap entre capas de 16 (desktop) e 10 a 12 (mobile) · seções de 32px.
- **Conta:** dois painéis (lista de seções + detalhe). No mobile vira lista → detalhe com "voltar".
- **Card:** só o nome (ou o formato, quando o nome está na arte); favorito quadrado.
- **Acesso:** arte do santuário à esquerda e painel de 520px com abas Entrar / Criar conta.

### Proposta B: Editorial Premium

- **Conceito:** evolução da Galeria Editorial, com direção de arte e acabamento.
- **Desktop:** header horizontal de 72px com navegação textual central e sublinhado dourado animado · **banner cinematográfico de largura total** (até 640px, entrada única de 900 ms) · abas de categoria com sublinhado · **coleções em capítulos** (título serifado fixo à esquerda, grade uniforme de 5 colunas à direita).
- **Curadoria 5/5/5:** "Os guardiões", "Salão de nogueira" e "Formatos rápidos", sem órfãos.
- **Mobile/tablet:** arte do banner inteira (sem cortar rostos) com o texto abaixo dela · grade uniforme de 2 colunas · bottom nav compacto de 4 itens · "Perfil" abre uma folha com conta, configurações, suporte e notificações · busca em faixa que desce do header.
- **Tipografia:** Noto Serif Display (títulos) + Ubuntu Sans (texto).
- **Raios:** 2 · 6 · 10 · 14.
- **Conta:** coluna editorial única com índice lateral que **acompanha a rolagem** (IntersectionObserver). No mobile o índice vira abas fixas.
- **Card:** nome em serifa + formato; favorito em aro fino que fica dourado quando marcado.
- **Acesso:** arte do santuário com frase serifada + formulário de campos sublinhados e botão em pílula.

### Proposta C: Modern Dark

- **Conceito:** contemporânea, plana e objetiva. Superfícies separadas por contraste, quase sem bordas.
- **Desktop:** topo de 64px com **controle segmentado** (indicador deslizante de 260 ms) · gatilho de busca com `Ctrl K` · **spotlight** interativo (palco com capa de 280px + lista de 6 destaques, troca com fade) · blocos de categoria com contagem e miniaturas das capas · grade de 5 colunas (2 abaixo de 480px).
- **Catálogo:** coluna de filtros fixa (categorias com contagem + filtro por nome).
- **Busca:** **paleta de comandos** acessível (combobox, ↑ ↓ Enter Esc) que acha jogos e páginas.
- **Notificações e perfil:** painéis laterais.
- **Mobile:** **dock flutuante** de 4 itens (Início, Catálogo, Favoritos, Conta) com cantos de 20px · paleta em tela cheia · spotlight compacto com lista horizontal.
- **Tipografia:** Noto Sans Display, família única, números tabulares.
- **Raios:** 6 · 10 · 14 · 20.
- **Conta:** abas segmentadas + painel plano.
- **Card:** placa plana (capa + legenda sobre superfície); favorito preenchido em verde.
- **Destaque:** quando o nome já está na arte da capa, o título vira metadado (sem duplicar).
- **Acesso:** coluna de formulário + três capas de destaque (no mobile, faixa de capas acima do formulário).

### Diferenças estruturais

| Eixo | A | B | C |
|---|---|---|---|
| Menu desktop | Sidebar recolhível | Links textuais centrais | Controle segmentado |
| Header | 56px, busca integrada | 72px, busca expansível em faixa | 64px, paleta Ctrl+K |
| Banner | Panorâmico moderado | Cinematográfico de largura total | Spotlight interativo (sem banner) |
| Categorias | Chips | Abas com sublinhado | Blocos com contagem / coluna de filtros |
| Catálogo | Prateleiras horizontais | Capítulos com curadoria | Grade única densa |
| Mobile | Bottom nav 5 + drawer | Bottom nav 4 + folha de perfil | Dock flutuante 4 + paleta |
| Conta | Dois painéis | Coluna única com índice | Abas |
| Tipografia | Ubuntu Sans (eixo wdth) | Serif Display + Ubuntu Sans | Noto Sans Display |

## 6. Motion

Implementado com CSS e Web Animations API, sem dependências novas.

- **Duração:** 140 ms (micro), 240 ms (painéis) e 320 ms (troca de conteúdo). Easing `cubic-bezier(.2,.8,.2,1)`.
- **Animações implementadas:**
  - recolher a sidebar (A);
  - drawer lateral (A) e folha inferior (B, mobile);
  - popovers de notificações e perfil;
  - busca em faixa (B) e paleta (C);
  - indicador do controle segmentado (C);
  - sublinhado das abas (B);
  - pulso do favorito (WAAPI, 260 ms);
  - zoom de 1,03 na capa no hover;
  - entrada única do banner (B);
  - fade do spotlight (C);
  - toast de confirmação.
- **Movimento reduzido:** `prefers-reduced-motion` zera todas as transições e animações do laboratório.
- **Fora de escopo, por decisão:** animação de urgência, contadores, loops chamativos ou qualquer estímulo à repetição.

## 7. Verificação (build de produção, Chrome 1.65 via Playwright)

| Verificação | A | B | C |
|---|---|---|---|
| Overflow horizontal + conteúdo cortado por `overflow: clip` (12 viewports + 6 telas × 3 larguras) | 0 | 0 | 0 |
| axe-core WCAG 2.2 AA (6 telas × 1440/390) | 0 violações | 0 violações | 0 violações |
| Alvos de toque < 44px em mobile/tablet | 0 | 0 | 0 |
| Proporção das capas (todas as visíveis) | 0,800 | 0,800 | 0,800 |
| Fluxos interativos com asserção (34 no total) | 17/17 | 8/8 | 9/9 |
| Foco visível com teclado | ok | ok | ok |

Os fluxos cobrem: recolher menu, drawer, busca, ficha, Esc, favoritar, notificações, perfil, categorias, ordenação, índice da conta, paleta Ctrl+K, validação de login e navegação mobile.

### Revisão visual independente

Um subagente separado (sem acesso ao meu raciocínio, só às URLs e aos critérios de rejeição do briefing) abriu as propostas no Chrome e reportou 12 defeitos. Todos foram corrigidos e reverificados:

- **A:** catálogo mobile com 36px cortados à direita (mascarados por `overflow: clip`; o teste de overflow foi endurecido para detectar isso) · setas de prateleira sem efeito (agora ficam desabilitadas/ocultas sem rolagem) · `?estado=menu-recolhido` ignorado.
- **B:** rostos cortados no banner em 390/820/1440 · aro dourado excessivo no acesso · capa gigante no mobile (página de 4.696px) · ícone de login repetido · sugestão de busca cortada.
- **C:** título duplicado no destaque · grade de 3 colunas apertada em 390 · blocos de categoria com cara de SaaS genérico · painel de conta sem título.
- **Todas:** card, favorito, formulário e tela de acesso eram idênticos entre as propostas; agora cada uma tem os seus. Os seletores de estado de acesso viraram uma ferramenta discreta de homologação.

Os números de contagem entre B ("Salão de nogueira", 5 títulos curados) e A/C ("Clássicos", 3 títulos por categoria do catálogo) diferem por desenho: B mostra coleções editoriais, A e C mostram a categoria técnica.

Limites conhecidos desta verificação:
- O axe não avalia contraste de texto sobre fotografia. Esses casos usam scrim direcional e foram conferidos a olho.
- No desktop, os links da sidebar de A (40px) e do segmentado de C (40px) ficam abaixo de 44px. Isso é intencional para ponteiro e atende o WCAG 2.2 (mínimo de 24px). No toque eles somem, porque a navegação vira bottom nav/dock.
- O teclado virtual foi testado com `isMobile`/`hasTouch` do Chrome, não em aparelho físico. Os campos usam `font-size: 16px` (evita zoom no iOS) e `scroll-margin-bottom`.

### Performance (mediana de 3 execuções, cache desativado)

Condições:
- **Desktop:** 1440×900, sem throttling.
- **Mobile:** 390×844 em DPR 3, CPU 4× mais lenta, rede de 1,6 Mbps com 150 ms de RTT.
- Servidor local em `next start`.

| Página | LCP desktop | LCP mobile | CLS mobile | TBT mobile | Peso mobile |
|---|---|---|---|---|---|
| Atual | 84 ms | 2.020 ms | 0,028 | 72 ms | 1.786 KB |
| A | 80 ms | **1.776 ms** | 0,001 | 77 ms | 873 KB |
| B | 88 ms | **1.796 ms** | 0,000 | 77 ms | 1.281 KB |
| C | 404 ms | **2.116 ms** | 0,000 | 76 ms | 941 KB |

Todas atendem às metas (LCP ≤ 2,5 s · CLS ≤ 0,05 · TBT ≤ 200 ms).

O que levou os números até aqui:
- **Fontes:** subsets WOFF2 latinos, de 2,1 MB para 117 KB.
- **Imagens:** só o elemento de LCP recebe `fetchpriority=high`; as demais capas ficam com `loading=lazy` + `fetchpriority=low`.
- **`sizes` corretos:** a capa do spotlight de C caiu de 768w para 480w.
- **Escopo:** nenhuma engine de jogo (PixiJS) é carregada no home nem na conta.

## 8. Limitações e riscos

1. **Licença da Ubuntu Sans:** o pacote Debian declara Ubuntu Font Licence 1.0, e a fonte upstream é OFL 1.1. É preciso confirmar antes de produção. Noto Sans Display e Noto Serif Display são OFL 1.1 confirmadas.
2. **`next.config.ts`:** o bloco `DESIGN_LAB=1` (iframe same-origin + `devIndicators: false`) é exclusivo do laboratório e **não deve ir para a main**.
3. **Regra local divergente:** `docs/design/DESIGN.md` §9 diz "sem rail lateral fixo e sem bottom-nav global". As propostas A, B e C usam bottom nav no mobile, como o briefing desta missão pede. Se uma delas for aprovada, a regra precisa ser revista formalmente.
4. **Escopo do protótipo:**
   - Favoritos e recentes ficam em `localStorage` do navegador.
   - Formulários de conta e acesso não enviam nada e só mostram confirmação.
   - A "sessão" é rotulada como demonstração. Nenhuma integração com auth, PostgreSQL, ledger ou RNG.
5. **Capas sem 768w:** 10 das 15 têm só 240w e 480w. Em telas de DPR 3, a capa de abertura de B no mobile (350px) usa 768w apenas nos 5 títulos que têm esse tamanho.
6. **Mistura de estilos nas capas:** as 5 com moldura dourada e título embutido convivem com 10 sem moldura. O padrão de legenda reduz a diferença, mas a unificação definitiva depende do Caderno de Artes.
7. **Referência bc.game:** estudo limitado pelo bloqueio geográfico.

## 9. Recomendação técnica (decisão do proprietário)

- **A:** menor risco de implementação e maior densidade. A sidebar e as prateleiras se aproximam da referência de catálogo; é a mais leve (872 KB no mobile).
- **B:** a mais forte em identidade e a continuação natural da Galeria Editorial aprovada. Pede curadoria contínua das coleções e é a mais longa no mobile (capítulos).
- **C:** a mais objetiva e acessível por teclado (paleta, abas). Tem a identidade menos marcante das três e o LCP mobile mais alto (2,12 s, ainda dentro da meta).

Um caminho possível é **B como direção visual com a navegação de A no desktop**. Isso exige uma nova rodada de protótipo, e a decisão fica com o proprietário.

## 10. Evidências

- No repositório: `docs/design-lab/evidencias/` traz screenshots desktop, tablet e mobile de cada proposta e da interface atual, em WebP.
- Pacote completo fora do git, em `/home/curto-circuito/Documentos/DEV/design-lab-evidencias/`:
  - 63 capturas de QA;
  - 46 capturas de estados;
  - 6 vídeos (`<proposta>-desktop.webm` = interações e animações; `<proposta>-mobile.webm` = navegação mobile);
  - relatórios `qa-report.json` e `perf.txt`.
