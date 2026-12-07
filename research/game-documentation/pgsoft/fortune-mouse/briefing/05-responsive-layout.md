# 05 — Layout Responsivo: Fortune Mouse

## 1. Viewport Alvo e Plataformas Suportadas
- **Resolução Ótima Oficial:** `1080×2340 px`, proporção obrigatória **`19.5:9`** `[DOCUMENTADO — p. 4]`.
- **Plataformas:** `iOS, Android, HTML5, MacOS, Windows` `[DOCUMENTADO — p. 4]`.
- **Orientação:** Retrato (*portrait*) nativa em toda a suíte visual do jogo `[DOCUMENTADO — p. 5, 6, 7]`.

## 2. Matriz de Zonas Verticais (Retrato 19.5:9)
Proporções derivadas visualmente dos screenshots oficiais `[INFERIDO]`:

| Zona Vertical | % Altura Est. | Conteúdo no Main Game | Conteúdo na Feature | Status |
| :--- | :--- | :--- | :--- | :--- |
| Topo Cênico | ~15% | Cerejeiras + telhado verde/ouro | Telhado + Rato segurando cumeeira | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |
| Grade 3×3 | ~35% | 3 cilindros + marcadores `1..5` | Reel 2 travado + Reels 1/3 girando | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |
| Banner Evento | ~6% | Faixa ticker / `WIN` | `"Fortune Mouse Feature!"` | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |
| Palco Inferior | ~22% | Rato da Fortuna + pilares/moedas | Placa grande `"Respin Until Win"` | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |
| Telemetria HUD | ~6% | `Wallet`, `Bet`, `Win` | `Wallet`, `Bet`, `Win` | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |
| Barra Controles | ~16% | `TURBO`, `-`, `SPIN`, `+`, `AUTO`, `≡` | `TURBO`, `-`, `SPIN`, `+`, `AUTO`, `≡` | `[DOCUMENTADO — p. 5, 6]` / `[INFERIDO]` |

## 3. Adaptação por Dispositivo e Safe Areas
- **Mobile Portrait (19.5:9 — ex. 1080×2340):** Preenchimento integral sem cortes; grade alinhada ao terço superior-central e `SPIN` na zona natural do polegar `[DOCUMENTADO — p. 4, 5]` / `[INFERIDO]`.
- **Mobile 16:9 / Tablets:** Redimensionamento proporcional preservando a moldura `19.5:9` sem distorcer as células quadradas/retangulares dos cilindros `[INFERIDO]`.
- **Desktop (`MacOS, Windows, HTML5`):** Suporta atalhos de teclado (`<Space>` inicia e segura para giros contínuos na versão PC) com contêiner centralizado em tela cheia ou janela `[DOCUMENTADO — p. 9]` / `[INFERIDO]`.
- **Safe Areas (Notch / Home Indicator):** Margens internas discretas no topo acima do título `"Fortune Mouse"` e abaixo da barra de controles `[INFERIDO]`.
- **Breakpoints CSS/Viewport Exatos:** Regras de breakpoint, escalonamento DPR e comportamento em telas <360px não constam no PDF `[NÃO DOCUMENTADO]`.
