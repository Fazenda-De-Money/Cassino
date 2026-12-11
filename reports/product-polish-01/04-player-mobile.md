# 04 — Player Mobile (`PLAYER_MOBILE_STATUS = VERIFIED_LOCAL`)

- **Viewports avaliados:** `320×568`, `360×800`, `390×844`, `430×932` e tablet `768×1024`.
- **Ajustes realizados:**
  - Zero autozoom no Safari iOS: campos de busca, filtro e autenticação padronizados com `16 px` (`text-base`).
  - Menu inferior móvel (`.pa-msheet`) com `Escape` e restauração do foco ao fechamento ([ShellA.tsx](../../apps/player/src/design-lab/a/ShellA.tsx)); grade de categorias adaptada para `2` colunas abaixo de `375 px` (`320 px` sem cortes).
  - Minha Conta mobile recebeu barra de navegação horizontal rolável (`touch-action: pan-x`, `overscroll-behavior-x: contain`, `min-h-11`) permitindo trocar de seção em 1 toque ([AccountLayoutShell.tsx](../../apps/player/src/components/account/AccountLayoutShell.tsx)).
  - **Resultados:** `0 px` overflow horizontal em todos os viewports, `0` inputs `< 16 px`, `0` alvos `< 44 px`.
