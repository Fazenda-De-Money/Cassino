import {
  ControlledClock,
  ReferenceDOMSVGAdapter,
  createStagePresentationSession,
  createStructuralValidator,
  validateRawOrParsedEventBook,
  type Ajv2020Constructor,
  type PresentationResult,
  type StagePresentationViewModel,
  type StructuralValidator,
} from "../src/index.ts";

export interface BrowserStageDemoInput {
  readonly eventBookJsonOrObject: unknown;
  readonly structuralValidator?: StructuralValidator;
  readonly ajv2020Ctor?: Ajv2020Constructor;
  readonly eventBookSchema?: Record<string, unknown>;
  readonly visualOpSchema?: Record<string, unknown>;
}

export interface BrowserStageDemoSummary {
  readonly validatedModelId: string;
  readonly initialResult: PresentationResult;
  readonly replayResult: PresentationResult;
  readonly cancelledSnapshot: StagePresentationViewModel;
  readonly fallbackSnapshot: StagePresentationViewModel;
  readonly leakedTimers: number;
}

/**
 * Exemplo 100% browser-safe (zero builtins node:*, process, Buffer ou require)
 * demonstrando o consumo canônico da ponte StagePresentationSession pelo T4.
 */
export async function runBrowserSafeStageDemo(input: BrowserStageDemoInput): Promise<BrowserStageDemoSummary> {
  const validator =
    input.structuralValidator ??
    (input.ajv2020Ctor && input.eventBookSchema && input.visualOpSchema
      ? createStructuralValidator(input.ajv2020Ctor, input.eventBookSchema, input.visualOpSchema)
      : undefined);

  if (!validator) {
    throw new Error("Informe structuralValidator ou (ajv2020Ctor + eventBookSchema + visualOpSchema).");
  }

  const verified = validateRawOrParsedEventBook(input.eventBookJsonOrObject, validator);
  if (!verified.ok) {
    throw verified.error;
  }

  const clock = new ControlledClock();
  const svgAdapter = new ReferenceDOMSVGAdapter();
  const session = createStagePresentationSession({
    structuralValidator: validator,
    adapter: svgAdapter,
    fallbackAdapter: svgAdapter,
    clock,
  });

  const advance = async <T>(p: Promise<T>): Promise<T> => {
    let done = false;
    let val!: T;
    let err: unknown;
    let failed = false;
    void p.then(
      (v) => {
        done = true;
        val = v;
      },
      (e: unknown) => {
        done = true;
        err = e;
        failed = true;
      },
    );
    for (let i = 0; i < 64 && !done; i++) {
      for (let t = 0; t < 6; t++) {
        await Promise.resolve();
      }
      if (!done) {
        clock.runAll();
      }
    }
    if (!done) {
      throw new Error("timeout aguardando apresentação determinística no stage browser-safe");
    }
    if (failed) {
      throw err;
    }
    return val;
  };

  const initialResult = await advance(session.loadAndStart(verified.value));
  const replayResult = await advance(session.replay({ reducedMotion: true }));

  session.activateFallback("manual_toggle");
  const fallbackSnapshot = session.getSnapshot();

  const preCancel = session.loadAndStart(verified.value);
  for (let i = 0; i < 8; i++) {
    await Promise.resolve();
  }
  session.cancel("browser_demo_cancel");
  await advance(preCancel);
  const cancelledSnapshot = session.getSnapshot();

  const stats = session.getResourceStats();
  await session.dispose();

  return {
    validatedModelId: verified.value.model.model_id,
    initialResult,
    replayResult,
    cancelledSnapshot,
    fallbackSnapshot,
    leakedTimers: stats.activeTimers,
  };
}
