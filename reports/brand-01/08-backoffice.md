# 08 — Backoffice Administrativo NobreBet

- Identidade NobreBet aplicada no Login mTLS, Sidebar (`BRAND.assets.symbol` + `BRAND.name`), barra superior institucional, Dashboard, CMS, Relatórios/Analytics, Suporte, Usuários, Permissões, Auditoria e Configurações.
- Suporte completo a Tema Claro (padrão operacional) e Tema Escuro (`.dark`), com `0` violações críticas/sérias no `axe-core` em ambos os temas.
- Perímetro privado mantido: mTLS obrigatório em `https://127.0.0.1:4623` (`200`), acesso direto ao upstream `:14623` bloqueado (`403`), zero rotas administrativas no Player.
