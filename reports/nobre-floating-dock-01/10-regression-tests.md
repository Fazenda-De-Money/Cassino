# 10 — Testes de Regressão e Interações Rápidas

- `npx tsc --noEmit`: **0 erros**.
- `npx eslint` nos 5 arquivos novos: **0 erros**.
- `npx vitest run`: **66/66 arquivos · 247/247 testes aprovados** (incluindo `tests/unit/nobre-floating-dock.test.tsx`).
- `next build`: **96/96 rotas compiladas**.
- **Cliques rápidos consecutivos (Playwright):** sequência de 5 cliques a 130ms validada (`rapidClicksOk: true`, `errors: []`).
- **Menu oficial:** `MobileBottomNav` e `ShellA` preservados sem substituição prematura.
