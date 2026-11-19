# Contratos Compartilhados do Shell (`Mission 04A — Fase 01`)

Documento de coordenação entre **Terminal 3** (Desktop e Shell Coordenador) e **Terminal 4** (Adaptadores Mobile/Tablet).

## 1. Breakpoints e Regras Definitivas

| Faixa | Largura | Navegação Principal | Proibições Ativas |
| :--- | :--- | :--- | :--- |
| **Mobile** | `320–767 px` | `MobileHeader` + `MobileDrawer` (via slot) | Sem sidebar fixa, sem rail lateral, sem `MobileBottomNav` global |
| **Tablet** | `768–1023 px` | `MobileHeader` + `MobileDrawer` (via slot) | Sem sidebar fixa, sem rail lateral, sem `MobileBottomNav` global |
| **Desktop compacto** | `1024–1179 px` | `DesktopHeader (64 px)` + `DesktopNavigation (48 px)` em modo compacto (`shortLabel`) | Sem sidebar fixa, sem rail lateral, sem hambúrguer |
| **Desktop completo** | `>= 1180 px` | `DesktopHeader (64 px)` + `DesktopNavigation (48 px)` em modo completo (`desktopLabel`) + container `1120 px` | Sem sidebar fixa, sem rail lateral |

## 2. Contratos Congelados (`src/components/layout/shell-contracts.ts`)

As seguintes interfaces permanecem congeladas a partir do commit do branch `feat/t03-41-shared-design-tokens`:

1. **`MobileHeaderProps`:** cabeçalho `< 1024 px` com `drawerId`, `triggerRef`, `compactBrandBelowPx`, `onOpenDrawer`, `onToggleTheme` e `onLogout`.
2. **`MobileDrawerProps`:** drawer overlay `< 1024 px` com `appShellElementId` (para aplicar `inert` no shell), `returnFocusRef`, `groups` (`SHELL_NAV_GROUPS`), `servicesSummary` e fechamento por `Escape`/backdrop/resize `>= 1024 px`.
3. **`FilterSheetProps`:** folha modal `< 1024 px` ligada ao mesmo `CatalogFilterState` (`q`, `family`, `renderer`, `featuredOnly`) dos dropdowns desktop.
4. **`MobileSafeAreaProps`:** wrapper opcional com `edges` (`top`/`right`/`bottom`/`left`) e `minFullDynamicViewport` (`100dvh`) injetável em `AppShellProps.renderSafeAreaWrapper`.
5. **`AppShellProps`:** expõe slots opcionais `renderMobileHeader`, `renderMobileDrawer` e `renderSafeAreaWrapper` para o Terminal 4 acoplar suas implementações sem editar `DesktopHeader`, `DesktopNavigation` ou `ResponsiveContainer`.

## 3. Tokens Sincronizados (`src/app/globals.css`)

- Cores OKLCH dark/light preservadas com adição de `--surface`, `--regulatory-bar-bg` e `--regulatory-bar-fg`.
- Camadas `z-index` unificadas em `0..70` (`--z-base` até `--z-toast`).
- `export const viewport` em `src/app/layout.tsx` com `viewportFit: "cover"` sem bloqueio de zoom (`maximumScale` ausente).
