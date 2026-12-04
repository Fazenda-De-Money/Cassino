# Handoff Consumer SDK (`@core-zero/consumer-lab`) — Terminais 3 e 4 (Missão 05A.1)

> **Pacote:** [`consumer-lab/`](../../consumer-lab/) · **Direção Visual:** Esmeralda Clássica (`#0B3B2E`) · **Política:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`, `CATALOG_V1 = FROZEN`, `PRESENTATION_V1 = FROZEN`.

---

## 1. Visão Rápida de Consumo e Fronteiras

- **Terminal 3 (Desktop / Estúdio / Esmeralda Clássica):** usa `PresentationConsumer`, `createStructuralValidator`, `ReferenceDOMSVGAdapter` (ou implementação DOM/SVG final) e `createStudioReadOnlyClient` / `evaluateVerificationEvidence`.
- **Terminal 4 (Palcos, Animações, Touch `>= 44px`, QA/Segurança):** implementa `PixiAdapter` + fallback `SVGAdapter`/`DOMAdapter`, valida `min_touch_target_px >= 44`, `prefers-reduced-motion` e zero vazamentos.
- **Invariante:** o frontend NUNCA executa RNG, NUNCA calcula payout ou altera `authoritative_summary`, e NUNCA introduz near-miss, autoplay ou suspense dependente do resultado.

## 2. Como Carregar Fixture e Validar `EventBook` (Browser/Node)

```ts
import Ajv2020 from "ajv/dist/2020";
import bookSchema from "../../contracts/event-book-v1.schema.json";
import opSchema from "../../contracts/visual-op-v1.schema.json";
import {
  createStructuralValidator,
  validateRawOrParsedEventBook,
} from "../../consumer-lab/src/index.ts";

// Em Node, preferir createNodeStructuralValidator() de "../../consumer-lab/src/node-ajv.ts"
const structural = createStructuralValidator(Ajv2020, bookSchema, opSchema);

const rawJson = await fetch("/fixtures/roulette-straight-win-normal.fixture.json").then((r) => r.text());
const check = validateRawOrParsedEventBook(rawJson, structural);
if (!check.ok) {
  console.error(check.error.code, check.error.issues);
}
```

## 3. Como Iniciar Apresentação, Interpretar `VisualOp` e Tratar `Reduced Motion`

```ts
import {
  PresentationConsumer,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
} from "../../consumer-lab/src/index.ts";

const consumer = new PresentationConsumer({
  structuralValidator: structural,
  adapter: new ReferencePixiStubAdapter(),      // ou implementação final T4
  fallbackAdapter: new ReferenceDOMSVGAdapter(), // obrigatório quando renderer_kind === "pixi_webgl"
});

const unsubscribe = consumer.subscribeState((evt) => {
  console.debug(`[${evt.from} -> ${evt.to}] (${evt.reason})`);
});

const prefersReduced =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const result = await consumer.present(rawJson, { reducedMotion: prefersReduced });
// Em `reducedMotion: true`, `motion_start` aplica duração 0ms (`skip`) ou 1ms (`instant_fade`).
```

## 4. Cancelamento, Pausa/Retomada, Replay, Falhas e Liberação de Recursos

```ts
// Pausa e retomada preservando tempo restante de motion_start
consumer.pause();
consumer.resume();

// Cancelamento via método ou AbortSignal (pré-revelação -> CANCELLED; pós-revelação -> snap final)
const abortCtrl = new AbortController();
const run = consumer.present(rawJson, { signal: abortCtrl.signal });
consumer.cancel("troca_de_tela");
await run;

// Replay determinístico somente-leitura (falha com REPLAY_NOT_ALLOWED se playback.replayable === false)
if (consumer.getLastBook()?.playback.replayable) {
  const rep = await consumer.replay({ reducedMotion: true });
  console.assert(rep.authoritativeSummary?.outcome_integrity_hash === result.authoritativeSummary?.outcome_integrity_hash);
}

// Tratamento de falha sem perder resultado original
if (result.status === "ERROR") {
  // result.authoritativeSummary continua íntegro se a falha ocorreu após validação
  showAccessibleFallbackBanner(result.authoritativeSummary);
}

// Desmontagem / troca de rota: idempotente, zera timers, listeners, texturas e tickers
unsubscribe();
await consumer.unmount();
```

## 5. Consumo Somente-Leitura do Estúdio e Verificação

```ts
import {
  HASH_INTEGRITY_DISCLAIMER,
  createStudioReadOnlyClient,
  evaluateVerificationEvidence,
} from "../../consumer-lab/src/index.ts";

const studio = createStudioReadOnlyClient({ baseUrl: "http://127.0.0.1:8083" });
const sim = await studio.getSimulation("fixture-09b");
if (sim.ok) {
  console.log(sim.value.statisticalDisclaimer);
}

const assessment = evaluateVerificationEvidence({
  modelId: "coinflip",
  specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
  expectedSchemaVersion: "event-book-v1",
  report,
  hasSeedCommitment: true,
  hasRevealedSeedAfterRotation: true,
  hasRoundReceipt: true,
});
// Sempre renderizar assessment.hashIntegrityDisclaimer (== HASH_INTEGRITY_DISCLAIMER)
```
