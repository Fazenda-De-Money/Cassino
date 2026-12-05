# CORE_ZERO — Auditoria do Consumer SDK (`@core-zero/consumer-lab`) e Eliminação de Duplicações

- **Branch base T4:** `feat/t04-75-tests-metrics-visual-deliverables-and-prs` (`0097a958`)
- **Fonte T2 consultada (somente leitura):** `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine` (`HEAD = 9e17b14`)
- **Status pacote `06B`:** `CONSUMER_SDK_06B_PACKAGE = UNAVAILABLE` (disponível `@core-zero/consumer-lab@0.1.0` da missão `05A.1`)

## 1. Hashes SHA-256 Verificados (T2 Somente Leitura)

| Artefato | Versão / Papel | SHA-256 |
| --- | --- | --- |
| `consumer-lab/package.json` | `@core-zero/consumer-lab@0.1.0` | `76a5b6457f191b3fb34b37ff499f62ba9b0e50c4fca86b7f1a68f84055a501ff` |
| `consumer-lab/src/index.ts` | Barrel SDK `05A.1` | `2ffd1a3400a9785ea0cfc1f819f9dde004ec5cdec91118de42ee4a93bcb87216` |
| `consumer-lab/src/types.ts` | Contratos `EventBook` / `VisualOp` | `ae825147c0250ac237cfd00431c9c194ffcd57bf8b6ba4956c9886e956438d60` |
| `consumer-lab/src/contracts/event-book-v1.schema.json` (contracts) | Schema Draft 2020-12 | `2d99f5c57212ec85771e8539203cda5756b7e5e391f36d115979f4c38e2f2498` |
| `contracts/visual-op-v1.schema.json` | Schema Draft 2020-12 | `0b3d96c5f37e9129bd82d6470f753b21135575d6df594d3cfca590201b8b58d1` |
| `consumer-lab/src/structural.ts` | Validador Camada A (AJV) | `3322c64a6f5193fbc92529605dd1931910f7535c45cc9c467c569cb14e0d16f8` |
| `consumer-lab/src/semantic.ts` | Validador Camada B (BigInt) | `109e04415254ab2b08027b2416c18705de4fcd99b72d149934b003200bf18516` |
| `consumer-lab/src/semantic-models.ts` | Paytables e Racionais | `f41fba1d3c5bae580782a87c04bfd4c7f71786470b04211db4cd5469dbda352b` |
| `consumer-lab/src/state-machine.ts` | `PresentationStateController` (10 estados) | `be2617d91014ed7b2bdc2e549ccef1a7e7f3559fd4a3a95bc625234abf63cd7d` |
| `consumer-lab/src/dispatcher.ts` | `VisualOpDispatcher` (`seq 0..5`) | `f821a13297db8ff5cf70d70f2ede33c65dbfbac6654d9a511e5db4a599037a15` |
| `consumer-lab/src/adapters.ts` | `RendererAdapter` / `PixiAdapter` / `SVGAdapter` | `d954210f62f14fe88cf0d8c9c09476b48af085f6f08d2fc4da2d52da776cc38d` |
| `consumer-lab/src/controller.ts` | `PresentationConsumer` | `6c8d24138b9691e11f2e5366fe3cf454196e59577c86680f03caca7ceedeb5d6` |
| `consumer-lab/src/controller-helpers.ts` | Fallback e resultados | `880b4d774a8ccc7a02720f82d5f3065b6f36acd18b9de3e6afa311ef247a45cf` |
| `consumer-lab/src/clock.ts` | `SystemClock` / `ControlledClock` | `7f22c6b5b4f166cf27269f497fccbd5ea9f0e4dc24d7ac6aef775a8105eb479b` |
| `consumer-lab/src/parser.ts` | Scanner RFC 8259 / BigInt | `9660b79cd28991e75025e87633fa89ea071d2b3240d85a669ec951b04b86f6cc` |
| `consumer-lab/src/constants.ts` | Perfis e constantes V1 | `b8ad6b378e5783e8032babffa88e68a13ee2ca44dc4eb9d9e6be59ce41948c5d` |
| `consumer-lab/src/errors.ts` | `ConsumerError` / códigos | `6a0ddf60e954b9e792ae6d76a04c41ffc036bff3321e63700f0f3aaf0ea3b5b6` |
| `consumer-lab/src/studio.ts` | Leitura estúdio read-only | `256ebabe2d3353f8dfbd80728a34657776ad358d4d1721df9582368e788c6345` |

## 2. Auditoria de Duplicação (`05D` vs T2 Consumer SDK)

1. **`event-book-types.ts` vs `consumer-lab/src/types.ts`:**
   - *Duplicação encontrada:* definia variantes próprias sem `VALIDATING` e `INTERRUPTED`, `reduced_motion_action` restrito a `"skip"` (omitindo `"instant_fade"`), e `round_complete.final_state` restrito a `"COMPLETED_DISPLAY"`.
   - *Solução (`06D`):* `sdk-bridge/contracts.ts` espelha os 10 `ConsumerState`, `ALLOWED_TRANSITIONS`, `RendererAdapter`, `PixiAdapter`, `SVGAdapter`, `DOMAdapter`, `PayoutBannerViewModel` e `EventBook`/`VisualOp` do T2; `event-book-types.ts` passa a re-exportar os tipos canônicos.
2. **`validate-event-book.ts` vs `consumer-lab/src/{structural,semantic}.ts`:**
   - *Duplicação encontrada:* checava apenas campos básicos em ponto flutuante (`(stake_minor / den) * num === payout_minor`), sem checar `spec_digest`, `math_version`, `asset_bundle_id`, `max_duration_ms`, `gcd === 1` nem chaves perigosas (`__proto__`/`constructor`/`null`).
   - *Solução (`06D`):* `sdk-bridge/event-book-validation.ts` implementa validação fail-closed equivalente à Camada A+B com aritmética `BigInt`, irredutibilidade racional, `spec_digest` de `CATALOG_V1` e checagem de segurança de objeto; `validate-event-book.ts` delega integralmente.
3. **`use-presentation-controller.ts` vs `PresentationConsumer` / `PresentationStateController` / `VisualOpDispatcher`:**
   - *Duplicação encontrada:* conduzia transições manuais com `setTimeout` + `requestAnimationFrame` emitindo `setState` a cada frame (causando ~60 re-renders/s de árvore inteira React na Roleta -> `46,6 FPS`), sem `VALIDATING`/`INTERRUPTED`, sem `runGeneration++` de troca rápida, e sem despacho tipado para `RendererAdapter`.
   - *Solução (`06D`):* `sdk-bridge/presentation-runtime.ts` espelha `PresentationStateController` + `VisualOpDispatcher` + controle geracional + `RendererAdapter` (primário + fallback automático) + canal imperativo `subscribeMotionProgress` zero-rerender para os palcos.
