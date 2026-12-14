# Acessibilidade (WCAG 2.2 AA)

- Foco visível permanente (`focus-visible` com outline bronze de alto contraste).
- Navegação completa por teclado (`Tab`, `Enter`, `Space`, `Escape`, setas em menus/tabs/combobox).
- `prefers-reduced-motion: reduce` + controle manual persistente desativando movimentos não essenciais e mantendo 100% da semântica (`aria-current`, `aria-expanded`, `role="dialog"`).
- Validação automatizada com `axe-core` (`0` violações `critical/serious`) complementada por checagem manual de foco e contraste (sem declarar conformidade integral apenas por `axe-core`).
