# 03 — Player Desktop (`PLAYER_DESKTOP_STATUS = VERIFIED_LOCAL`)

- **Escopo verificado (`1920×1080`, `1440×900`, `1366×768`):** `/`, `/catalog`, `/favorites`, `/recent`, `/account/*`, rodapé institucional CMS e cabeçalho com carteira demonstrativa `FCRED`.
- **Ajustes realizados:**
  - Busca global no header (`.pa-search input`) e filtro do catálogo (`.pa-filter`) padronizados com `font-size: 16px`, foco via tecla `Escape` e restauração de foco ([ShellA.tsx](../../apps/player/src/design-lab/a/ShellA.tsx)).
  - Cabeçalhos de página (`.pa-page-head`) com `flex-wrap: wrap` para evitar colisões entre título e contador.
  - Rodapé CMS (`.pa-cms-footer`) sem `opacity: .85` fixa (agora `color: var(--l-muted)`) e links com `min-height: 44px`.
  - Mantidos integralmente os bloqueios de `PGSoft` (`410`), `Arcade Crash` (`403`), títulos não licenciados e rotulagem demonstrativa sem dinheiro real.
