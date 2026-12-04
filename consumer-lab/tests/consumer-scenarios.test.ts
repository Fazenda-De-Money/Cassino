import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

import {
  ALLOWED_FINAL_STATES,
  ConsumerError,
  ConsumerErrorCode,
  ConsumerState,
  ControlledClock,
  PresentationConsumer,
  PresentationStateController,
  RecordingTestAdapter,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
  VisualOpDispatcher,
} from "../src/index.ts";
import {
  getTestValidator,
  readFixtureText,
  runWithControlledClock,
  waitUntil,
} from "./test-env.ts";

const validator = getTestValidator();

const MODEL_FIXTURES = {
  coinflip: "consumer-lab/fixtures/positive/coinflip-coroa-loss-svg.fixture.json",
  dice: "consumer-lab/fixtures/positive/dice-over4-non-replayable.fixture.json",
  roulette_eu: "consumer-lab/fixtures/positive/roulette-straight-win-normal.fixture.json",
  slots_3x1: "consumer-lab/fixtures/positive/slots-triple-seven-reduced-motion.fixture.json",
} as const;

describe("Cenários Obrigatórios do Consumidor (Seção 10 — 4 Modelos)", () => {
  it("1. Apresentação normal e resumo neutro educacional para os 4 modelos congelados", async () => {
    const clock = new ControlledClock();
    for (const [modelId, relPath] of Object.entries(MODEL_FIXTURES)) {
      const adapter = new RecordingTestAdapter({ name: `test-${modelId}` });
      const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });
      const res = await runWithControlledClock(clock, consumer.present(readFixtureText(relPath)));

      assert.equal(res.status, "COMPLETED");
      assert.equal(res.finalConsumerState, ConsumerState.COMPLETED);
      assert.deepEqual(res.opsExecuted, [
        "stage_prepare",
        "motion_start",
        "reveal_result",
        "highlight_outcome",
        "payout_banner",
        "round_complete",
      ]);
      const snap = adapter.getSnapshot();
      assert.ok(snap.payoutBanner);
      assert.equal(snap.payoutBanner.noNearMissEnforced, true);
      assert.equal(snap.payoutBanner.noAutoplayEnforced, true);
      assert.ok(snap.ariaLiveText.length > 0);
      await consumer.unmount();
      assert.equal(clock.activeTimerCount(), 0);
    }
  });

  it("2. Reduced motion (skip e instant_fade) preserva resultado autoritativo e aria-live", async () => {
    const clock = new ControlledClock();
    const adapter = new RecordingTestAdapter();
    const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });

    const rouletteRes = await runWithControlledClock(
      clock,
      consumer.present(readFixtureText(MODEL_FIXTURES.roulette_eu), { reducedMotion: true }),
    );
    assert.equal(rouletteRes.status, "COMPLETED");
    assert.equal(rouletteRes.authoritativeSummary?.value, "17:BLACK");
    assert.equal(adapter.getSnapshot().reducedMotion, true);

    const slotsRes = await runWithControlledClock(
      clock,
      consumer.present(readFixtureText("contracts/projector-fixtures/reduced-motion-slots-instant-fade.fixture.json"), {
        reducedMotion: true,
      }),
    );
    assert.equal(slotsRes.status, "COMPLETED");
    assert.equal(slotsRes.authoritativeSummary?.value, "BELL|BELL|BELL");
    await consumer.unmount();
  });

  it("3. Replay idempotente quando permitido e rejeição explícita quando replayable=false", async () => {
    const clock = new ControlledClock();
    const adapter = new RecordingTestAdapter();
    const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });

    const first = await runWithControlledClock(clock, consumer.present(readFixtureText(MODEL_FIXTURES.roulette_eu)));
    const rep = await runWithControlledClock(clock, consumer.replay({ reducedMotion: true }));
    assert.equal(rep.replayed, true);
    assert.deepEqual(rep.authoritativeSummary, first.authoritativeSummary);
    assert.equal(rep.opsExecuted.length, 6);

    // Dice fixture possui replayable=false
    const nonRep = await runWithControlledClock(clock, consumer.present(readFixtureText(MODEL_FIXTURES.dice)));
    assert.equal(nonRep.status, "COMPLETED");
    await assert.rejects(
      () => consumer.replay(),
      (err: unknown) => err instanceof ConsumerError && err.code === ConsumerErrorCode.REPLAY_NOT_ALLOWED,
    );
    await consumer.unmount();
  });

  it("4. Cancelamento pré-revelação vs pós-revelação (abort_if_pre_reveal_else_snap_final)", async () => {
    const clock = new ControlledClock();
    const adapter = new RecordingTestAdapter();
    const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });

    const preRun = consumer.present(readFixtureText(MODEL_FIXTURES.coinflip));
    await waitUntil(() => consumer.getState() === ConsumerState.PLAYING && clock.activeTimerCount() === 1);
    consumer.cancel("cancel_pre_reveal");
    const preRes = await preRun;

    assert.equal(preRes.status, "CANCELLED");
    assert.equal(preRes.finalConsumerState, ConsumerState.CANCELLED);
    assert.equal(adapter.getSnapshot().cancelledPreReveal, true);
    assert.equal(preRes.authoritativeSummary?.value, "COROA");

    // Cancelamento pós-revelação em REVEALING faz snap ao resultado autoritativo sem abortar resultado
    let cancelledOnHighlight = false;
    const postAdapter = new RecordingTestAdapter();
    const origHighlight = postAdapter.onHighlightOutcome.bind(postAdapter);
    const postConsumer = new PresentationConsumer({ structuralValidator: validator, adapter: postAdapter, clock });
    postAdapter.onHighlightOutcome = (op): void => {
      origHighlight(op);
      if (!cancelledOnHighlight) {
        cancelledOnHighlight = true;
        postConsumer.cancel("cancel_post_reveal");
      }
    };
    const postRes = await runWithControlledClock(clock, postConsumer.present(readFixtureText(MODEL_FIXTURES.roulette_eu)));
    assert.equal(postRes.status, "COMPLETED");
    assert.equal(postRes.authoritativeSummary?.value, "17:BLACK");
    assert.equal(postAdapter.getSnapshot().cancelledPreReveal, false);
    await consumer.unmount();
    await postConsumer.unmount();
  });

  it("5. Pausa e retomada com relógio controlado preserva exatamente o restante da motion", async () => {
    const clock = new ControlledClock(0);
    const adapter = new RecordingTestAdapter();
    const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });

    const run = consumer.present(readFixtureText(MODEL_FIXTURES.roulette_eu)); // target_duration_ms = 2200
    await waitUntil(() => consumer.getState() === ConsumerState.PLAYING && clock.activeTimerCount() === 1);

    clock.advanceBy(700);
    consumer.pause();
    assert.equal(consumer.getState(), ConsumerState.PAUSED);
    assert.equal(clock.activeTimerCount(), 0);

    clock.advanceBy(10_000); // avanço enquanto pausado não dispara reveal
    assert.equal(consumer.getState(), ConsumerState.PAUSED);

    consumer.resume();
    assert.equal(consumer.getState(), ConsumerState.PLAYING);
    assert.equal(clock.activeTimerCount(), 1);

    clock.advanceBy(1499);
    await Promise.resolve();
    assert.equal(consumer.getState(), ConsumerState.PLAYING);

    clock.advanceBy(1);
    const res = await run;
    assert.equal(res.status, "COMPLETED");
    assert.equal(clock.activeTimerCount(), 0);
    await consumer.unmount();
  });

  it("6. Interrupção faz snap_to_authoritative_final sem alterar resumo ou hash", async () => {
    const clock = new ControlledClock();
    const adapter = new RecordingTestAdapter();
    const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });

    const run = consumer.present(readFixtureText(MODEL_FIXTURES.roulette_eu));
    await waitUntil(() => consumer.getState() === ConsumerState.PLAYING && clock.activeTimerCount() === 1);
    consumer.interrupt("tab_backgrounded");
    const res = await run;

    assert.equal(res.status, "INTERRUPTED");
    assert.equal(res.finalConsumerState, ConsumerState.INTERRUPTED);
    assert.equal(adapter.getSnapshot().interruptedFinalized, true);
    assert.equal(res.authoritativeSummary?.payout_minor, 36000);
    await consumer.unmount();
  });

  it("7. Falha de renderer Pixi (ou context loss) aciona fallback SVG/DOM ou falha isolada sem mutar resultado", async () => {
    const clock = new ControlledClock();
    const pixiLost = new ReferencePixiStubAdapter();
    pixiLost.simulateContextLoss();
    const svg = new ReferenceDOMSVGAdapter();

    const withFallback = new PresentationConsumer({
      structuralValidator: validator,
      adapter: pixiLost,
      fallbackAdapter: svg,
      clock,
    });
    const fbRes = await runWithControlledClock(clock, withFallback.present(readFixtureText(MODEL_FIXTURES.roulette_eu)));
    assert.equal(fbRes.status, "COMPLETED");
    assert.equal(fbRes.usedFallback, true);
    assert.equal(fbRes.adapterUsed, "ReferenceDOMSVGAdapter");
    assert.ok(svg.renderSvgMarkup().includes("17:BLACK"));
    assert.equal(fbRes.authoritativeSummary?.payout_minor, 36000);

    // Falha sem fallback entra em ERROR preservando authoritativeSummary intacto
    const brokenOnly = new RecordingTestAdapter({ failOnOp: "motion_start" });
    const noFallback = new PresentationConsumer({ structuralValidator: validator, adapter: brokenOnly, clock });
    const errRes = await noFallback.present(readFixtureText(MODEL_FIXTURES.coinflip));
    assert.equal(errRes.status, "ERROR");
    assert.equal(errRes.error?.code, ConsumerErrorCode.RENDERER_ERROR);
    assert.equal(errRes.authoritativeSummary?.value, "COROA");
    await withFallback.unmount();
    await noFallback.unmount();
  });

  it("8. Desmontagem durante animação e troca rápida entre os 4 modelos sem timers nem duplicação", async () => {
    const clock = new ControlledClock();
    const pixi = new ReferencePixiStubAdapter();
    const consumerUnmount = new PresentationConsumer({
      structuralValidator: validator,
      adapter: pixi,
      fallbackAdapter: new ReferenceDOMSVGAdapter(),
      clock,
    });
    const activeRun = consumerUnmount.present(readFixtureText(MODEL_FIXTURES.roulette_eu));
    await waitUntil(() => consumerUnmount.getState() === ConsumerState.PLAYING && clock.activeTimerCount() === 1);
    assert.equal(pixi.getResourceUsage().activeTextures > 0, true);
    assert.equal(pixi.getResourceUsage().activeTickers, 1);

    await consumerUnmount.unmount();
    await consumerUnmount.unmount(); // idempotente
    const unmountRes = await activeRun;
    assert.equal(unmountRes.status, "SUPERSEDED");
    const stats = consumerUnmount.getResourceStats();
    assert.equal(stats.activeTimers, 0);
    assert.equal(stats.activeStateListeners, 0);
    assert.equal(stats.primaryAdapter.activeTextures, 0);
    assert.equal(stats.primaryAdapter.activeTickers, 0);
    assert.equal(stats.primaryAdapter.disposeCalls, 1);
    pixi.dispose();
    assert.equal(pixi.getResourceUsage().disposeCalls, 2);

    // Troca rápida: coinflip -> dice -> slots_3x1 -> roulette_eu
    const switchAdapter = new RecordingTestAdapter();
    const switcher = new PresentationConsumer({ structuralValidator: validator, adapter: switchAdapter, clock });
    const p1 = switcher.present(readFixtureText(MODEL_FIXTURES.coinflip));
    const p2 = switcher.present(readFixtureText(MODEL_FIXTURES.dice));
    const p3 = switcher.present(readFixtureText(MODEL_FIXTURES.slots_3x1), { reducedMotion: true });
    const p4 = switcher.present(readFixtureText(MODEL_FIXTURES.roulette_eu), { reducedMotion: true });
    const [r1, r2, r3, r4] = await runWithControlledClock(clock, Promise.all([p1, p2, p3, p4]));

    assert.equal(r1.status, "SUPERSEDED");
    assert.equal(r2.status, "SUPERSEDED");
    assert.equal(r3.status, "SUPERSEDED");
    assert.equal(r4.status, "COMPLETED");
    assert.equal(r4.authoritativeSummary?.value, "17:BLACK");
    assert.equal(clock.activeTimerCount(), 0);
    await switcher.unmount();
  });

  it("9. Rejeita transições incompatíveis na máquina de estados e garante guards diretos do dispatcher", async () => {
    const sm = new PresentationStateController();
    assert.equal(sm.getState(), ConsumerState.IDLE);
    assert.throws(
      () => sm.transition(ConsumerState.COMPLETED, "illegal_jump"),
      (err: unknown) => err instanceof ConsumerError && err.code === ConsumerErrorCode.INVALID_TRANSITION,
    );

    const dispatcher = new VisualOpDispatcher();
    const badBook = JSON.parse(readFixtureText(path.join("contracts/presentation-fixtures/coinflip-win.fixture.json")));
    badBook.ops = badBook.ops.slice(0, 5);
    await assert.rejects(
      () =>
        dispatcher.dispatch(badBook, new RecordingTestAdapter(), {
          clock: new ControlledClock(),
          reducedMotion: true,
          waitMotion: async () => {},
        }),
      (err: unknown) => err instanceof ConsumerError && err.code === ConsumerErrorCode.INCOMPLETE_BOOK,
    );
    assert.equal(ALLOWED_FINAL_STATES.length, 3);
  });
});
