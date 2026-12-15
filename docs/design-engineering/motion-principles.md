# Princípios de Motion Design — NobreBet

## Budget de Durações (`src/lib/motion/`)
- `instant: 0ms` · `fast: 100ms` (press) · `short: 150ms` (hover/tooltip) · `normal: 200ms` (estado/fade) · `medium: 260ms` (accordion/sheet) · `long: 320ms` (sidebar/drawer) · `limit: 400ms` (teto habitual).
- **Springs padrão:** `{ mass: 0.1, stiffness: 180, damping: 18 }` (interrompíveis, sem enfileirar cliques rápidos).
- **Propriedades permitidas:** exclusivamente `transform` e `opacity` (compositor GPU), `blur` restrito a ícones pequenos (`<= 24px`) em transições de `<= 160ms`.
- **Ética & Compliance:** proibido usar antecipação, stagger ou pico-e-fim para estimular repetição de jogos, urgência artificial ou retenção compulsiva.
