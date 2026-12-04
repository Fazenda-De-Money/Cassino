import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ConsumerErrorCode,
  ConsumerState,
  ControlledClock,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
  createStagePresentationSession,
} from "../src/index.ts";
import { getTestValidator, readFixtureText, runWithControlledClock, waitUntil } from "./test-env.ts";

const validator = getTestValidator();

describe("StagePresentationSession (Ponte Unificada T4)", () => {
  it("cobre os 4 modelos com skip, pause/resume, replay, reducedMotion, cancel e erro sem vazamentos", async () => {
    const clock = new ControlledClock();
    const pixi = new ReferencePixiStubAdapter();
    const svg = new ReferenceDOMSVGAdapter();
    const session = createStagePresentationSession({
      structuralValidator: validator,
      adapter: pixi,
      fallbackAdapter: svg,
      clock,
    });

    const snapshots: string[] = [];
    const unsub = session.subscribe((s) => snapshots.push(s.consumerState));

    // 1. Roulette normal + skip preservando resultado autoritativo
    const rouletteRaw = readFixtureText("consumer-lab/fixtures/positive/roulette-straight-win-normal.fixture.json");
    const runSkip = session.loadAndStart(rouletteRaw);
    await waitUntil(() => session.getSnapshot().consumerState === ConsumerState.PLAYING && clock.activeTimerCount() === 1);
    assert.equal(session.getSnapshot().canSkip, true);
    assert.equal(session.skip(), true);
    const res1 = await runSkip;
    assert.equal(res1.status, "COMPLETED");
    assert.equal(session.getSnapshot().revealed, true);
    assert.equal(session.getSnapshot().authoritativeSummary?.value, "17:BLACK");
    assert.equal(session.getSnapshot().payoutBanner?.payoutDisplay, "360.00 FCRED");

    // 2. Replay idempotente incrementa replayCount mantendo mesmo hash
    const rep = await runWithControlledClock(clock, session.replay({ reducedMotion: true }));
    assert.equal(rep.status, "COMPLETED");
    assert.equal(session.getSnapshot().replayCount, 1);
    assert.equal(session.getSnapshot().reducedMotion, true);
    assert.equal(rep.authoritativeSummary?.outcome_integrity_hash, res1.authoritativeSummary?.outcome_integrity_hash);

    // 3. Slots reduced motion
    const slotsRaw = readFixtureText("consumer-lab/fixtures/positive/slots-triple-seven-reduced-motion.fixture.json");
    const res2 = await runWithControlledClock(clock, session.loadAndStart(slotsRaw, { reducedMotion: true }));
    assert.equal(res2.status, "COMPLETED");
    assert.equal(session.getSnapshot().modelId, "slots_3x1");

    // 4. Dice pause/resume e cancelamento pós/pré
    const diceRaw = readFixtureText("consumer-lab/fixtures/positive/dice-over4-non-replayable.fixture.json");
    const runDice = session.loadAndStart(diceRaw, { reducedMotion: false });
    await waitUntil(() => session.getSnapshot().consumerState === ConsumerState.PLAYING && clock.activeTimerCount() === 1);
    session.pause();
    assert.equal(session.getSnapshot().consumerState, ConsumerState.PAUSED);
    session.resume();
    assert.equal(session.getSnapshot().consumerState, ConsumerState.PLAYING);
    const res3 = await runWithControlledClock(clock, runDice);
    assert.equal(res3.status, "COMPLETED");
    assert.equal(session.getSnapshot().canReplay, false);

    // 5. Coinflip com allow_skip=false bloqueia skip() e aceita cancel()
    const coinObj = JSON.parse(readFixtureText("consumer-lab/fixtures/positive/coinflip-coroa-loss-svg.fixture.json")) as {
      playback: { allow_skip: boolean };
    };
    coinObj.playback.allow_skip = false;
    const runCoin = session.loadAndStart(coinObj, { reducedMotion: false });
    await waitUntil(() => session.getSnapshot().consumerState === ConsumerState.PLAYING && clock.activeTimerCount() === 1);
    assert.equal(session.getSnapshot().canSkip, false);
    assert.equal(session.skip(), false);
    session.cancel("test_stage_cancel");
    const resCoin = await runCoin;
    assert.equal(resCoin.status, "CANCELLED");

    // 6. Fallback automático após webgl_context_lost
    session.activateFallback("webgl_context_lost");
    const resFallback = await runWithControlledClock(clock, session.loadAndStart(rouletteRaw));
    assert.equal(resFallback.status, "COMPLETED");
    assert.equal(resFallback.usedFallback, true);
    assert.equal(session.getSnapshot().fallbackActive, true);
    assert.equal(session.getSnapshot().fallbackReason, "webgl_context_lost");

    // 7. Payload inválido -> ERROR sem quebrar sessão e reset -> IDLE
    const invalidRaw = readFixtureText("consumer-lab/fixtures/negative/07-divergent-outcome.rejected.json");
    const resInvalid = await session.loadAndStart(invalidRaw);
    assert.equal(resInvalid.status, "ERROR");
    assert.equal(session.getSnapshot().errorCode, ConsumerErrorCode.OUTCOME_DIVERGENCE);
    session.reset();
    assert.equal(session.getSnapshot().consumerState, ConsumerState.IDLE);

    // 7. Dispose zera timers e listeners
    unsub();
    await session.dispose();
    const stats = session.getResourceStats();
    assert.equal(stats.activeTimers, 0);
    assert.equal(stats.activeStateListeners, 0);
    assert.equal(stats.stageListeners, 0);
    assert.equal(stats.disposed, true);
    assert.ok(snapshots.length > 0);
  });
});
