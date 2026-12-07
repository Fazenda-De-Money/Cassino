# Inventário de Assets — Lucky Jaguar (TaDa Gaming)

Inventário compilado das 11 fatias da captura web (`slice-desktop-01..04.png`, `slice-mobile-01..07.png`), `metadata.json` e `text.txt`. Sprites individuais do client HTML5 não estão isolados nesta captura `[NÃO DOCUMENTADO]`.

## 1. Assets Visuais do Jogo Observados

| Asset / ID Visual | Tipo | Descrição e Dimensão Documentada | Origem |
|---|---|---|---|
| `art-in-game-super-win` | Cena promocional de jogo | Arte `1920 x 780 px` (base64 JPEG) com grade `3x3`, `SUPER WIN 200 → 700.3` e Deus Jaguar | `[DOCUMENTADO — web]` |
| `art-news-banner-212` | Banner editorial do artigo | `TaDa_news_banner_212.webp` (`1920 x 780 px`) com Jaguar à esquerda e título `TaDa x GMB` | `[DOCUMENTADO — web]` |
| `char-jaguar-god` | Personagem interativo | Deus Jaguar com cocar vermelho/verde/azul, colar de presas, pulseiras e orbe roxo/dourado | `[DOCUMENTADO — web]` |
| `logo-lucky-jaguar` | Logotipo do jogo | Letras douradas ornamentadas com contorno escuro sobre folhagem tropical | `[DOCUMENTADO — web]` |
| `frame-aztec-3x3` | Moldura dos cilindros | Estrutura de pedra entalhada com glifos no topo, cristais azuis e vegetação | `[DOCUMENTADO — web]` |
| `vfx-super-win-coins` | Overlay e moedas de vitória | Texto `SUPER WIN`, valores `200` / `700.3`, pirâmide dourada e chuva de moedas | `[DOCUMENTADO — web]` |
| `sym-visible-set` | Símbolos parcialmente visíveis | Potes/urnas douradas, folhas/flores verdes e moedas visíveis ao redor do overlay | `[DOCUMENTADO — web]` |

## 2. Assets Institucionais e de Navegação Web

| Asset | Função | Dimensão (`metadata.json`) | Origem |
|---|---|---|---|
| `tadalogo_2.png` | Logo oficial `TaDa GAMING` | `334 x 122 px` | `[DOCUMENTADO — web]` |
| `flag_*.png` (16+ bandeiras) | Seletor de idioma e `Certified Market` | `125 x 83 px` (maioria), `250 x 167 px` (`FR`), `120 x 80 px` (`GR`) | `[DOCUMENTADO — web]` |
| `icon_linkedin.png` / `icon_copylink.png` | Botões de compartilhamento | `36 x 36 px` | `[DOCUMENTADO — web]` |
| `TaDa_news_banner_533-*.webp` | Card de notícia relacionada | `1920 x 780 px` (e demais banners da seção `Related News`) | `[DOCUMENTADO — web]` |

## 3. Lacunas de Inventário In-Game e Diretrizes `CORE_ZERO`

- **Paytable completo:** Conjunto integral de símbolos regulares, Wild e eventuais símbolos multiplicadores do `Lucky Jaguar` original `[NÃO DOCUMENTADO]`.
- **HUD e modais:** Botões de controle (`Spin`, `Bet`, `Turbo`, `Autoplay`, `Balance`, `WIN`) e telas internas de Regras/Histórico `[NÃO DOCUMENTADO]`.
- **Áudio:** O texto confirma trilha sonora dinâmica (`dynamic soundtrack`), porém sem lista de faixas BGM ou efeitos SFX `[DOCUMENTADO — web]` / `[NÃO DOCUMENTADO]`.
- **Uso exclusivo de referência:** Imagens base64/WebP extraídas da captura nunca devem ser incorporadas ao código de `apps/player/`, servindo apenas como guia cromático e de composição `[INFERIDO]`.
