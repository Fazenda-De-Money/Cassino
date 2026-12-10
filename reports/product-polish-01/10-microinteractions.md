# 10 — Microinterações e Movimento (`MICROINTERACTIONS_STATUS = VERIFIED_LOCAL`)

- **Escopo:** Transições compositor-only (`transform` / `opacity`), sem atrasos artificiais, sem estímulos compulsivos e sem novas bibliotecas de animação.
- **Melhorias implementadas:**
  - Feedback tátil `:active` (`scale(0.98)`) em chips, setas do hero e botões do Backoffice; efeitos `:hover` isolados em `@media (hover: hover)` no Player (`a.css`).
  - Suporte integral a `[data-reduced-motion="true"]` além de `@media (prefers-reduced-motion: reduce)` em [a.css](../../apps/player/src/design-lab/a/a.css), [lab-base.css](../../apps/player/src/design-lab/shared/lab-base.css) e [globals.css](../../apps/backoffice/src/app/globals.css), incluindo suspensão das animações `.pa-hero-dot-fill`, `.pa-search-pop` e `.pa-pop`.
  - Diálogos/drawers móveis do Player e Backoffice com fechamento via `Escape` e restauração do foco ao disparador.
  - Preloader e telas de entrada 18C preservados intactos.
