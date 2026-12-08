# 05. Documentação de Integração e Handoff — Fortune Tiger (`T05`)

- **Rota experimental:** `http://127.0.0.1:3505/games/fortune-tiger` (galeria em `http://127.0.0.1:3505/`).
- **Contrato compatível:** cada cena (`base-loss`, `line-win`, `respin-feature`, `full-board-x10`) em `scenes.mjs` carrega um envelope `event-book-v1` validado pela Camada B (`validateEventBookSemantics`) de `@core-zero/consumer-lab@0.2.0`.
- **Fronteira com aplicação principal:** `apps/player/`, `contracts/`, `consumer-lab/`, ledger, RNG e PostgreSQL permanecem 100% intocados (`git diff origin/main -- contracts/ consumer-lab/ apps/player/` vazio).
- **Caminho de handoff futuro:** o responsável pela galeria editorial pode consumir apenas os módulos autorais de `labs/t05-external-game-lab/public/games/fortune-tiger/` e conectar `StagePresentationSession` do `@core-zero/consumer-lab@0.2.0` às transições `triggerScene`/`snapScene`, mantendo aprovação humana prévia.
