# Engenharia Tipográfica — NobreBet

## Inventário Real
- **Display/Body:** `Ubuntu Sans` (variável `100..800`, WOFF2 local) + `Noto Sans Display` / `Noto Serif Display` (OFL 1.1, WOFF2 local).
- **Mono/Numérica:** `ui-monospace` + `font-variant-numeric: tabular-nums`.

## Regras Aplicadas
- **Kerning & Tracking:** `font-kerning: normal`; display `-0.025em`, headings `-0.015em`, body `0`, overline/labels `+0.06em`.
- **Tabular Numbers:** obrigatório (`tabular-nums`) em saldos FCRED, tabelas do Backoffice, métricas, datas e contadores.
- **Leading & Line Length:** `1.2` em títulos, `1.5` em corpo, `max-width: 65ch` em textos longos (Suporte, Privacidade, Termos).
- **Widow:** `text-wrap: balance` em títulos (`h1`–`h3`) e `text-wrap: pretty` em parágrafos (com fallback progressivo).
- **Inputs mobile:** `>= 16px` para impedir zoom automático no iOS Safari.
