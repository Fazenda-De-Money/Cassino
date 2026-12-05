import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import { ALL_SYNTHETIC_FIXTURES } from "@/lib/presentation/fixtures";
import { EmeraldPresentationRuntime, validateEventBookV1 } from "@/lib/presentation/sdk-bridge";
import type { EventBookV1, RendererAdapter, SVGAdapter, StageSnapshot } from "@/lib/presentation/sdk-bridge";

const DEV_ROOT = path.resolve(process.cwd(), "../../..");
const T2_SDK_ENTRY = path.join(DEV_ROOT, "core-zero-t02-game-engine/consumer-lab/src/index.ts");
const T2_CONTRACTS_DIR = path.join(DEV_ROOT, "core-zero-t02-game-engine/contracts");
const AJV_2020_PATH = path.join(
  DEV_ROOT,
  "core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js",
);

const HAS_T2_ENVIRONMENT =
  existsSync(T2_SDK_ENTRY) && existsSync(T2_CONTRACTS_DIR) && existsSync(AJV_2020_PATH);

interface T2ClockLike {
  advanceBy(ms: number): number;
  runAll(maxSteps?: number): number;
  dispose(): void;
}

interface T2ConsumerLike {
  present(input: unknown, opts?: { reducedMotion?: boolean; soundEnabled?: boolean }): Promise<{
    status: string;
    finalConsumerState: string;
    adapterUsed: string;
    usedFallback: boolean;
    replayed: boolean;
    opsExecuted: string[];
    authoritativeSummary: EventBookV1["authoritative_summary"] | null;
    errorMessage?: string;
  }>;
  replay(opts?: { reducedMotion?: boolean }): Promise<{
    status: string;
    replayed: boolean;
    finalConsumerState: string;
    opsExecuted: string[];
  }>;
  pause(): void;
  resume(): void;
  cancel(reason?: string): void;
  interrupt(reason?: string): void;
  unmount(): Promise<void>;
  getState(): string;
  getLastAuthoritativeSummary(): EventBookV1["authoritative_summary"] | null;
  getResourceStats(): {
    disposed: boolean;
    activeTimers: number;
    activeStateListeners: number;
    primaryAdapter: { activeNodes: number; activeTextures: number; activeTickers: number };
  };
}

interface T2SdkModule {
  ControlledClock: new () => T2ClockLike;
  PresentationConsumer: new (opts: {
    structuralValidator: unknown;
    adapter: RendererAdapter;
    fallbackAdapter?: SVGAdapter;
    clock?: T2ClockLike;
    ownsClock?: boolean;
  }) => T2ConsumerLike;
  createStructuralValidator: (
    ajvCtor: unknown,
    eventBookSchema: Record<string, unknown>,
    visualOpSchema: Record<string, unknown>,
  ) => { validateStructure(input: unknown): { ok: boolean; value?: EventBookV1; error?: { message: string } } };
  validateRawOrParsedEventBook: (
    input: unknown,
    validator: unknown,
  ) => { ok: boolean; value?: EventBookV1; error?: { message: string } };
}

async function loadT2ValidatorAndSdk() {
  const require = createRequire(import.meta.url);
  const mod = require(AJV_2020_PATH) as { default?: unknown };
  const Ajv2020Ctor = mod.default ?? mod;
  const eventBookSchema = JSON.parse(
    readFileSync(path.join(T2_CONTRACTS_DIR, "event-book-v1.schema.json"), "utf8"),
  ) as Record<string, unknown>;
  const visualOpSchema = JSON.parse(
    readFileSync(path.join(T2_CONTRACTS_DIR, "visual-op-v1.schema.json"), "utf8"),
  ) as Record<string, unknown>;

  const sdk = (await import(/* @vite-ignore */ T2_SDK_ENTRY)) as T2SdkModule;
  const structuralValidator = sdk.createStructuralValidator(
    Ajv2020Ctor,
    eventBookSchema,
    visualOpSchema,
  );
  return { sdk, structuralValidator };
}

async function driveControlledClock<T>(clock: T2ClockLike, promise: Promise<T>): Promise<T> {
  let settled = false;
  void promise.finally(() => {
    settled = true;
  });
  for (let i = 0; i < 60 && !settled; i++) {
    await Promise.resolve();
    clock.advanceBy(500);
    await Promise.resolve();
  }
  clock.runAll();
  return promise;
}

describe.skipIf(!HAS_T2_ENVIRONMENT)("Paridade T4 <-> Consumer SDK T2 (05A.1)", () => {
  it("executa todas as 8 fixtures no PresentationConsumer real do T2 com os adaptadores dos 4 palcos T4", async () => {
    const { sdk, structuralValidator } = await loadT2ValidatorAndSdk();

    for (const entry of ALL_SYNTHETIC_FIXTURES) {
      const snapshots: StageSnapshot[] = [];
      const pair = createStageAdapterPair(entry.book.model.model_id, (snap) => snapshots.push(snap));
      const clock = new sdk.ControlledClock();
      const consumer = new sdk.PresentationConsumer({
        structuralValidator,
        adapter: pair.primary,
        fallbackAdapter: pair.fallback as SVGAdapter,
        clock,
        ownsClock: true,
      });

      const awaited = await driveControlledClock(clock, consumer.present(entry.book, { reducedMotion: false }));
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

      // Paridade exata com authoritative_summary do EventBook e do runtime T4
      expect(consumer.getLastAuthoritativeSummary()).toEqual(entry.book.authoritative_summary);
      const lastSnap = snapshots.at(-1);
      expect(lastSnap?.authoritativeSummary).toEqual(entry.book.authoritative_summary);
      expect(Object.isFrozen(lastSnap)).toBe(true);

      const t4Snapshots: StageSnapshot[] = [];
      const t4Pair = createStageAdapterPair(entry.book.model.model_id, (snap) => t4Snapshots.push(snap));
      const t4Runtime = new EmeraldPresentationRuntime({
        adapter: t4Pair.primary,
        fallbackAdapter: t4Pair.fallback,
      });
      const t4Result = await t4Runtime.present(entry.book, { reducedMotion: true });
      expect(t4Result.authoritativeSummary).toEqual(entry.book.authoritative_summary);
      expect(t4Snapshots.at(-1)?.authoritativeSummary).toEqual(lastSnap?.authoritativeSummary);

      await consumer.unmount();
      t4Runtime.unmount();
      const stats = consumer.getResourceStats();
      expect(stats.disposed).toBe(true);
      expect(stats.activeTimers).toBe(0);
    }
  });

  it("rejeita em fail-closed todos os payloads malformados do conjunto rejected/ do T2", async () => {
    const { sdk, structuralValidator } = await loadT2ValidatorAndSdk();
    const rejectedDir = path.join(T2_CONTRACTS_DIR, "projector-fixtures/rejected");
    const files = readdirSync(rejectedDir).filter((f) => f.endsWith(".json")).sort();
    expect(files.length).toBeGreaterThanOrEqual(8);

    for (const file of files) {
      const raw = readFileSync(path.join(rejectedDir, file), "utf8");
      const parsed = JSON.parse(raw) as unknown;
      const t2Result = sdk.validateRawOrParsedEventBook(raw, structuralValidator);
      const t4Result = validateEventBookV1(parsed);
      expect(t2Result.ok, `T2 deveria rejeitar ${file}`).toBe(false);
      expect(t4Result.valid, `T4 deveria rejeitar ${file}`).toBe(false);
    }
  });

  it("cobre fallback WebGL, pause/resume, cancel pre-reveal, replay idempotente e supersessao no Consumer T2", async () => {
    const { sdk, structuralValidator } = await loadT2ValidatorAndSdk();
    const coinBook = ALL_SYNTHETIC_FIXTURES.find(
      (f) => f.book.model.model_id === "coinflip" && f.book.authoritative_summary.won,
    )!.book;
    const rouletteBook = ALL_SYNTHETIC_FIXTURES.find((f) => f.book.model.model_id === "roulette_eu")!.book;

    // 1. Perda WebGL na Roleta -> fallback automatico SVG com resultado intacto
    const roulettePair = createStageAdapterPair("roulette_eu");
    if ("simulateContextLoss" in roulettePair.primary) {
      (roulettePair.primary as { simulateContextLoss(): void }).simulateContextLoss();
    }
    const clock1 = new sdk.ControlledClock();
    const consumer1 = new sdk.PresentationConsumer({
      structuralValidator,
      adapter: roulettePair.primary,
      fallbackAdapter: roulettePair.fallback as SVGAdapter,
      clock: clock1,
      ownsClock: true,
    });
    const fallbackRes = await driveControlledClock(
      clock1,
      consumer1.present(rouletteBook, { reducedMotion: true }),
    );
    expect(fallbackRes.status).toBe("COMPLETED");
    expect(fallbackRes.usedFallback).toBe(true);
    expect(fallbackRes.authoritativeSummary).toEqual(rouletteBook.authoritative_summary);
    await consumer1.unmount();

    // 2. Replay idempotente + cancel pre-reveal + supersessao
    const coinPair = createStageAdapterPair("coinflip");
    const clock2 = new sdk.ControlledClock();
    const consumer2 = new sdk.PresentationConsumer({
      structuralValidator,
      adapter: coinPair.primary,
      fallbackAdapter: coinPair.fallback as SVGAdapter,
      clock: clock2,
      ownsClock: true,
    });
    await driveControlledClock(clock2, consumer2.present(coinBook, { reducedMotion: true }));
    const replayRes = await driveControlledClock(
      clock2,
      consumer2.replay({ reducedMotion: true }),
    );
    expect(replayRes.status).toBe("COMPLETED");
    expect(replayRes.replayed).toBe(true);

    const pCancel = consumer2.present(coinBook, { reducedMotion: false });
    for (let i = 0; i < 6 && consumer2.getState() !== "PLAYING"; i++) {
      await Promise.resolve();
    }
    consumer2.pause();
    expect(consumer2.getState()).toBe("PAUSED");
    consumer2.resume();
    consumer2.cancel("cancelled_by_test");
    const cancelRes = await driveControlledClock(clock2, pCancel);
    expect(cancelRes.status).toBe("CANCELLED");

    const pFirst = consumer2.present(coinBook, { reducedMotion: false });
    const pSecond = consumer2.present(coinBook, { reducedMotion: true });
    const [firstOut, secondOut] = await Promise.all([
      driveControlledClock(clock2, pFirst),
      driveControlledClock(clock2, pSecond),
    ]);
    expect(firstOut.status).toBe("SUPERSEDED");
    expect(secondOut.status).toBe("COMPLETED");

    await consumer2.unmount();
    expect(consumer2.getResourceStats().disposed).toBe(true);
    expect(consumer2.getResourceStats().activeTimers).toBe(0);
  });
});
