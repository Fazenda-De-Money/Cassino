# 04 — Design System e Tokens (Dark + Light)

## Tema Escuro (Grafite & Bronze)
- Fundo `#121212` · Superfície `#1C1E21` · Card `#25282C` · Borda `#34383E`.
- Bronze oficial `#B88245` (CTA/destaques) ajustado em `--primary` interativo para `#C69152` para garantir contraste AA `>= 4.95:1` tanto em texto sobre `#25282C` quanto com texto `#121212` sobre botão (`> 6.4:1`).
- Bronze claro `#E4B779` para links, kickers e ícones ativos (`> 7.8:1` sobre `#25282C`); bronze escuro `#7A4A1E` restrito a bordas/preenchimentos com texto `#F2EDE7` (`6.57:1`).
- Texto primário `#F2EDE7`, secundário `#B8B8B8`. Cores semânticas preservadas (`#34C38F`, `#C82333`/`#FF8A90`, `#E4B779`, `#8AB4E8`).

## Tema Claro (Marfim Quente & Bronze Escuro)
- Fundo `#F2EDE7` · Superfície `#FFFFFF` · Elevação `#E8E1D7` · Borda `#DDD5CA`.
- Texto `#25282C` (`13.1:1`), secundário `#5C6066` (`>= 5.4:1`), primário `#8A5728` com texto `#FFFFFF` (`6.36:1`), destaque `#7A4A1E` (`6.36:1`).
- Aplicado integralmente em `globals.css` (Player e Backoffice), `lab-base.css` e `a.css` (`:root[data-theme="light"]`).
