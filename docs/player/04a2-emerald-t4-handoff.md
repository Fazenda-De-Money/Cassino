# Handoff Esmeralda Clássica (`04A.2`) — Terminal 3 -> Terminal 4

Tokens, tipografia, ativos visuais originais e regras de responsividade da identidade aprovada (**Proposta A — Esmeralda Clássica**).

## 1. Arquivos Fonte para Consumo do Terminal 4

1. **Tokens JSON canônicos:** `docs/player/emerald-design-tokens.json`
2. **CSS Vars (`:root` + `:root[data-theme="light"]`):** `apps/player/src/app/globals.css`
3. **Contratos TypeScript congelados:** `apps/player/src/components/layout/shell-contracts.ts` (`MobileHeaderProps`, `MobileDrawerProps`, `FilterSheetProps`, `MobileSafeAreaProps`, `AppShellProps`)
4. **Rotas compartilhadas:** `apps/player/src/config/navigation.ts` (`SHELL_NAV_GROUPS`, `DESKTOP_PRIMARY_NAV_ITEMS`) e modelos (`src/config/emerald-catalog-showcase.ts`).

## 2. Paleta, Tipografia, Espaçamentos e Imagens Originais

- **Paleta Dark Default:** canvas `#181a22`, superfície nav `#1f222e`, cards `#222532`, controles `#2b2f40`, borda `#363c52`, acento esmeralda `#16b364` (hover `#129a55`, texto `#07190f`), destaque ouro `#e5b54d`, faixa superior `#f3f5f8` / `#1c1f28`.
- **Paleta Light Theme (WCAG AA >= 4.5:1):** canvas `#f6f8fb`, superfície `#edf1f7`, card `#ffffff`, esmeralda acessível `#0c7c43` com texto `#ffffff`.
- **Tipografia:** `"Ubuntu Sans"`, `"Noto Sans"` (`400`, `500`, `600`, `700`); inputs sempre `>= 16 px`; `.tabular-nums` em contadores.
- **Espaçamentos & Raios:** escala base-4 (`4..64 px`), botões/campos `6 px`, cards ilustrados `10 px`, badges `9999 px`.
- **Imagens Originais em `apps/player/public/art/emerald/`:**
  - `/art/emerald/hero-emerald.jpg`
  - `/art/emerald/model-roulette.jpg`
  - `/art/emerald/model-slots.jpg`
  - `/art/emerald/model-dice.jpg`
  - `/art/emerald/model-coin.jpg`

## 3. Componentes Compartilháveis e Regras de Responsividade

- **Faixas oficiais:** `Mobile 320–767 px`, `Tablet 768–1023 px`, `Desktop compacto 1024–1179 px`, `Desktop completo >= 1180 px`.
- **Proibições permanentes:** zero sidebar fixa, zero rail lateral, zero `MobileBottomNav` global.
- **Componentes T3 reutilizáveis por T4:** `ResponsiveContainer` (`max-w-[1120px]`), `EmeraldHeroBanner`, `EmeraldHomeShowcase` (ou cards individuais seguindo `CATALOG_V1` e `PRESENTATION_V1` congelados).
- **Slots reservados ao T4 em `AppShell`:** `renderMobileHeader`, `renderMobileDrawer` (`< 1024 px` com `inert` no `#cz-app-shell` e retorno de foco via `returnFocusRef`) e `renderSafeAreaWrapper`.
