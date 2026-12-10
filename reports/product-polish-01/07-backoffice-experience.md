# 07 — Experiência do Backoffice (`BACKOFFICE_STATUS = VERIFIED_LOCAL`)

- **Telas revisadas via proxy mTLS (`https://127.0.0.1:4523`):** `/login`, `/backoffice`, `/backoffice/support`, `/backoffice/content`, `/backoffice/reports`, `/backoffice/users`, `/backoffice/permissions`, `/backoffice/audit` e `/backoffice/settings`.
- **Ajustes implementados:**
  - Menu lateral agrupado em **4 áreas operacionais** (`Operação`, `Financeiro & Compliance`, `Conteúdo & Analytics`, `Sistema`), altura adaptada a `100dvh`, backdrop scrim mobile clicável, fechamento via tecla `Escape` e restauração de foco no botão de menu ([AppShell.tsx](../../apps/backoffice/src/components/layout/AppShell.tsx)).
  - Correção da violação `axe-core` (`scrollable-region-focusable`) na Matriz RBAC de [permissions/page.tsx](../../apps/backoffice/src/app/backoffice/permissions/page.tsx) via `tabIndex={0}` e `role="region"`.
  - Inputs/selects/textareas padronizados para `16 px` no Console e `/login`, eliminando `smallInputs` sem relaxar mTLS, TOTP, RBAC ou isolamento contra bypass direto (`:14523` = `HTTP 403`).
