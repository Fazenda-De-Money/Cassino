# 01 — Revisão Funcional Independente Integrada

Auditoria executada sobre `Cassino-integration-01` (`INTEGRATION-RC-01`) antes de aplicar correções em trabalho isolado (`Cassino-functional-03`).

## Verificações no Sistema Integrado
- Confirmada integridade SHA-256 dos artefatos de `INTEGRATION-01` e evidências em vídeo (`04-backoffice-mfa.webm`, 10,56s).
- Confirmada causa do bailout SSR: chamadas diretas de `useSearchParams()` dentro da árvore visual (`LabProvider`, `ShellA`, `GameSheet`, `CatalogA`, `login/page.tsx`, `register/page.tsx`, `recover/page.tsx`) suspendiam no `<Suspense fallback={<div .../>}>` entregando HTML inicial vazio.
- Confirmados 6 títulos `/jogos/arcade/*` abrindo `<iframe>` apontando para `/arcade/<slug>/index.html` inexistente (`404`) por depender de `apps/player/scripts/build-arcade-games.mjs` com 3 repositórios externos sem licença validada.
- Confirmada manutenção da identidade aprovada Esmeralda Bet (`#0B1411`, `#10C27A`, `#D9B56A`) sem regressão visual.
