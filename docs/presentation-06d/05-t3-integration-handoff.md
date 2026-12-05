# Handoff de Integração T4 → T3 — Mission 06D

- **Origem (T4):** `core-zero-t04-player-mobile` · branch `feat/t04-85-t3-handoff-manifests-and-bundle`
- **Alvo (T3):** `core-zero-t03-shell-04a` (`HEAD a2f2c71`, Missão `05C` concluída)
- **Estado do pacote T2 (`06B`):** `CONSUMER_SDK_06B_PACKAGE = UNAVAILABLE`; referência validada em `@core-zero/consumer-lab@0.1.0` (`HEAD 9e17b14`, `05A.1`).

## 1. Inventário de Propriedade e Merge sem Conflitos

- `git diff --name-only 0097a958..HEAD` confirma **0 alterações** em `apps/player/package.json`, `apps/player/next.config.ts`, `contracts/`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/layout/PlayerShell.tsx`, `src/components/ui/*`, `src/components/renderer/*`, `src/stores/ui-store.ts`, `playwright.config.ts` e `docs/presentation-05d/`.
- Sobreposição entre T4 (`06D`) e T3 (`05C` em `a2f2c71`): **0 arquivos em `src/`**. Permanecem compartilhadas apenas as 5 artes idênticas (mesmo SHA-256) em `apps/player/public/art/emerald/*.jpg`.

## 2. Descoberta Crítica para T3 — PixiJS v8 sob CSP Estrita

- `apps/player/next.config.ts:18` bloqueia `'unsafe-eval'`. Sem `import("pixi.js/unsafe-eval")`, `PIXI.Application.init()` falha em `_unsafeEvalCheck()` (`new Function`) e força fallback SVG mesmo em GPU real.
- T4 corrigiu em `EmeraldRoulettePixi.tsx` e `EmeraldSlotsPixi.tsx` com `Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")])` + `src/lib/presentation/pixi-unsafe-eval.d.ts`.
- **Ação recomendada ao T3:** aplicar o mesmo import condicional em `src/components/renderer/PixiRouletteCanvas.tsx` e `PixiSlotsCanvas.tsx` se optar por manter a rota `/simulation/[model]` com WebGL ativo sob a mesma CSP.

## 3. Contrato dos Adaptadores e Substituição 1:1 pelo Pacote `06B`

| Peça Atual T4 (`src/lib/presentation/sdk-bridge/`) | Substituto 1:1 quando `06B` estiver disponível | Ponto de Troca |
| --- | --- | --- |
| `contracts.ts` | Tipos oficiais `@core-zero/consumer-sdk` | Re-export em `sdk-bridge/index.ts` |
| `event-book-validation.ts` (`ALLOWED_ROOT_KEYS`, `BigInt`, `spec_digest`) | `validateRawOrParsedEventBook` + schemas `event-book-v1` | Função `validateEventBookV1` |
| `presentation-runtime.ts` (`EmeraldPresentationRuntime`) | `PresentationConsumer` do pacote `06B` | `use-consumer-runtime.ts` mantendo `subscribeProgress` |
| `adapters/model-stage-adapters.ts` (`createStageAdapterPair`) | Mantido no T4 (implementa `PixiAdapter` / `SVGAdapter` / `DOMAdapter`) | Compatível nativamente (validado em `consumer-sdk-t2-parity-06d.test.ts`) |

## 4. Checklist de Integração no T3

1. Trazer por merge/cherry-pick os commits da `06D` sobre a árvore após `PR-T04-075`.
2. Conectar a navegação final do `PlayerShell` às rotas `/mobile-shell-preview/stage/[model]` ou importar `<EmeraldStageWorkspace />` nos destinos finais.
3. Rodar no T3: `pnpm typecheck && pnpm lint && pnpm test && pnpm build` e as 3 suítes Playwright (`playwright.presentation-06d.config.ts`, `playwright.presentation-05d.config.ts`, `playwright.mobile-shell.config.ts`).
