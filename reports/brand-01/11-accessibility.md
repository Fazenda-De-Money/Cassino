# 11 — Acessibilidade (`axe-core` WCAG 2.2 AA)

- **Escopo automatizado:** `axe-core` (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`) executado em Dark e Light no Player e no Backoffice across 8 viewports (`95` verificações totais).
- **Correções aplicadas durante a missão:**
  1. `.pa-bottom` no Player migrada do fundo escuro fixo legado para `var(--pa-header-bg)` (eliminando 5 nós de baixo contraste no tema claro mobile).
  2. `--primary` no tema escuro ajustado de `#B88245` para `#C69152` e filtro ativo de notificações para `var(--accent-gold)` (`#E4B779`), eliminando as violações residuais sobre `#25282C`.
- **Resultado final automatizado:** `0` violações críticas ou sérias (`axeCriticalOrSeriousTotal = 0`), `0` overflow horizontal, `0` inputs `< 16px`, `0` alvos `< 40px`.
- **Nota de honestidade técnica:** Testes automatizados não cobrem integralmente leitores de tela nem avaliação humana de todos os critérios WCAG 2.2 AA; revisão manual complementar permanece recomendada antes de produção.
