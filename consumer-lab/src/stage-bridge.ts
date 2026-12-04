import {
  ReferenceDOMSVGAdapter,
  type DOMAdapter,
  type RendererAdapter,
  type SVGAdapter,
} from "./adapters.ts";
import type { Clock } from "./clock.ts";
import { PresentationConsumer, type PresentationResult, type PresentOptions, type ConsumerResourceStats } from "./controller.ts";
import type { PayoutBannerViewModel } from "./dispatcher.ts";
import { deepFreezeClone } from "./errors.ts";
import { ConsumerState } from "./state-machine.ts";
import type { StructuralValidator } from "./structural.ts";
import type { AuthoritativeSummary, ModelId, SceneProfile } from "./types.ts";

export type FallbackReason = "manual_toggle" | "webgl_unavailable" | "webgl_context_lost" | null;

export interface StagePresentationViewModel {
  readonly consumerState: ConsumerState;
  readonly bookId: string | null;
  readonly modelId: ModelId | null;
  readonly sceneProfile: SceneProfile | null;
  readonly activeOpSeq: number;
  readonly revealed: boolean;
  readonly replayCount: number;
  readonly ariaAnnouncement: string;
  readonly authoritativeSummary: Readonly<AuthoritativeSummary> | null;
  readonly payoutBanner: Readonly<PayoutBannerViewModel> | null;
  readonly highlightTargets: readonly string[];
  readonly fallbackActive: boolean;
  readonly fallbackReason: FallbackReason;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly canSkip: boolean;
  readonly canReplay: boolean;
  readonly reducedMotion: boolean;
  readonly disposed: boolean;
}

export interface StagePresentationSessionOptions {
  readonly structuralValidator: StructuralValidator;
  readonly adapter?: RendererAdapter;
  readonly fallbackAdapter?: SVGAdapter | DOMAdapter;
  readonly clock?: Clock;
  readonly reducedMotion?: boolean;
}

export type StageSnapshotListener = (snapshot: StagePresentationViewModel) => void;

const PHASE_TO_SEQ: Readonly<Record<ConsumerState, number>> = {
  IDLE: 0,
  VALIDATING: 0,
  PREPARING: 0,
  PLAYING: 1,
  REVEALING: 2,
  COMPLETED: 5,
  PAUSED: 1,
  INTERRUPTED: 5,
  CANCELLED: 0,
  ERROR: -1,
};

/**
 * Ponte agnóstica de framework (100% browser-safe) que substitui controladores duplicados no frontend,
 * preservando validação A+B, replay, cancelamento, skip, fallback gráfico e limpeza estrita.
 */
export class StagePresentationSession {
  private readonly consumer: PresentationConsumer;
  private readonly primaryAdapter: RendererAdapter;
  private readonly fallbackAdapter: SVGAdapter | DOMAdapter;
  private readonly listeners = new Set<StageSnapshotListener>();
  private readonly unsubscribeConsumer: () => void;

  private reducedMotion: boolean;
  private replayCount = 0;
  private fallbackActive = false;
  private fallbackReason: FallbackReason = null;
  private errorCode: string | null = null;
  private errorMessage: string | null = null;
  private lastResult: PresentationResult | null = null;
  private disposed = false;

  constructor(options: StagePresentationSessionOptions) {
    this.fallbackAdapter = options.fallbackAdapter ?? new ReferenceDOMSVGAdapter();
    this.primaryAdapter = options.adapter ?? this.fallbackAdapter;
    this.reducedMotion = Boolean(options.reducedMotion);
    this.consumer = new PresentationConsumer({
      structuralValidator: options.structuralValidator,
      adapter: this.primaryAdapter,
      fallbackAdapter: this.fallbackAdapter,
      ...(options.clock ? { clock: options.clock } : {}),
    });
    this.unsubscribeConsumer = this.consumer.subscribeState(() => {
      this.emit();
    });
  }

  private currentActiveAdapter(): RendererAdapter {
    if (this.fallbackActive) {
      return this.fallbackAdapter;
    }
    return this.primaryAdapter;
  }

  getSnapshot(): StagePresentationViewModel {
    const state = this.consumer.getState();
    const book = this.consumer.getLastBook();
    const snap = this.currentActiveAdapter().getSnapshot();
    const revealed =
      state === ConsumerState.REVEALING ||
      state === ConsumerState.COMPLETED ||
      state === ConsumerState.INTERRUPTED ||
      (this.lastResult?.opsExecuted.includes("reveal_result") ?? false);

    return deepFreezeClone({
      consumerState: state,
      bookId: book ? book.book_id : null,
      modelId: book ? book.model.model_id : null,
      sceneProfile: book ? book.presentation.scene_profile : null,
      activeOpSeq: PHASE_TO_SEQ[state],
      revealed,
      replayCount: this.replayCount,
      ariaAnnouncement: snap.ariaLiveText,
      authoritativeSummary: book ? book.authoritative_summary : null,
      payoutBanner: snap.payoutBanner,
      highlightTargets: snap.highlightTargets,
      fallbackActive: this.fallbackActive || (this.lastResult?.usedFallback ?? false),
      fallbackReason: this.fallbackReason,
      errorCode: this.errorCode,
      errorMessage: this.errorMessage,
      canSkip: Boolean(
        book?.playback.allow_skip &&
          (state === ConsumerState.PREPARING || state === ConsumerState.PLAYING || state === ConsumerState.PAUSED),
      ),
      canReplay: Boolean(
        book?.playback.replayable &&
          (state === ConsumerState.COMPLETED || state === ConsumerState.CANCELLED || state === ConsumerState.INTERRUPTED),
      ),
      reducedMotion: this.reducedMotion,
      disposed: this.disposed,
    });
  }

  subscribe(listener: StageSnapshotListener): () => void {
    if (this.disposed) {
      return () => {};
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of [...this.listeners]) {
      listener(snap);
    }
  }

  async loadAndStart(rawOrBook: unknown, options: PresentOptions = {}): Promise<PresentationResult> {
    if (options.reducedMotion !== undefined) {
      this.reducedMotion = options.reducedMotion;
    }
    this.errorCode = null;
    this.errorMessage = null;
    const res = await this.consumer.present(rawOrBook, {
      ...options,
      reducedMotion: this.reducedMotion,
    });
    this.syncAfterResult(res);
    return res;
  }

  async replay(options: PresentOptions = {}): Promise<PresentationResult> {
    if (options.reducedMotion !== undefined) {
      this.reducedMotion = options.reducedMotion;
    }
    const res = await this.consumer.replay({
      ...options,
      reducedMotion: this.reducedMotion,
    });
    if (res.status === "COMPLETED") {
      this.replayCount++;
    }
    this.syncAfterResult(res);
    return res;
  }

  skip(): boolean {
    const skipped = this.consumer.skip();
    if (skipped) {
      this.emit();
    }
    return skipped;
  }

  pause(): void {
    this.consumer.pause();
  }

  resume(): void {
    this.consumer.resume();
  }

  cancel(reason = "cancelled_by_user"): void {
    this.consumer.cancel(reason);
  }

  interrupt(reason = "interrupted_by_viewport"): void {
    this.consumer.interrupt(reason);
  }

  reset(): void {
    this.errorCode = null;
    this.errorMessage = null;
    this.consumer.resetToIdle();
    this.emit();
  }

  activateFallback(reason: Exclude<FallbackReason, null>): void {
    this.fallbackActive = true;
    this.fallbackReason = reason;
    if ("simulateContextLoss" in this.primaryAdapter && typeof (this.primaryAdapter as { simulateContextLoss?: () => void }).simulateContextLoss === "function") {
      if (reason === "webgl_context_lost") {
        (this.primaryAdapter as { simulateContextLoss: () => void }).simulateContextLoss();
      }
    }
    this.emit();
  }

  getResourceStats(): ConsumerResourceStats & { readonly stageListeners: number } {
    return Object.freeze({
      ...this.consumer.getResourceStats(),
      stageListeners: this.listeners.size,
    });
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.unsubscribeConsumer();
    this.listeners.clear();
    await this.consumer.unmount();
  }

  private syncAfterResult(res: PresentationResult): void {
    this.lastResult = res;
    if (res.usedFallback) {
      this.fallbackActive = true;
      if (!this.fallbackReason) {
        this.fallbackReason = "webgl_unavailable";
      }
    }
    if (res.error) {
      this.errorCode = res.error.code;
      this.errorMessage = res.error.message;
    }
    this.emit();
  }
}

export function createStagePresentationSession(
  options: StagePresentationSessionOptions,
): StagePresentationSession {
  return new StagePresentationSession(options);
}
