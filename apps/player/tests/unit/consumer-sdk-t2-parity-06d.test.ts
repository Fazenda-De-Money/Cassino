import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  ControlledClock,
  PresentationConsumer,
  createStagePresentationSession,
  validateRawOrParsedEventBook,
  type EventBook,
  type SVGAdapter,
  type StageSnapshot,
} from "@core-zero/consumer-lab";
import { createNodeStructuralValidator } from "@core-zero/consumer-lab/node";
import { describe, expect, it } from "vitest";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import { ALL_SYNTHETIC_FIXTURES } from "@/lib/presentation/fixtures";
import { createBrowserStructuralValidator, validateEventBookV1 } from "@/lib/presentation/sdk-bridge";

const DEV_ROOT = path.resolve(process.cwd(), "../../..");
const LOCAL_CONTRACTS_DIR = path.resolve(process.cwd(), "../../contracts");
const T2_CONTRACTS_DIR = existsSync(LOCAL_CONTRACTS_DIR)
  ? LOCAL_CONTRACTS_DIR
  : path.join(DEV_ROOT, "core-zero-t02-game-engine/contracts");
const AJV_2020_PATH = path.join(
  DEV_ROOT,
  "core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js",
);
const HAS_NODE_AJV = existsSync(AJV_2020_PATH) && existsSync(T2_CONTRACTS_DIR);

async function driveControlledClock<T>(clock: ControlledClock, promise: Promise<T>): Promise<T> {
  let settled = false;
  void promise.finally(() => {
    settled = true;
  });
  for (let i = 0; i < 80 && !settled; i++) {
    await Promise.resolve();
    clock.advanceBy(500);
    await Promise.resolve();
  }
  clock.runAll();
  return promise;
}

describe("Paridade 1:1 com @core-zero/consumer-lab@0.2.0 (StagePresentationSession)", () => {
  it("executa todas as 8 fixtures via StagePresentationSession e PresentationConsumer com os 4 adaptadores T4", async () => {
    const browserValidator = createBrowserStructuralValidator();
    const nodeValidator = HAS_NODE_AJV ? createNodeStructuralValidator({ ajvPath: AJV_2020_PATH }) : browserValidator;

    for (const entry of ALL_SYNTHETIC_FIXTURES) {
      const snapshots: StageSnapshot[] = [];
      const pair = createStageAdapterPair(entry.book.model.model_id, (snap) => snapshots.push(snap));
      const clock = new ControlledClock();
      const session = createStagePresentationSession({
        structuralValidator: nodeValidator,
        adapter: pair.primary,
        fallbackAdapter: pair.fallback as SVGAdapter,
        clock,
      });

      const awaited = await driveControlledClock(clock, session.loadAndStart(entry.book, { reducedMotion: false }));
      expect(awaited).toMatchObject({
        status: "COMPLETED",
        finalConsumerState: "COMPLETED",
        usedFallback: false,
      });
      expect(awaited.opsExecuted).toEqual([
        "stage_prepare",
        "motion_start",
        "reveal_result",
        "highlight_outcome",
        "payout_banner",
        "round_complete",
      ]);

      const vm = session.getSnapshot();
      expect(vm.authoritativeSummary).toEqual(entry.book.authoritative_summary);
      expect(vm.canReplay).toBe(true);
      const lastSnap = snapshots.at(-1);
      expect(lastSnap?.authoritativeSummary).toEqual(entry.book.authoritative_summary);
      expect(Object.isFrozen(lastSnap)).toBe(true);

      const replayOut = await driveControlledClock(clock, session.replay({ reducedMotion: true }));
      expect(replayOut.replayed).toBe(true);
      expect(session.getSnapshot().replayCount).toBe(1);

      await session.dispose();
      const stats = session.getResourceStats();
      expect(stats.disposed).toBe(true);
      expect(stats.activeTimers).toBe(0);
    }
  });

  it("valida em fail-closed todos os payloads malformados do conjunto rejected/ e garante paridade A+B browser/node", () => {
    const browserValidator = createBrowserStructuralValidator();
    const nodeValidator = HAS_NODE_AJV ? createNodeStructuralValidator({ ajvPath: AJV_2020_PATH }) : browserValidator;
    const rejectedDir = path.join(T2_CONTRACTS_DIR, "projector-fixtures/rejected");
    const files = existsSync(rejectedDir) ? readdirSync(rejectedDir).filter((f) => f.endsWith(".json")).sort() : [];
    expect(files.length).toBeGreaterThanOrEqual(8);

    for (const file of files) {
      const raw = readFileSync(path.join(rejectedDir, file), "utf8");
      const parsed = JSON.parse(raw) as unknown;
      expect(validateRawOrParsedEventBook(raw, nodeValidator).ok, `Node SDK deveria rejeitar ${file}`).toBe(false);
      expect(validateEventBookV1(parsed).valid, `Browser T4 deveria rejeitar ${file}`).toBe(false);
    }
  });

  it("cobre fallback WebGL, pause/resume/skip, cancel pre-reveal e supersessao via StagePresentationSession", async () => {
    const validator = createBrowserStructuralValidator();
    const coinBook = ALL_SYNTHETIC_FIXTURES.find(
      (f) => f.book.model.model_id === "coinflip" && f.book.authoritative_summary.won,
    )!.book;
    const rouletteBook = ALL_SYNTHETIC_FIXTURES.find((f) => f.book.model.model_id === "roulette_eu")!.book;

    const roulettePair = createStageAdapterPair("roulette_eu");
    if ("simulateContextLoss" in roulettePair.primary) {
      (roulettePair.primary as { simulateContextLoss(): void }).simulateContextLoss();
    }
    const clock1 = new ControlledClock();
    const session1 = createStagePresentationSession({
      structuralValidator: validator,
      adapter: roulettePair.primary,
      fallbackAdapter: roulettePair.fallback as SVGAdapter,
      clock: clock1,
    });
    const fallbackRes = await driveControlledClock(
      clock1,
      session1.loadAndStart(rouletteBook, { reducedMotion: true }),
    );
    expect(fallbackRes.status).toBe("COMPLETED");
    expect(fallbackRes.usedFallback).toBe(true);
    expect(fallbackRes.authoritativeSummary).toEqual(rouletteBook.authoritative_summary);
    await session1.dispose();

    const coinPair = createStageAdapterPair("coinflip");
    const clock2 = new ControlledClock();
    const consumer2 = new PresentationConsumer({
      structuralValidator: validator,
      adapter: coinPair.primary,
      fallbackAdapter: coinPair.fallback as SVGAdapter,
      clock: clock2,
      ownsClock: true,
    });

    const pSkip = consumer2.present(coinBook as unknown as EventBook, { reducedMotion: false });
    for (let i = 0; i < 6 && consumer2.getState() !== "PLAYING"; i++) await Promise.resolve();
    consumer2.pause();
    expect(consumer2.getState()).toBe("PAUSED");
    consumer2.resume();
    expect(consumer2.skip()).toBe(true);
    const skipRes = await driveControlledClock(clock2, pSkip);
    expect(skipRes.status).toBe("COMPLETED");

    const pCancel = consumer2.present(coinBook as unknown as EventBook, { reducedMotion: false });
    for (let i = 0; i < 6 && consumer2.getState() !== "PLAYING"; i++) await Promise.resolve();
    consumer2.cancel("cancelled_by_test");
    const cancelRes = await driveControlledClock(clock2, pCancel);
    expect(cancelRes.status).toBe("CANCELLED");

    await consumer2.unmount();
    expect(consumer2.getResourceStats().disposed).toBe(true);
    expect(consumer2.getResourceStats().activeTimers).toBe(0);
  });
});
