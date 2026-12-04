import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ALLOWED_TRANSITIONS,
  ConsumerError,
  ConsumerErrorCode,
  ConsumerState,
  ControlledClock,
  MAX_JS_SAFE_INT,
  PresentationConsumer,
  PresentationStateController,
  RecordingTestAdapter,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
  validateRawOrParsedEventBook,
} from "../src/index.ts";
import { assertProperty } from "./pbt-harness.ts";
import {
  getTestValidator,
  listFixtureFiles,
  loadJsonCopy,
  runWithControlledClock,
} from "./test-env.ts";

const validator = getTestValidator();

const VALID_FIXTURE_FILES = [
  ...listFixtureFiles("contracts/presentation-fixtures", ".fixture.json"),
  ...listFixtureFiles("contracts/projector-fixtures", ".fixture.json"),
  ...listFixtureFiles("consumer-lab/fixtures/positive", ".fixture.json"),
];

const ALL_STATES = Object.values(ConsumerState);

describe("Property-Based Testing e Testes de Concorrência / Corrida", () => {
  it("PBT 1: todas as mutações adversariais em quaisquer dos 4 modelos falham fail-closed sem mutar entrada", async () => {
    await assertProperty({
      name: "adversarial_mutations_rejected",
      seed: 20260501,
      runs: 120,
      generate: (rng) => ({
        fixtureIndex: rng.int(0, VALID_FIXTURE_FILES.length - 1),
        mutationKind: rng.pick([
          "extra_field",
          "bad_seq",
          "payout_mismatch",
          "spec_digest",
          "secret_key",
          "unsafe_int",
          "float_stake",
        ] as const),
      }),
      check: ({ fixtureIndex, mutationKind }) => {
        const obj = loadJsonCopy(VALID_FIXTURE_FILES[fixtureIndex]!) as Record<string, unknown>;
        const summary = obj["authoritative_summary"] as Record<string, unknown>;
        const model = obj["model"] as Record<string, unknown>;
        const ops = obj["ops"] as Record<string, unknown>[];

        switch (mutationKind) {
          case "extra_field":
            obj["rogue_field"] = 123;
            break;
          case "bad_seq":
            ops[1]!["seq"] = 9;
            break;
          case "payout_mismatch":
            summary["payout_minor"] = Number(summary["payout_minor"]) + 100;
            break;
          case "spec_digest":
            model["spec_digest"] = "f".repeat(64);
            break;
          case "secret_key":
            obj["server_seed"] = "abcd1234";
            break;
          case "unsafe_int":
            summary["payout_minor"] = MAX_JS_SAFE_INT + 1;
            break;
          case "float_stake":
            summary["stake_minor"] = 1000.25;
            break;
        }
        const before = JSON.stringify(obj);
        const res = validateRawOrParsedEventBook(obj, validator);
        assert.equal(res.ok, false, `mutacao ${mutationKind} deveria ser rejeitada`);
        assert.equal(JSON.stringify(obj), before);
      },
    });
  });

  it("PBT 2: matriz completa 10x10 da máquina de estados só permite transições declaradas", async () => {
    const pairs: { from: ConsumerState; to: ConsumerState }[] = [];
    for (const from of ALL_STATES) {
      for (const to of ALL_STATES) {
        pairs.push({ from, to });
      }
    }
    assert.equal(pairs.length, 100);

    for (const { from, to } of pairs) {
      const sm = new PresentationStateController();
      // Caminho mínimo válido até `from`
      const pathMap: Record<ConsumerState, readonly ConsumerState[]> = {
        IDLE: [],
        VALIDATING: [ConsumerState.VALIDATING],
        PREPARING: [ConsumerState.VALIDATING, ConsumerState.PREPARING],
        PLAYING: [ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.PLAYING],
        REVEALING: [ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.PLAYING, ConsumerState.REVEALING],
        COMPLETED: [
          ConsumerState.VALIDATING,
          ConsumerState.PREPARING,
          ConsumerState.PLAYING,
          ConsumerState.REVEALING,
          ConsumerState.COMPLETED,
        ],
        PAUSED: [ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.PLAYING, ConsumerState.PAUSED],
        INTERRUPTED: [ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.INTERRUPTED],
        CANCELLED: [ConsumerState.VALIDATING, ConsumerState.CANCELLED],
        ERROR: [ConsumerState.ERROR],
      };
      for (const step of pathMap[from]) {
        sm.transition(step, "setup");
      }
      const allowed = ALLOWED_TRANSITIONS[from].includes(to);
      if (allowed) {
        sm.transition(to, "allowed_check");
        assert.equal(sm.getState(), to);
      } else {
        assert.throws(
          () => sm.transition(to, "forbidden_check"),
          (e: unknown) => e instanceof ConsumerError && e.code === ConsumerErrorCode.INVALID_TRANSITION,
        );
      }
    }
  });

  it("PBT 3: sequências aleatórias de controle com relógio determinístico têm 0 vazamentos e 0 duplicação", async () => {
    const actions = ["present", "pause", "resume", "cancel", "interrupt", "replay", "tick"] as const;

    await assertProperty({
      name: "lifecycle_commands_no_leaks_or_duplicates",
      seed: 20260502,
      runs: 40,
      generate: (rng) =>
        Array.from({ length: 8 }, () => ({
          action: rng.pick(actions),
          fixtureIndex: rng.int(0, VALID_FIXTURE_FILES.length - 1),
          reducedMotion: rng.bool(),
          ticks: rng.pick([50, 300, 1500, 3000]),
        })),
      check: async (steps) => {
        const clock = new ControlledClock();
        const pixi = new ReferencePixiStubAdapter();
        const svg = new ReferenceDOMSVGAdapter();
        const consumer = new PresentationConsumer({
          structuralValidator: validator,
          adapter: pixi,
          fallbackAdapter: svg,
          clock,
        });
        const pendingRuns: Promise<unknown>[] = [];

        for (const step of steps) {
          const cur = consumer.getState();
          if (step.action === "present") {
            const raw = loadJsonCopy(VALID_FIXTURE_FILES[step.fixtureIndex]!);
            pendingRuns.push(consumer.present(raw, { reducedMotion: step.reducedMotion }));
          } else if (step.action === "pause") {
            if (cur === ConsumerState.PREPARING || cur === ConsumerState.PLAYING || cur === ConsumerState.REVEALING) {
              consumer.pause();
            }
          } else if (step.action === "resume") {
            if (cur === ConsumerState.PAUSED) {
              consumer.resume();
            }
          } else if (step.action === "cancel") {
            consumer.cancel("pbt_cancel");
          } else if (step.action === "interrupt") {
            consumer.interrupt("pbt_interrupt");
          } else if (step.action === "replay") {
            const last = consumer.getLastBook();
            if (last && last.playback.replayable) {
              pendingRuns.push(consumer.replay({ reducedMotion: step.reducedMotion }));
            }
          } else {
            clock.advanceBy(step.ticks);
          }
          await Promise.resolve();
        }

        if (consumer.getState() === ConsumerState.PAUSED) {
          consumer.resume();
        }
        await runWithControlledClock(clock, Promise.all(pendingRuns));
        await consumer.unmount();

        const stats = consumer.getResourceStats();
        assert.equal(stats.activeTimers, 0);
        assert.equal(stats.activeStateListeners, 0);
        assert.equal(stats.primaryAdapter.activeTextures, 0);
        assert.equal(stats.primaryAdapter.activeTickers, 0);
      },
    });
  });

  it("Concorrência e corridas: Promise.all com AbortController e unmount paralelo têm 0 unhandledRejection", async () => {
    let unhandled = 0;
    const onUnhandled = (): void => {
      unhandled++;
    };
    process.on("unhandledRejection", onUnhandled);

    try {
      const clock = new ControlledClock();
      const adapter = new RecordingTestAdapter();
      const consumer = new PresentationConsumer({ structuralValidator: validator, adapter, clock });
      const abortCtrl = new AbortController();

      const promises = VALID_FIXTURE_FILES.map((file, idx) =>
        consumer.present(loadJsonCopy(file), {
          reducedMotion: idx % 2 === 0,
          ...(idx === 3 ? { signal: abortCtrl.signal } : {}),
        }),
      );
      abortCtrl.abort();

      const results = await runWithControlledClock(clock, Promise.all(promises));
      const completed = results.filter((r) => r.status === "COMPLETED");
      assert.equal(completed.length, 1, "apenas a ultima geracao concorrente deve completar");
      assert.equal(clock.activeTimerCount(), 0);

      // Unmount concorrente com start
      const concurrentRun = consumer.present(loadJsonCopy(VALID_FIXTURE_FILES[0]!));
      await Promise.all([consumer.unmount(), concurrentRun]);
      assert.equal(consumer.getResourceStats().activeTimers, 0);
      assert.equal(unhandled, 0);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
