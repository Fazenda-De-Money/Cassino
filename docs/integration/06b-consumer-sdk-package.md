# 06B — Pacote Versionado Local do Consumer SDK (`@core-zero/consumer-lab@0.2.0`)

- **Missão:** `CORE_ZERO — MISSION 06B` (Terminal 2)
- **PRs vinculados:** `PR-T02-060` (`427acfd`), `PR-T02-061` (`495915f`, `bf94402`)
- **Pacote:** `@core-zero/consumer-lab` versão `0.2.0` (`LOCAL_ONLY = TRUE`, `npm publish` proibido)

## 1. Artefatos Gerados e Hashes SHA-256

Gerados por `./scripts/t02/build-consumer-sdk-release.sh` (com verificação prévia `FROZEN_CONTRACTS_SHA256_OK: 10/10`):

| Artefato (em `reports/releases/`, gitignored) | SHA-256 |
| --- | --- |
| `reports/releases/core-zero-consumer-lab-0.2.0.tgz` | `4a07e6805a6907efdf68e646d4a4686e87590dea88ff271e4b6398561b13ccac` |
| `reports/releases/core-zero-consumer-lab-0.2.0.manifest.json` | `6905fa38c97f3a9be3872524ae435336fb82fb3789032a228c836972628ee974` |

Hashes dos schemas congelados embutidos no pacote:
- `schemas/event-book-v1.schema.json`: `2d99f5c57212ec85771e8539203cda5756b7e5e391f36d115979f4c38e2f2498`
- `schemas/visual-op-v1.schema.json`: `0b3d96c5f37e9129bd82d6470f753b21135575d6df594d3cfca590201b8b58d1`

## 2. Export Map e Inventário de Dependências

Definido em `consumer-lab/package.json`:
- `.` (`browser` / `import` / `types`) → `./dist/index.js` + `./dist/index.d.ts` (browser-safe, zero `node:*`)
- `./browser` (`import` / `types`) → `./dist/index.js` + `./dist/index.d.ts`
- `./node` (`node` / `types`) → `./dist/node-ajv.js` + `./dist/node-ajv.d.ts` (validador AJV 2020-12 para Node/testes)
- `./schemas/event-book-v1.schema.json` e `./schemas/visual-op-v1.schema.json`
- `./fixtures/approved/manifest.json` (`19` fixtures aprovadas: `8` congeladas + `7` projetor + `4` consumer)
- `./package-manifest.json` (inventário completo de arquivos e SHA-256)

Dependências e licenças:
- `peerDependencies`: `ajv` (`^8.20.0`, licença `MIT`) — usado apenas por `./node` e opcional no browser.
- Build-time apenas: `typescript` (`5.9.3`, licença `Apache-2.0`). Zero dependências runtime obrigatórias no entrypoint de browser.

## 3. Instalação Offline nos Consumidores (`T3` / `T4`)

Sem registro remoto (`LOCAL_ONLY = TRUE`):
```bash
# 1. No repositório do T2, gerar tarball e validar instalação isolada:
./scripts/t02/build-consumer-sdk-release.sh
./scripts/t02/test-consumer-sdk-install.sh

# 2. Em workspace consumidor offline (sem npm publish):
pnpm add ../core-zero-t02-game-engine/reports/releases/core-zero-consumer-lab-0.2.0.tgz
# ou descompactando no vendor/node_modules conforme fluxo offline local do projeto.
```

## 4. Migração do T4 para `StagePresentationSession` (`PR-T02-060`)

- `consumer-lab/src/controller.ts` recebeu `PresentationConsumer.skip()` para avançar imediatamente ao estado conclusivo respeitando `aria-live` e resultado autoritativo.
- `consumer-lab/src/stage-bridge.ts` exporta `createStagePresentationSession` / `StagePresentationSession` com snapshot reativo (`StagePresentationViewModel`), controles completos (`load`, `start`, `pause`, `resume`, `skip`, `replay`, `cancel`, `destroy`), seleção de `FallbackReason` (`reduced_motion_skip`, `context_lost`, `pixi_unavailable`, etc.) e zero manipulação de DOM/React/Pixi/CSS.
- **Fronteira de responsabilidade:** o T2 entrega máquina de estados, dispatcher determinístico, bridge e validação no pacote `@core-zero/consumer-lab`; o T4 substitui a lógica duplicada de orquestração em `use-presentation-controller.ts` por `createStagePresentationSession` mantendo 100% da arte, componentes, tokens e animações **Esmeralda Clássica** no repo `core-zero-t04-player-mobile`.
