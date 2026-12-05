# 07B — Distribuição Offline do Consumer SDK `@core-zero/consumer-lab@0.2.0` (`T4` / `T3`)

- **Missão:** `CORE_ZERO — MISSION 07B` (Terminal 2)
- **PRs vinculados:** `PR-T02-060` (`427acfd`), `PR-T02-061` (`495915f`, `bf94402`), `PR-T02-067` (`80fb866`, `3d0c105`)
- **Política:** `LOCAL_ONLY = TRUE` · zero `npm publish` · zero alteração em `apps/player` ou worktree do `T4`

## 1. Resolução da Indisponibilidade Reportada pelo `T4` (`06D`)

Na Missão `06D`, o Terminal 4 (`core-zero-t04-player-mobile/docs/presentation-06d/01-consumer-sdk-audit-and-duplication.md`) consultou o T2 em `9e17b14` (`05A.1`) e registrou `CONSUMER_SDK_06B_PACKAGE = UNAVAILABLE`.
O pacote empacotado da Missão `06B` está agora disponível, verificado e congelado com hash determinístico no ambiente local do Terminal 2:

| Campo | Valor Verificado |
| --- | --- |
| **Nome & Versão** | `@core-zero/consumer-lab` · **`0.2.0`** |
| **Caminho absoluto (`.tgz`)** | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/releases/core-zero-consumer-lab-0.2.0.tgz` |
| **SHA-256 (`.tgz`)** | `4a07e6805a6907efdf68e646d4a4686e87590dea88ff271e4b6398561b13ccac` |
| **Manifesto absoluto** | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/releases/core-zero-consumer-lab-0.2.0.manifest.json` |
| **SHA-256 (manifesto)** | `6905fa38c97f3a9be3872524ae435336fb82fb3789032a228c836972628ee974` |
| **Regeneração determinística** | `./scripts/t02/verify-sdk-distribution.sh` (dispara `build-consumer-sdk-release.sh` se ausente) |

## 2. Instalação Offline e Dependências Obrigatórias

Como `reports/releases/` é ignorado no Git (`LOCAL_ONLY = TRUE`), valide e instale localmente sem registro remoto:

```bash
# 1. Confirmar integridade SHA-256 e teste em projeto limpo (T2):
cd /home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine
./scripts/t02/verify-sdk-distribution.sh

# 2. Instalar offline no consumidor T4/T3:
pnpm add /home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/releases/core-zero-consumer-lab-0.2.0.tgz
```

- **Dependências runtime no Browser (`@core-zero/consumer-lab` / `./browser`):** **0 dependências obrigatórias** e zero `@types/node` (verificado com `CONSUMER_TMP_BROWSER_OK` e `CONSUMER_TMP_BROWSER_TYPES_OK`).
- **PeerDependency opcional/Node (`@core-zero/consumer-lab/node`):** `ajv` `^8.20.0` (licença `MIT`). `typescript` (`5.9.3`, `Apache-2.0`) é apenas build-time.
- **Exports disponíveis:** `.`, `./browser`, `./node`, `./schemas/event-book-v1.schema.json`, `./schemas/visual-op-v1.schema.json`, `./fixtures/approved/manifest.json` (`19` fixtures) e `./package-manifest.json`.

## 3. Exemplo Browser-Safe e Substituição 1:1 no `T4` (`sdk-bridge/`)

- Exemplo canônico sem `node:*`, `process`, `Buffer`, `require` ou mutação de DOM: `consumer-lab/examples/browser-safe-stage.ts` (`runBrowserSafeStageDemo`).

| Peça Temporária no `T4` (`06D`) | Substituto Oficial `@core-zero/consumer-lab@0.2.0` | Fronteira Mantida |
| --- | --- | --- |
| `sdk-bridge/contracts.ts` | Exports `.` / `./browser` (`EventBook`, `VisualOp`, `ConsumerState`, `RendererAdapter`, `PixiAdapter`, `SVGAdapter`, `DOMAdapter`, `PayoutBannerViewModel`) | Sem arte/CSS/React no SDK |
| `sdk-bridge/event-book-validation.ts` | `validateRawOrParsedEventBook` + `./schemas/event-book-v1.schema.json` + `./schemas/visual-op-v1.schema.json` (ou `./node` em testes Node) | BigInt exato até `MAX_SAFE_INTEGER` |
| `sdk-bridge/presentation-runtime.ts` | `createStagePresentationSession` / `StagePresentationSession` + `PresentationConsumer` (`skip()`, `replay()`, `cancel()`, `dispose()`) | T4 preserva palcos Pixi/SVG Esmeralda Clássica |
| `adapters/model-stage-adapters.ts` | Mantido no `T4` (`createStageAdapterPair`) | Consome apenas `VisualOpDispatcher` e adaptadores do T4 |
