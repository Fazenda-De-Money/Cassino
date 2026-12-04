import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import {
  ControlledClock,
  PresentationConsumer,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
} from "../src/index.ts";
import { createNodeStructuralValidator } from "../src/node-ajv.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

function resolveAjvPath(): string | undefined {
  if (process.env["AJV2020_PATH"]) {
    return process.env["AJV2020_PATH"];
  }
  const sibling = path.resolve(repoRoot, "../core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js");
  return fs.existsSync(sibling) ? sibling : undefined;
}

function loadFixture(relPath: string): string {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

async function flushMicrotasks(turns = 12): Promise<void> {
  for (let i = 0; i < turns; i++) {
    await Promise.resolve();
  }
}

async function runWithClock<T>(clock: ControlledClock, promise: Promise<T>): Promise<T> {
  let settled = false;
  let result!: T;
  let err: unknown;
  let failed = false;
  void promise.then(
    (v) => {
      settled = true;
      result = v;
    },
    (e: unknown) => {
      settled = true;
      err = e;
      failed = true;
    },
  );
  for (let i = 0; i < 64 && !settled; i++) {
    await flushMicrotasks(6);
    if (!settled) {
      clock.runAll();
    }
  }
  if (!settled) {
    throw new Error("ControlledClock timeout esperando promise resolver");
  }
  if (failed) {
    throw err;
  }
  return result;
}

async function main(): Promise<void> {
  const ajvPath = resolveAjvPath();
  const validator = createNodeStructuralValidator(ajvPath ? { ajvPath } : {});
  const clock = new ControlledClock(1000);

  const pixi = new ReferencePixiStubAdapter();
  const svgFallback = new ReferenceDOMSVGAdapter();
  const consumer = new PresentationConsumer({
    structuralValidator: validator,
    adapter: pixi,
    fallbackAdapter: svgFallback,
    clock,
  });

  // 1. Roulette (PixiWebGL normal com avanço determinístico do relógio)
  const rouletteRaw = loadFixture("contracts/presentation-fixtures/roulette-red-win.fixture.json");
  const r1 = await runWithClock(clock, consumer.present(rouletteRaw));

  // 2. Slots 3x1 com Reduced Motion
  const slotsRaw = loadFixture("contracts/projector-fixtures/normal-slots-triple-bell-win.fixture.json");
  const r2 = await runWithClock(clock, consumer.present(slotsRaw, { reducedMotion: true }));

  // 3. Dice com pausa + retomada + replay determinístico
  const diceRaw = loadFixture("contracts/presentation-fixtures/dice-exact-win.fixture.json");
  const diceRun = consumer.present(diceRaw);
  while (consumer.getState() !== "PLAYING" || clock.activeTimerCount() === 0) {
    await Promise.resolve();
  }
  clock.advanceBy(250);
  consumer.pause();
  const statePaused = consumer.getState();
  consumer.resume();
  const r3 = await runWithClock(clock, diceRun);

  const r3Replay = await runWithClock(clock, consumer.replay({ reducedMotion: true }));

  // 4. Coinflip com cancelamento pré-revelação + limpeza de recursos
  const coinRaw = loadFixture("contracts/presentation-fixtures/coinflip-win.fixture.json");
  const coinRun = consumer.present(coinRaw);
  while (consumer.getState() !== "PLAYING" || clock.activeTimerCount() === 0) {
    await Promise.resolve();
  }
  consumer.cancel("demo_pre_reveal_cancel");
  const r4 = await coinRun;

  // 5. Falha de renderer Pixi -> Fallback SVG/DOM preservando resultado
  const failingPixi = new ReferencePixiStubAdapter({ failOnOp: "motion_start" });
  const fallbackConsumer = new PresentationConsumer({
    structuralValidator: validator,
    adapter: failingPixi,
    fallbackAdapter: new ReferenceDOMSVGAdapter(),
    clock,
  });
  const r5 = await runWithClock(clock, fallbackConsumer.present(rouletteRaw, { reducedMotion: true }));
  await fallbackConsumer.unmount();

  const statsBeforeUnmount = consumer.getResourceStats();
  await consumer.unmount();
  const statsAfterUnmount = consumer.getResourceStats();

  console.log(
    JSON.stringify(
      {
        demo: "05a1-presentation-consumer",
        roulette: { status: r1.status, value: r1.authoritativeSummary?.value, ops: r1.opsExecuted.length },
        slotsReducedMotion: { status: r2.status, value: r2.authoritativeSummary?.value, ops: r2.opsExecuted.length },
        dicePauseResume: { statePaused, status: r3.status, hash: r3.authoritativeSummary?.outcome_integrity_hash },
        diceReplay: { replayed: r3Replay.replayed, hash: r3Replay.authoritativeSummary?.outcome_integrity_hash },
        coinCancel: { status: r4.status, state: r4.finalConsumerState, originalValuePreserved: r4.authoritativeSummary?.value },
        pixiFallbackSvg: { status: r5.status, usedFallback: r5.usedFallback, adapter: r5.adapterUsed, value: r5.authoritativeSummary?.value },
        resources: {
          activeTimersBeforeUnmount: statsBeforeUnmount.activeTimers,
          activeTimersAfterUnmount: statsAfterUnmount.activeTimers,
          activeListenersAfterUnmount: statsAfterUnmount.activeStateListeners,
          pixiTexturesAfterUnmount: statsAfterUnmount.primaryAdapter.activeTextures,
        },
      },
      null,
      2,
    ),
  );
}

await main();
