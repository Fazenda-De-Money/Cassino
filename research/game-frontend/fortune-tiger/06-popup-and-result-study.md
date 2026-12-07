# 06 — Catálogo de Pop-ups e Apresentação Neutra de Resultado

## 1. Pop-ups e Overlays Identificados (Seção 9)

| Componente | Classificação | Composição, Camadas & Legibilidade | Entrada / Saída / Mobile |
|---|---|---|---|
| **Banner Inline de Resultado (`Win 48.00` + linha `24.00`)** | `POPUP_OBSERVED` | Faixa fixa na base da moldura (`y: 67.5%–75.5%`), substitui o slogan `Win up to 2500x!`; borda dourada ornamentada, fundo verde `#80c42c`, texto branco com outline escuro (contraste bruto `2.13:1` sem o outline!) + `24.00` sobre a linha | `NOT_OBSERVED` animação; zero deslocamento de layout porque ocupa exatamente a faixa já reservada em `idle` |
| **Celebrações `Big / Mega / Super Mega Win` (`20x / 35x / 50x`)** | `POPUP_DOCUMENTED` / `POPUP_NOT_OBSERVED` | Documentado em material oficial PG Soft como placa central sobre o palco com chuva de moedas, contagem progressiva e badge de tier | **Proibido copiar celebração desproporcional ou falsa vitória** no CORE_ZERO |
| **Gaveta de Ajuste de Valor (`Bet Size × Bet Level`)** | `POPUP_DOCUMENTED` / `POPUP_NOT_OBSERVED` | Bottom-sheet sobre a metade inferior em mobile ao tocar no indicador de aposta | Não aplicável (CORE_ZERO usa cenários sintéticos FCRED sem aposta real) |
| **Menu Secundário (`☰` -> Paytable / Rules / History / Audio)** | `POPUP_DOCUMENTED` / `POPUP_NOT_OBSERVED` | Painel overlay em tela cheia ou drawer com navegação por ícones inferiores | Equivalente no CORE_ZERO já implementado via modal acessível `ℹ` (`useModalAccessibility`) |

## 2. Rejeição Ética e Técnica de Padrões Compulsivos
- **Removidos explicitamente na adaptação CORE_ZERO:** banners promocionais `Win up to 2500x!`, contadores crescentes prolongados de moedas, chuva de ouro bloqueando o fluxo, feedback sonoro/visual eufórico desproporcional em ganhos baixos (< 1×), botões de `AUTOPLAY` e `TURBO` acelerado.

## 3. Componente Neutro de Resultado Proposto para o CORE_ZERO
- **Unificação sem redundância:** Substituir a dupla legenda atual do `/portfolio/slots` (caixa de texto dentro do card do canvas + `portfolio-outcome-bar` fora) por **uma única faixa integrada na base da moldura Esmeralda** (`min-h-[52px]`).
- **Estados nítidos e acessíveis (WCAG >= 4.5:1):**
  - `IDLE`: `"Três rolos prontos · Regra DOUBLE_CHERRY · Cenário 1/2"` (`#141824` sobre `#1e2433` ou `--surface`).
  - `PLAYING`: `"Cilindros em movimento..."` (respeita política anti-spoiler `10D`).
  - `COMPLETED` (condição atendida): fundo verde escuro `#0d3823`, borda `#16b364`, texto `#f8fafc` (contraste `> 11:1`), ex.: `"CHERRY | LEMON | CHERRY · Regra atendida (5/4)"`.
  - `COMPLETED` (não atendida): fundo neutro grafite `#1b202c`, borda `#475569`, texto `#e2e8f0`, ex.: encerramento calmo sem alerta punitivo.
- **Entrada/Saída:** `opacity` + `translateY(4px -> 0)` em `150ms ease-out` (instantâneo em `prefers-reduced-motion`).
