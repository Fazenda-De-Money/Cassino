import type { AdapterResourceUsage, DOMAdapter, RendererAdapter, SVGAdapter } from "./adapters.ts";
import type { Clock } from "./clock.ts";
import { ConsumerError, ConsumerErrorCode, deepFreezeClone } from "./errors.ts";
import type { ConsumerState } from "./state-machine.ts";
import type { StructuralValidator } from "./structural.ts";
import type { AuthoritativeSummary, EventBook, OpKind } from "./types.ts";

export interface PresentationConsumerOptions {
  readonly structuralValidator: StructuralValidator;
  readonly adapter: RendererAdapter;
  readonly fallbackAdapter?: SVGAdapter | DOMAdapter;
  readonly clock?: Clock;
  readonly ownsClock?: boolean;
}

export interface PresentOptions {
  readonly reducedMotion?: boolean;
  readonly signal?: AbortSignal;
}

export interface PresentationResult {
  readonly status: "COMPLETED" | "CANCELLED" | "INTERRUPTED" | "SUPERSEDED" | "ERROR";
  readonly finalConsumerState: ConsumerState;
  readonly adapterUsed: string;
  readonly usedFallback: boolean;
  readonly replayed: boolean;
  readonly opsExecuted: readonly OpKind[];
  readonly authoritativeSummary: Readonly<AuthoritativeSummary> | null;
  readonly book: Readonly<EventBook> | null;
  readonly error?: ConsumerError;
}

export interface ConsumerResourceStats {
  readonly state: ConsumerState;
  readonly disposed: boolean;
  readonly activeTimers: number;
  readonly activeStateListeners: number;
  readonly primaryAdapter: AdapterResourceUsage;
  readonly fallbackAdapter: AdapterResourceUsage | null;
}

export async function mountAdapterWithFallback(
  primary: RendererAdapter,
  fallback: (SVGAdapter | DOMAdapter) | undefined,
  book: Readonly<EventBook>,
  reducedMotion: boolean,
): Promise<{ readonly adapter: RendererAdapter; readonly usedFallback: boolean }> {
  const tryMount = async (candidate: RendererAdapter): Promise<void> => {
    if (!candidate.supports(book.presentation)) {
      throw new ConsumerError(
        ConsumerErrorCode.RENDERER_ERROR,
        `${candidate.adapterName} nao suporta ${book.presentation.renderer_kind}`,
      );
    }
    await candidate.mount({
      sceneProfile: book.presentation.scene_profile,
      reducedMotion,
      minTouchTargetPx: book.presentation.accessibility.min_touch_target_px,
      assetBundleId: book.presentation.asset_bundle_id,
    });
  };

  try {
    await tryMount(primary);
    return { adapter: primary, usedFallback: false };
  } catch (err) {
    if (!fallback) {
      throw err;
    }
    await tryMount(fallback);
    return { adapter: fallback, usedFallback: true };
  }
}

export function buildSupersededResult(
  state: ConsumerState,
  adapterName: string,
  book: Readonly<EventBook> | null,
): PresentationResult {
  return {
    status: "SUPERSEDED",
    finalConsumerState: state,
    adapterUsed: adapterName,
    usedFallback: false,
    replayed: false,
    opsExecuted: [],
    authoritativeSummary: book ? book.authoritative_summary : null,
    book,
  };
}

export function buildPresentationResult(params: {
  readonly status: "COMPLETED" | "CANCELLED" | "INTERRUPTED";
  readonly finalConsumerState: ConsumerState;
  readonly adapterUsed: string;
  readonly usedFallback: boolean;
  readonly replayed: boolean;
  readonly opsExecuted: readonly OpKind[];
  readonly book: Readonly<EventBook>;
}): PresentationResult {
  return deepFreezeClone({
    status: params.status,
    finalConsumerState: params.finalConsumerState,
    adapterUsed: params.adapterUsed,
    usedFallback: params.usedFallback,
    replayed: params.replayed,
    opsExecuted: params.opsExecuted,
    authoritativeSummary: params.book.authoritative_summary,
    book: params.book,
  });
}

export function buildErrorResult(params: {
  readonly finalConsumerState: ConsumerState;
  readonly adapterUsed: string;
  readonly usedFallback: boolean;
  readonly replayed: boolean;
  readonly book: Readonly<EventBook> | null;
  readonly error: ConsumerError;
}): PresentationResult {
  return {
    status: "ERROR",
    finalConsumerState: params.finalConsumerState,
    adapterUsed: params.adapterUsed,
    usedFallback: params.usedFallback,
    replayed: params.replayed,
    opsExecuted: [],
    authoritativeSummary: params.book ? params.book.authoritative_summary : null,
    book: params.book,
    error: params.error,
  };
}

export function isTerminalOrIdle(state: ConsumerState): boolean {
  return (
    state === "IDLE" ||
    state === "COMPLETED" ||
    state === "CANCELLED" ||
    state === "INTERRUPTED"
  );
}
