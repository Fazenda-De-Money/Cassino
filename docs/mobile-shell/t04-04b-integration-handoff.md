# Handoff de Integração T4 → T3 — Mobile & Tablet AppShell (`Mission 04B`)

- **Repositório:** `core-zero` (`apps/player`)
- **Worktree Exclusiva T4:** `/home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile`
- **SHA-base Autorizado (comum ao T3):** `2d380ba018389da22318b788f0a2bb31f9191c3c` (`2d380ba`)
- **Porta Preview Isolada:** `http://127.0.0.1:3304/mobile-shell-preview` (não altera `:3002`)
- **Decisões Definitivas Aplicadas:**
  - `320–767px`: `MobileHeader` (`56px`) + `HamburgerButton` (`48x48px`) + `MobileDrawer` (`min(304px, 86vw)`).
  - `768–1023px`: `MobileHeader` (`60px`, `px-6`) + `HamburgerButton` + `MobileDrawer` (`320px`).
  - `>= 1024px`: navegação horizontal controlada pelo **Terminal 3** (`lg:hidden` em todo módulo T4 + auto-close no resize `>= 1024px`).
  - **Rejeitados nesta arquitetura:** Zero `Left Rail 76px`, zero `MobileBottomNav` global; `StageTouchToolbar` adiada para fase posterior.

## 1. Arquivos Entregues (Zero Arquivos do T3 Modificados)

| Arquivo | Papel | PR |
| --- | --- | --- |
| `apps/player/src/styles/mobile-safe-area.css` | Tokens `--surface`, `--regulatory-bar-*`, `--cz-z-*` (`0..70`), safe areas `env(safe-area-inset-*)`, `100dvh`, compactação `<=419px`, short landscape (`max-height: 450px`) e `0.01ms` `prefers-reduced-motion` | `PR-T04-046` |
| `apps/player/src/components/layout/mobile/types.ts` | Contratos TypeScript públicos (`MOBILE_DRAWER_BREAKPOINT_PX = 1024`, props tipadas) | `PR-T04-046` |
| `apps/player/src/components/layout/mobile/MobileSafeArea.tsx` | Wrapper reutilizável para `pt-safe`, `pb-safe`, `px-safe` e `100dvh` | `PR-T04-046` |
| `apps/player/src/components/layout/mobile/HamburgerButton.tsx` | Trigger tátil `48x48px` (`44x44px` em landscape curto), `aria-controls`, `aria-expanded` | `PR-T04-047` |
| `apps/player/src/components/layout/mobile/MobileHeader.tsx` | Cabeçalho sticky `<1024px` sem colisões em `320px` e `actions` slot | `PR-T04-048` |
| `apps/player/src/components/layout/mobile/useModalAccessibility.ts` | Hook compartilhado de focus trap (`Tab`/`Shift+Tab`), `Escape`, `inert`, lock scroll e auto-close `>=1024px` | `PR-T04-049` |
| `apps/player/src/components/layout/mobile/MobileDrawer.tsx` | Drawer lateral acessível (`role="dialog" aria-modal="true"`) para `<1024px` | `PR-T04-049` |
| `apps/player/src/components/layout/mobile/MobileFilterSheet.tsx` | Folha visual genérica para filtros (`children`, `onClear`, `onApply`) sem lógica de catálogo | `PR-T04-050` |
| `apps/player/src/components/layout/mobile/index.ts` | Barrel exportando componentes e interfaces | `PR-T04-050` |
| `apps/player/src/app/mobile-shell-preview/{layout,page}.tsx` | Rota estática isolada em `:3304/mobile-shell-preview` (`viewportFit: "cover"`, zoom ativo) | `PR-T04-051` |
| `apps/player/tests/unit/mobile-shell.test.tsx` | Testes unitários Vitest (`4/4` passando) | `PR-T04-052` |
| `apps/player/playwright.mobile-shell.config.ts` & `tests/e2e/mobile-tablet-shell.spec.ts` | Matriz Playwright em 14 viewports + `@axe-core/playwright` Dark & Light | `PR-T04-052` |

## 2. Interfaces & Props Públicas

- **`MobileSafeArea({ as, top, bottom, horizontal, fullViewport, id, className, children })`**
- **`HamburgerButton({ open, controlsId, onToggle, buttonRef, className })`** (`@/components/ui/Button` + `lucide-react` `Menu`)
- **`MobileHeader({ brandHref, brandBadge, brandTitle, drawerOpen, drawerId, onToggleDrawer, hamburgerRef, actions, className })`**
- **`MobileDrawer({ id, open, title, groups, currentPath, inertTargetId, returnFocusRef, onClose, footerSlot })`**
- **`MobileFilterSheet({ id, open, title, summaryText, inertTargetId, returnFocusRef, onClose, onClear, onApply, children })`**

## 3. Dependências & Regras de Estilo

- Dependências apenas já presentes no `apps/player`: `react`, `next/link`, `lucide-react`, `@/components/ui/Button`, `@/lib/cn`.
- **Import CSS obrigatório na integração:** `@import "@/styles/mobile-safe-area.css";` ou `import "@/styles/mobile-safe-area.css"` no `app/layout.tsx` (junto de `export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" }` sem `maximumScale: 1`).

## 4. Ordem de Integração Recomendada para o Terminal 3

1. Importar `src/styles/mobile-safe-area.css` e configurar `export const viewport` em `app/layout.tsx`.
2. Adotar `MobileHeader` e `MobileDrawer` no novo `PlayerShell.tsx` apenas para `< 1024px`, conectando `useUiStore.mobileNavOpen` + `hamburgerRef` + `inertTargetId`.
3. Em `>= 1024px`, renderizar a navegação horizontal T3 (zero conflito graças a `lg:hidden` e auto-close no drawer).
4. Compor `MobileFilterSheet` na futura tela `/catalog` passando filtros via `children`.
5. Remover a rota temporária `src/app/mobile-shell-preview/` após a paridade E2E integrada estar verde em `:3002`.
