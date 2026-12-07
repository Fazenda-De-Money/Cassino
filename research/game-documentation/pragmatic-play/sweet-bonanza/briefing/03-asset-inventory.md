# 03 — Inventário de Assets: Sweet Bonanza®

## 1. Inventário de Assets do Jogo (`vs20fruitsw`)
| ID | Categoria | Descrição Visual / Técnica | Dimensão / Formato | Status |
| :--- | :--- | :--- | :--- | :--- |
| `bg-candyland` | Cenário | Céu pastel, cone de sorvete à esquerda e colinas de doces/cupcakes à direita | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `logo-sweet` | Branding | Letreiro 3D `SWEET BONANZA` em amarelo/rosa/vermelho acima da moldura | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `frame-candy` | Estrutura | Moldura listrada rosa/branco com glacê no topo e fundo lilás `6×5` | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `sym-banana` | Símbolo Fruit | Cacho de bananas amarelas (observado em múltiplos blocos nas linhas 1–3) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `sym-heart` | Símbolo Candy | Bala vermelha brilhante em formato de coração (linha 1, col 2) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `sym-plum` | Símbolo Fruit | Ameixa roxa com folha verde no topo (linhas 1–3, cols 3, 5, 6) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `sym-grapes` | Símbolo Fruit | Cacho de uvas azul-violeta com haste (linha 1 col 4; linha 3 col 1) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `sym-apple` | Símbolo Fruit | Maçã verde brilhante com folhinha (linha 1 cols 5–6; linha 2 col 6) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `sym-hidden` | Símbolos Ocultos | Demais balas/frutas, Scatter (`4–6` no texto) e multiplicadores (`2x`–`100x`) | `[NÃO DOCUMENTADO]` | `[NÃO DOCUMENTADO]` (visual) |
| `ui-splash-play` | UI Splash | Botão circular escuro `↻` com coroa inclinada no canto superior esquerdo | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| `ui-hud-active` | HUD Ativo | Controles de spin, aposta, saldo, `Autoplay`, `Info (i)`, som, compra de bônus | `[NÃO DOCUMENTADO]` | `[NÃO DOCUMENTADO]` |

## 2. Inventário de Assets da Página Hospedeira
| ID | Elemento | Origem / Detalhe Técnico | Dimensão | Status |
| :--- | :--- | :--- | :--- | :--- |
| `web-pp-logo` | Logo Pragmatic Play | `PP-white-logo.svg` no cabeçalho | `300×138` (`metadata.json`) | `[DOCUMENTADO — web]` |
| `web-flags` | Seletor de idiomas | 22 bandeiras Polylang (`pt-BR`, `pt`, `en`, `ja`, etc.) | `1×1` lazy / `16×11` (`ja`) | `[DOCUMENTADO — web]` |
| `web-cookieyes` | Widget CookieYes | `revisit.svg`, `close.svg`, `poweredbtcky.svg` | `36×36`, `10×10`, `78×13` | `[DOCUMENTADO — web]` |
| `web-awards` | Badges de prêmios | 11 selos (`EGR B2B 2026`, `EGR Europe`, `GA Gaming`, `IGB London`, `SiGMA Americas`, `CasinoBeats`, `SBC`, `Global Gaming 2026`, `AboutSlots`, `AskGamblers`, `Casino Guru`) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `web-footer-trust` | Selos regulatórios | `18+`, `GAMECHECK`, `Gambling Division HM Government of Gibraltar` | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `web-social` | Redes sociais | 4 ícones (`LinkedIn`, `Facebook`, `X`, `YouTube` visível em `slice-desktop-02`) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |

## 3. Áudio, Fontes e Efeitos Especiais
- **Trilha sonora e SFX:** Música alegre temática, estalos/pop de doces ao desaparecer em cascata, efeito de bombas multiplicadoras e fanfarra dos `10 Giros Grátis` são `[NÃO DOCUMENTADO]` na captura estática.
- **Bitmap fonts e numeração:** Tipografia dos rótulos `2x`–`100x` nos multiplicadores e contadores de vitória é `[NÃO DOCUMENTADO]`.
- **Estado do iframe desktop:** Na fatia `slice-desktop-01`, o iframe ainda estava em tela preta de pré-carregamento (`#180b23`), não exibindo assets gráficos do canvas `[DOCUMENTADO — web]`.

## 4. Diretrizes de Produção para CORE_ZERO
- **Bloqueio de cópia:** Proibido extrair, copiar ou referenciar assets da captura oficial em `apps/player/` (`ALL_RIGHTS_RESERVED_REFERENCE_ONLY`) `[DOCUMENTADO — web]`.
- **Conjunto mínimo autoral a produzir:**
  - `1` cenário Candy Land contínuo sem personagem fixo, adaptado para `16:9` e portrait `[INFERIDO]`.
  - `1` moldura estilizada `6×5` com contraste suficiente para frutas e doces vibrantes `[INFERIDO]`.
  - `9` símbolos regulares distintos por forma+cor (5 frutas observadas + 4 doces distintos), `1` Scatter e `1` multiplicador parametrizável (`2x`–`100x`) `[INFERIDO]`.
  - `1` HUD completo offline com controles de aposta, saldo, `SPIN`, som e regras `[INFERIDO]`.
- **Otimização:** Gerar o multiplicador como sprite base único com texto dinâmico (`2x`–`100x`) para reduzir peso do bundle mobile `[INFERIDO]`.
- **Checklist pendente:** Capturar linhas 4–5 da grade, ícone exato de Scatter e HUD ativo em execução pós-gate `18+` `[NÃO DOCUMENTADO]`.
- **Diferenciação dos doces ocultos:** Documentar quais balas geométricas (ex.: cores/formatos de alto pagamento) ocupam as posições abaixo da linha `3` `[NÃO DOCUMENTADO]`.
- **Sprites do multiplicador:** Registrar aparência completa do símbolo multiplicador (`2x`–`100x`) durante os `10 Giros Grátis` `[NÃO DOCUMENTADO]`.
- **Ícones de prêmios da página hospedeira:** Todos os `11` badges de premiação visíveis entre `slice-desktop-01/02` e `slice-mobile-01/02` são ativos exclusivos de marketing web e não integram o pacote de jogo `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Variação de idioma na captura:** Diferente de `Gates of Olympus` (`/pt/`), `Sweet Bonanza` foi capturado em `/br/` (`Página Inicial`, `Client Hub`, `Tela Cheia`, `Não, leve-me de volta`), refletindo assets textuais em pt-BR `[DOCUMENTADO — web]`.
- **Higienização de dependências:** Confirmar remoção de scripts de terceiros (`cdn-cookieyes.com`, `google.com/recaptcha`, `demogamesfree.pragmaticplay.net`) em qualquer build local `CORE_ZERO` `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Padronização de assets autorais:** Adotar paleta própria de confeitaria e frutas em SVG/Canvas com contorno legível e peso leve para dispositivos móveis `[INFERIDO]`.
- **Verificação de estado de loading:** Substituir a tela escura vazia observada no iframe desktop (`slice-desktop-01`) por placeholder visual leve durante inicialização local `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Controle de versão de sprites:** Separar camadas de fundo (`bg-candyland`), moldura (`frame-candy`) e símbolos (`sym-*`) para permitir reescalonamento independente por breakpoint `[INFERIDO]`.
- **Diferenciação de ícone `↻` vs `Gates of Olympus`:** Em `Sweet Bonanza`, o botão circular escuro `↻` da splash apresenta uma pequena coroa inclinada no canto superior esquerdo (marca visual Pragmatic Play) `[DOCUMENTADO — web]` (`slice-mobile-01`).
- **Ausência de thumbnail SEO explícita no trecho lido:** Diferente de `Gates of Olympus`, o snippet inspecionado de `Sweet Bonanza` não expôs miniatura dedicada no trecho do iframe, mantendo estrutura idêntica de wrapper `.game-fullscreen` `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Agrupamento de símbolos de frutas/doces:** Prever sprites em `2x` de densidade (ou SVG escalável) para manter brilho especular nítido em telas retina móveis `[INFERIDO]`.
