# Decisões de Implementação & Consolidação dos 63 Conceitos

- **Consolidação de duplicidades:** conceitos repetidos entre as listas (Spring, Stagger, OKLCH, Safe Area, Interruptible Animation, Shared Element, Reduced Motion) foram unificados em uma única fonte de verdade (`src/lib/motion/` e `src/styles/design-tokens-oklch.css`).
- **Dispensados com justificativa:**
  - `mix-blend-mode: multiply` global — dispensado para preservar integridade das logos e capas aprovadas (demonstrado apenas no módulo controlado do Lab em tema claro).
  - `View Transition API` global — mantido como melhoria progressiva experimental com fallback seguro (`motion/react` + CSS) para máxima compatibilidade entre navegadores.
  - Pacotes externos adicionais (`vaul`, `cmdk`, `sonner`, `colorjs.io`, `culori`) — dispensados para manter `0` aumento de dependências, implementando os padrões equivalentes de forma enxuta com `motion/react` e matemática OKLCH nativa.
