# Relatório de Acessibilidade Automatizada (`@axe-core/playwright` — WCAG 2.0 A/AA)

**Ferramenta:** `@axe-core/playwright` (`AxeBuilder` tags `["wcag2a", "wcag2aa"]`, instalado estritamente em `devDependencies`, `0 B` no bundle de produção).

**Suíte E2E:** `apps/player/tests/e2e/accessibility-axe.spec.ts`

**Execução Observada:** `2 passed (13.6s)` — **0 violações `critical` ou `serious`**.

## Matriz Auditada

| Cenário / Eixo | Rotas Cobertas | Resultado |
| :--- | :--- | :--- |
| Tema Escuro Padrão (`data-theme="dark"`) | `/`, `/login`, `/catalog`, `/simulation`, `/simulation/roulette_eu`, `/verification` | `0` violações `critical`/`serious` |
| Tema Claro Alternado (`data-theme="light"`) | `/catalog`, `/simulation/roulette_eu`, `/verification` | `0` violações `critical`/`serious` |
| Mobile `390x844` + `reducedMotion: "reduce"` | `/verification` (abas Tab & alerta sintético) | `0` violações `critical`/`serious` |
| Navegação por Teclado (`Tab`) | Skip-link `"Pular para o conteúdo principal"` recebe foco imediato | Verificado |

## Garantias Estruturais Mantidas

- Todos os botões e ações principais preservam área tátil `min-h-11` (`44 px`).
- Cada gráfico `<svg>` em `AdvancedStatCharts.tsx` acompanha tabela HTML (`<table>` / `sr-only`) equivalente e `role="img"` descritivo.
- Os módulos PixiJS (`PixiRouletteCanvas`, `PixiSlotsCanvas`) oferecem alternativa textual `aria-live="polite"` e desativam animação automaticamente sob `prefers-reduced-motion`.
