# 03 — Inventário de Assets: Gates of Olympus™

## 1. Inventário de Assets do Jogo (`vs20olympgate`)
| ID | Categoria | Descrição Visual / Técnica | Dimensão / Formato | Status |
| :--- | :--- | :--- | :--- | :--- |
| `bg-olympus` | Cenário | Céu crepuscular com nuvens douradas/violeta e pilares com chamas azuis | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` (visual) |
| `logo-olympus` | Branding | Letreiro `GATES of OLYMPUS` dourado com bisel metálico acima da grade | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `frame-6x5` | Estrutura | Moldura dourada ornamentada `6×5` + fundo índigo + 5 divisórias internas | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `char-zeus` | Personagem | Zeus em corpo inteiro à direita (toga branca, armadura ouro, energia azul) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `sym-crown` | Símbolo High | Coroa dourada com núcleo rubi (visível em col 2, linha 1) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `sym-gem-blue` | Símbolo Gem | Gema losango azul com engaste dourado (cols 1–2) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `sym-gem-green` | Símbolo Gem | Gema triangular verde com engaste dourado (cols 1–2) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `sym-gem-purple` | Símbolo Gem | Gema triangular invertida roxa com engaste dourado (col 1, linha 5) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `sym-hidden` | Símbolos Ocultos | Demais símbolos pagantes, Scatter (Zeus) e orbes multiplicadores (`2x`–`500x`) | `[NÃO DOCUMENTADO]` | `[NÃO DOCUMENTADO]` (visual) |
| `ui-splash-cta` | UI Splash | Botão circular `↻` com duas setas em arco sobre o terço direito | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `ui-splash-meta` | UI Splash | Pílula `MEDIUM VOLATILITY` (ícone onda), `SYMBOLS ...` e checkbox `DON'T SHOW NEXT TIME` | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `ui-hud-active` | HUD Ativo | Controles de spin, aposta, saldo, `Autoplay`, `Info (i)`, áudio, `Ante/Buy` | `[NÃO DOCUMENTADO]` | `[NÃO DOCUMENTADO]` |

## 2. Inventário de Assets da Página Hospedeira
| ID | Elemento | Origem / Detalhe Técnico | Dimensão | Status |
| :--- | :--- | :--- | :--- | :--- |
| `web-pp-logo` | Logo Pragmatic Play | `PP-white-logo.svg` no cabeçalho | `300×138` (`metadata.json`) | `[DOCUMENTADO — web]` |
| `web-og-thumb` | Miniatura SEO/Schema | `Gates_of_Olympus_339x180.png` (`rendered.html`) | `339×180` | `[DOCUMENTADO — web]` |
| `web-flags` | Seletor de idiomas | 22 bandeiras Polylang (`pt`, `pt-BR`, `en`, `ja`, etc.) | `1×1` lazy / `16×11` (`ja`) | `[DOCUMENTADO — web]` |
| `web-cookieyes` | Widget CookieYes | `revisit.svg`, `close.svg`, `poweredbtcky.svg` | `36×36`, `10×10`, `78×13` | `[DOCUMENTADO — web]` |
| `web-awards` | Badges de prêmios | 11 selos (`EGR B2B`, `EGR Europe`, `GA Gaming`, `IGB London`, `SiGMA`, `CasinoBeats`, `SBC`, `Global Gaming 2026`, `AboutSlots`, `AskGamblers`, `Casino Guru`) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `web-footer-trust` | Selos regulatórios | `18+`, `GAMECHECK`, `Gambling Division HM Government of Gibraltar` | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |
| `web-social` | Redes sociais | 4 ícones circulares (`LinkedIn`, `Facebook`, `X`, `YouTube`) | `[NÃO DOCUMENTADO]` | `[DOCUMENTADO — web]` |

## 3. Áudio, Fontes e Efeitos Especiais
- **Trilha sonora e SFX:** Música de fundo, trovões de Zeus, impacto de pedras, som de queda em cascata e fanfarra de bônus são `[NÃO DOCUMENTADO]` na captura web estática.
- **Bitmap fonts e numeração dinâmica:** Fontes usadas em orbes multiplicadores (`2x`–`500x`), contadores de ganho e títulos de `BIG WIN` são `[NÃO DOCUMENTADO]`.
- **Partículas / VFX:** Chamas nos braseiros e brilho azul na mão de Zeus aparecem estáticos no frame capturado `[DOCUMENTADO — web]`; sistema de partículas em tempo real é `[NÃO DOCUMENTADO]`.

## 4. Diretrizes de Produção para CORE_ZERO
- **Bloqueio de cópia:** Nenhum SVG, PNG ou trecho do `rendered.html` capturado pode ser movido ou referenciado em `apps/player/` (`ALL_RIGHTS_RESERVED_REFERENCE_ONLY`) `[DOCUMENTADO — web]`.
- **Conjunto mínimo autoral a produzir:**
  - `1` cenário templo mitológico em `16:9` e variação adaptada para portrait `[INFERIDO]`.
  - `1` personagem lateral direito em pose idle + pose de disparo de multiplicador `[INFERIDO]`.
  - `1` moldura `6×5` com divisórias sutis e backplate escuro de alto contraste `[INFERIDO]`.
  - `9` símbolos regulares distintos por forma+cor, `1` símbolo Scatter e `1` orbe multiplicador parametrizável (`2x`–`500x`) `[INFERIDO]`.
  - `1` HUD completo (spin, ajuste de aposta, saldo, ganho, modal de regras e toggle de som/movimento) `[INFERIDO]`.
- **Otimização de textura:** Renderizar valores de multiplicador via texto dinâmico sobre sprite base único em vez de gerar centenas de texturas estáticas `[INFERIDO]`.

## 5. Checklist de Inventário Pendente de Captura Interativa
- Capturar lista completa dos símbolos pagantes e aparência do símbolo Scatter após desbloquear o modal `18+` `[NÃO DOCUMENTADO]`.
- Documentar proporção exata dos botões do HUD inferior (`Spin`, `+`, `-`, `i`) em estado ativo de jogo `[NÃO DOCUMENTADO]`.
- Registrar sprites de orbes multiplicadores por faixa de valor (se mudam de cor entre `2x`, `10x`, `50x`, `500x`) `[NÃO DOCUMENTADO]`.
- Validar formato de empacotamento preferencial na suíte `CORE_ZERO` (SVG vetorial leve + spritesheets locais autorais) `[INFERIDO]`.
- Mapear dimensões exatas dos 11 selos de prêmios caso exibidos em página catálogo interna (`[NÃO DOCUMENTADO]`).
- Confirmar ausência de dependências externas (`cdn-cookieyes`, `demogamesfree`) no bundle final offline `[INFERIDO]`.
