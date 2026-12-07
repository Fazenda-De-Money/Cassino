# Layout Responsivo — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Resolução alvo oficial:** `1080 x 2340 px` com aspect ratio obrigatório `19.5:9` (portrait mobile) `[DOCUMENTADO — p. 4]`.

## 1. Plataformas e Viewport
- **Plataformas suportadas:** `[DOCUMENTADO — p. 4]` `iOS`, `Android`, `HTML5`, `MacOS`, `Windows`.
- **Orientação primária:** `[DOCUMENTADO — p. 1, p. 4, p. 5]` Retrato (`portrait`) vertical estreito (`19.5:9`), compatível com smartphones modernos com notch/ilha dinâmica no topo.
- **Comportamento em Desktop (`MacOS`/`Windows`):** `[INFERIDO]` Como a tela de jogo documentada possui proporção fixa `19.5:9` (`p. 5, 6, 7`) e há atalho de teclado `<Space>` explícito para PC (`p. 9`), o viewport em desktop centraliza o canvas `19.5:9` em container pillarboxed mantendo a proporção vertical sem distorcer o grid `3x3`. (Layout landscape nativo expandido não é exibido no PDF `[NÃO DOCUMENTADO]`).

## 2. Distribuição Vertical do Palco (`19.5:9`) `[INFERIDO a partir de p. 5–7]`
| Zona Vertical | Faixa Aproximada | Conteúdo | Prioridade de Escala |
|---|---|---|---|
| Safe-area superior + Céu | `0% – 10%` | Relógio/status + céu azul + pétalas | Absorve variações de notch (`16:9` vs `20:9`) |
| Topo arquitetônico + Mascote | `10% – 27%` | Tigre sobre telhado verde-jade | Escala proporcionalmente ao grid |
| Grade principal `3x3` | `27% – 70%` | 3 cilindros × 3 linhas + colunas `1..5` | Núcleo rígido; nunca sofre corte |
| Faixa `Win` / Mensagem | `70% – 76%` | Pergaminho `"Win up to 2500x!"` / valor | Largura travada à moldura do grid |
| HUD de valores + Botões | `76% – 96%` | `Balance/Bet/Win` + `Turbo/-/Spin/+/Auto/≡` | Ancorado na base com folga de toque |
| Safe-area inferior | `96% – 100%` | Barra indicadora inferior mobile | Respeita home indicator iOS/Android |

## 3. Adaptação entre Aspect Ratios e Painéis Modais `[INFERIDO]` / `[DOCUMENTADO — p. 9]`
- **Telas mais altas (`20:9` / `21:9`):** Expandir suavemente a área do céu superior e a extensão vermelha abaixo do console sem alterar o tamanho relativo das células `3x3`.
- **Telas mais curtas (`16:9` / `375x667`):** Comprimir levemente a margem de céu acima da cabeça do tigre e aproximar o HUD inferior preservando alvos táteis mínimos (`>= 44x44px`).
- **Painéis modais (`p. 9`):**
  - `Bet Options`: seletores em roda/scroll para `Bet Size`, `Bet Level`, `Bet Amount` e botão rápido `Max Bet` `[DOCUMENTADO — p. 9]`.
  - `Auto Spin`: seleção de quantidade de giros e opção `More` com 3 limites condicionais (queda de saldo, aumento de saldo, ganho único) `[DOCUMENTADO — p. 9]`.
  - `History`: listagem paginada sob demanda (`Scroll down to the end to load more records`) e seletor por `<Calender Icon>` `[DOCUMENTADO — p. 9]`.

## 4. Limites de Alvos Táteis e Controles (`p. 5, p. 9`)
- **Botão primário (`SPIN`):** `[DOCUMENTADO — p. 5]` Maior alvo tátil da interface, centralizado na zona natural do polegar em uso portrait com uma mão `[INFERIDO]`.
- **Botões secundários (`TURBO`, `-`, `+`, `AUTO`, `≡`):** `[DOCUMENTADO — p. 5, p. 9]` Dispostos em linha única horizontal ao redor do `SPIN`, mantendo espaçamento lateral visível entre si para evitar acionamento acidental.
- **Atalho PC:** `[DOCUMENTADO — p. 9]` `<Space>` dispara giro único; pressionar e segurar `<Space>` dispara giros contínuos até soltar.
