# 11 — Acessibilidade (`ACCESSIBILITY_STATUS = VERIFIED_LOCAL`)

- **Ferramenta executada:** `axe-core 4.x` via Playwright contra Chrome real (`wcag2a`, `wcag2aa`, `wcag21aa`), em tema escuro e tema claro (`/?theme=light` no Player).
- **Evolução ANTES -> DEPOIS (`86` verificações):**
  - Violações `axe-core` (`critical`/`serious`): **`1 -> 0`** (resolvida `scrollable-region-focusable` na Matriz RBAC de `/backoffice/permissions` em `390×844`).
  - Campos de formulário com fonte `< 16 px`: **`58 -> 0`** (`font-size >= 16px` aplicado em busca, filtro, suporte, auth pill e formulários administrativos).
  - Controles visíveis com largura/altura `< 40 px`: **`9 -> 0`** (mínimo `44×44 px` restaurado em links de suporte, botão de cadastro e download no Backoffice).
  - Termos técnicos crus visíveis na UI: **`3 -> 0`** páginas.
  - Erros de hidratação React e erros de página: **`0`** antes e **`0`** depois.
