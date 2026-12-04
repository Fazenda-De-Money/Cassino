import type { DOMAdapter, RendererAdapter, SVGAdapter } from "./adapters.ts";
import { SystemClock } from "./clock.ts";
import type { Clock, TimerHandle } from "./clock.ts";
import {
  buildErrorResult,
  buildPresentationResult,
  buildSupersededResult,
  isTerminalOrIdle,
  mountAdapterWithFallback,
  type ConsumerResourceStats,
  type PresentationConsumerOptions,
  type PresentationResult,
  type PresentOptions,
} from "./controller-helpers.ts";
import { VisualOpDispatcher } from "./dispatcher.ts";
import { ConsumerError, ConsumerErrorCode } from "./errors.ts";
import { validateRawOrParsedEventBook } from "./semantic.ts";
import {
  ConsumerState,
  PresentationStateController,
  type StateChangeListener,
} from "./state-machine.ts";
import type { StructuralValidator } from "./structural.ts";
import type { AuthoritativeSummary, EventBook, OpKind } from "./types.ts";

export type {
  ConsumerResourceStats,
  PresentationConsumerOptions,
  PresentationResult,
  PresentOptions,
} from "./controller-helpers.ts";

export class PresentationConsumer {
  private readonly validator: StructuralValidator;
  private readonly primaryAdapter: RendererAdapter;
  private readonly fallbackAdapter: (SVGAdapter | DOMAdapter) | undefined;
  private readonly clock: Clock;
  private readonly ownsClock: boolean;
  private readonly stateMachine = new PresentationStateController();
  private readonly dispatcher = new VisualOpDispatcher();

  private disposed = false;
  private runGeneration = 0;
  private lastBook: Readonly<EventBook> | null = null;
  private activeAdapter: RendererAdapter;

  // Controle de espera de motion, pausa e cancelamento
  private activeTimer: TimerHandle | null = null;
  private pendingMotionResolve: (() => void) | null = null;
  private motionStartMs = 0;
  private remainingMotionMs = 0;
  private pausedFromState: ConsumerState | null = null;
  private cancelReason: string | null = null;
  private interruptReason: string | null = null;
  private revealExecutedInRun = false;

  constructor(options: PresentationConsumerOptions) {
    this.validator = options.structuralValidator;
    this.primaryAdapter = options.adapter;
    this.fallbackAdapter = options.fallbackAdapter;
    this.clock = options.clock ?? new SystemClock();
    this.ownsClock = options.ownsClock ?? options.clock === undefined;
    this.activeAdapter = this.primaryAdapter;
  }

  getState(): ConsumerState {
    return this.stateMachine.getState();
  }

  getLastBook(): Readonly<EventBook> | null {
    return this.lastBook;
  }

  getLastAuthoritativeSummary(): Readonly<AuthoritativeSummary> | null {
    return this.lastBook ? this.lastBook.authoritative_summary : null;
  }

  subscribeState(listener: StateChangeListener): () => void {
    if (this.disposed) {
      return () => {};
    }
    return this.stateMachine.subscribe(listener);
  }

  getResourceStats(): ConsumerResourceStats {
    return Object.freeze({
      state: this.stateMachine.getState(),
      disposed: this.disposed,
      activeTimers: this.clock.activeTimerCount(),
      activeStateListeners: this.stateMachine.activeListenerCount(),
      primaryAdapter: this.primaryAdapter.getResourceUsage(),
      fallbackAdapter: this.fallbackAdapter ? this.fallbackAdapter.getResourceUsage() : null,
    });
  }

  async present(rawOrBook: unknown, options: PresentOptions = {}): Promise<PresentationResult> {
    if (this.disposed) {
      throw new ConsumerError(ConsumerErrorCode.DISPOSED, "PresentationConsumer ja descartado");
    }

    const gen = this.prepareNextRun("new_presentation");
    this.stateMachine.transition(ConsumerState.VALIDATING, "validate_event_book", this.clock.now());

    const validation = validateRawOrParsedEventBook(rawOrBook, this.validator);
    if (gen !== this.runGeneration || this.disposed) {
      return this.supersededResult(null);
    }
    if (!validation.ok) {
      this.stateMachine.transition(ConsumerState.ERROR, validation.error.code, this.clock.now());
      return buildErrorResult({
        finalConsumerState: this.stateMachine.getState(),
        adapterUsed: this.activeAdapter.adapterName,
        usedFallback: false,
        replayed: false,
        book: null,
        error: validation.error,
      });
    }

    const book = validation.value;
    this.lastBook = book;
    return this.executeBook(book, gen, false, options);
  }

  async replay(options: PresentOptions = {}): Promise<PresentationResult> {
    if (this.disposed) {
      throw new ConsumerError(ConsumerErrorCode.DISPOSED, "PresentationConsumer ja descartado");
    }
    if (!this.lastBook) {
      throw new ConsumerError(ConsumerErrorCode.REPLAY_NOT_ALLOWED, "nenhum EventBook carregado para replay");
    }
    if (!this.lastBook.playback.replayable) {
      throw new ConsumerError(
        ConsumerErrorCode.REPLAY_NOT_ALLOWED,
        `EventBook ${this.lastBook.book_id} possui playback.replayable=false`,
      );
    }
    const gen = this.prepareNextRun("replay_event_book");
    return this.executeBook(this.lastBook, gen, true, options);
  }

  pause(): void {
    const cur = this.stateMachine.getState();
    if (cur !== ConsumerState.PREPARING && cur !== ConsumerState.PLAYING && cur !== ConsumerState.REVEALING) {
      throw new ConsumerError(ConsumerErrorCode.INVALID_TRANSITION, `nao e possivel pausar em ${cur}`);
    }
    this.pausedFromState = cur;
    if (this.activeTimer) {
      const elapsed = Math.max(0, this.clock.now() - this.motionStartMs);
      this.remainingMotionMs = Math.max(0, this.remainingMotionMs - elapsed);
      this.activeTimer.cancel();
      this.activeTimer = null;
    }
    this.stateMachine.transition(ConsumerState.PAUSED, "user_pause", this.clock.now());
  }

  resume(): void {
    if (this.stateMachine.getState() !== ConsumerState.PAUSED || !this.pausedFromState) {
      throw new ConsumerError(ConsumerErrorCode.INVALID_TRANSITION, "consumidor nao esta pausado");
    }
    const targetState = this.pausedFromState;
    this.pausedFromState = null;
    this.stateMachine.transition(targetState, "user_resume", this.clock.now());

    if (this.pendingMotionResolve) {
      this.schedulePendingMotionTimer(this.remainingMotionMs);
    }
  }

  skip(): boolean {
    if (this.disposed || !this.lastBook || !this.lastBook.playback.allow_skip) {
      return false;
    }
    const cur = this.stateMachine.getState();
    const canSkipPaused =
      cur === ConsumerState.PAUSED &&
      (this.pausedFromState === ConsumerState.PREPARING || this.pausedFromState === ConsumerState.PLAYING);
    if (cur !== ConsumerState.PREPARING && cur !== ConsumerState.PLAYING && !canSkipPaused) {
      return false;
    }
    if (canSkipPaused) {
      this.resume();
    }
    this.remainingMotionMs = 0;
    this.clearPendingTimerAndWakeWaiter();
    return true;
  }

  cancel(reason = "cancelled_by_caller"): void {
    if (isTerminalOrIdle(this.stateMachine.getState())) {
      return;
    }
    this.cancelReason = reason;
    this.clearPendingTimerAndWakeWaiter();
  }

  interrupt(reason = "interrupted_by_runtime"): void {
    if (isTerminalOrIdle(this.stateMachine.getState())) {
      return;
    }
    this.interruptReason = reason;
    this.clearPendingTimerAndWakeWaiter();
  }

  resetToIdle(): void {
    if (this.disposed) {
      return;
    }
    const cur = this.stateMachine.getState();
    if (cur === ConsumerState.IDLE) {
      return;
    }
    this.stateMachine.resetToIdle("explicit_reset_idle", this.clock.now());
  }

  async unmount(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.runGeneration++;
    this.interruptReason = "unmounted_during_presentation";
    this.clearPendingTimerAndWakeWaiter();

    await Promise.resolve(this.primaryAdapter.dispose());
    if (this.fallbackAdapter) {
      await Promise.resolve(this.fallbackAdapter.dispose());
    }
    this.stateMachine.clearListeners();
    if (this.ownsClock) {
      this.clock.dispose();
    }
  }

  private prepareNextRun(reason: string): number {
    this.runGeneration++;
    this.clearPendingTimerAndWakeWaiter();
    this.pausedFromState = null;
    this.cancelReason = null;
    this.interruptReason = null;
    this.revealExecutedInRun = false;

    const cur = this.stateMachine.getState();
    if (cur === ConsumerState.VALIDATING) {
      this.stateMachine.transition(ConsumerState.CANCELLED, `superseded_${reason}`, this.clock.now());
    } else if (cur === ConsumerState.PREPARING || cur === ConsumerState.PLAYING || cur === ConsumerState.REVEALING || cur === ConsumerState.PAUSED) {
      this.stateMachine.transition(ConsumerState.INTERRUPTED, `superseded_${reason}`, this.clock.now());
    }
    if (this.stateMachine.getState() !== ConsumerState.IDLE) {
      this.stateMachine.resetToIdle(`before_${reason}`, this.clock.now());
    }
    return this.runGeneration;
  }

  private async executeBook(
    book: Readonly<EventBook>,
    gen: number,
    replayed: boolean,
    options: PresentOptions,
  ): Promise<PresentationResult> {
    const reducedMotion = Boolean(options.reducedMotion);
    const signal = options.signal;
    const onAbort = (): void => {
      if (gen === this.runGeneration && !this.disposed) {
        this.cancel("abort_signal");
      }
    };
    if (signal?.aborted) {
      onAbort();
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    let adapter = this.primaryAdapter;
    let usedFallback = false;

    try {
      const mounted = await mountAdapterWithFallback(this.primaryAdapter, this.fallbackAdapter, book, reducedMotion);
      adapter = mounted.adapter;
      usedFallback = mounted.usedFallback;

      if (gen !== this.runGeneration || this.disposed) {
        return this.supersededResult(book);
      }
      this.activeAdapter = adapter;

      const runDispatch = (target: RendererAdapter) =>
        this.dispatcher.dispatch(book, target, {
          clock: this.clock,
          reducedMotion,
          shouldStop: () =>
            this.disposed || gen !== this.runGeneration || this.cancelReason !== null || this.interruptReason !== null || Boolean(signal?.aborted),
          onPhase: (phase) => {
            if (gen !== this.runGeneration || this.disposed) return;
            if (phase === "REVEALING") this.revealExecutedInRun = true;
            if (this.stateMachine.getState() === ConsumerState.PAUSED) this.pausedFromState = null;
            if (this.stateMachine.canTransition(phase)) {
              this.stateMachine.transition(phase, `op_${phase.toLowerCase()}`, this.clock.now());
            }
          },
          waitMotion: (durationMs) => this.waitMotionPausable(durationMs, gen, signal),
        });

      let report;
      try {
        report = await runDispatch(adapter);
      } catch (err) {
        if (usedFallback || this.revealExecutedInRun || !this.fallbackAdapter || gen !== this.runGeneration || this.disposed) {
          throw err;
        }
        usedFallback = true;
        adapter = this.fallbackAdapter;
        this.activeAdapter = adapter;
        const cur = this.stateMachine.getState();
        if (cur === ConsumerState.PREPARING || cur === ConsumerState.PLAYING || cur === ConsumerState.PAUSED) {
          this.stateMachine.transition(ConsumerState.INTERRUPTED, "fallback_after_renderer_error", this.clock.now());
        }
        if (this.stateMachine.getState() !== ConsumerState.IDLE) {
          this.stateMachine.resetToIdle("retry_with_fallback_adapter", this.clock.now());
        }
        await adapter.mount({
          sceneProfile: book.presentation.scene_profile,
          reducedMotion,
          minTouchTargetPx: book.presentation.accessibility.min_touch_target_px,
          assetBundleId: book.presentation.asset_bundle_id,
        });
        report = await runDispatch(adapter);
      }

      if (gen !== this.runGeneration || this.disposed) {
        return this.supersededResult(book);
      }

      const makeResult = (status: "COMPLETED" | "CANCELLED" | "INTERRUPTED", opsExecuted: readonly OpKind[]) =>
        buildPresentationResult({ status, finalConsumerState: this.stateMachine.getState(), adapterUsed: adapter.adapterName, usedFallback, replayed, opsExecuted, book });

      if (this.interruptReason !== null) {
        await adapter.onInterrupt(this.interruptReason, book.authoritative_summary);
        if (this.stateMachine.canTransition(ConsumerState.INTERRUPTED)) {
          this.stateMachine.transition(ConsumerState.INTERRUPTED, this.interruptReason, this.clock.now());
        }
        return makeResult("INTERRUPTED", report.opsExecuted);
      }
      if (this.cancelReason !== null) {
        const preReveal = !report.revealExecuted;
        await adapter.onCancel(this.cancelReason, preReveal, book.authoritative_summary);
        if (preReveal) {
          if (this.stateMachine.canTransition(ConsumerState.CANCELLED)) {
            this.stateMachine.transition(ConsumerState.CANCELLED, this.cancelReason, this.clock.now());
          }
          return makeResult("CANCELLED", report.opsExecuted);
        }
        if (this.stateMachine.canTransition(ConsumerState.COMPLETED)) {
          this.stateMachine.transition(ConsumerState.COMPLETED, "snap_final_post_reveal", this.clock.now());
        }
      }
      return makeResult("COMPLETED", report.opsExecuted);
    } catch (err) {
      if (gen !== this.runGeneration || this.disposed) {
        return this.supersededResult(book);
      }
      const consumerErr =
        err instanceof ConsumerError
          ? err
          : new ConsumerError(ConsumerErrorCode.RENDERER_ERROR, err instanceof Error ? err.message : "falha no renderer");
      if (this.stateMachine.canTransition(ConsumerState.ERROR)) {
        this.stateMachine.transition(ConsumerState.ERROR, consumerErr.code, this.clock.now());
      }
      return buildErrorResult({ finalConsumerState: this.stateMachine.getState(), adapterUsed: adapter.adapterName, usedFallback, replayed, book, error: consumerErr });
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (gen === this.runGeneration) this.clearPendingTimerAndWakeWaiter();
    }
  }

  private waitMotionPausable(durationMs: number, gen: number, signal?: AbortSignal): Promise<void> {
    if (durationMs <= 0 || this.disposed || gen !== this.runGeneration || this.cancelReason !== null || this.interruptReason !== null || signal?.aborted) {
      return Promise.resolve();
    }
    this.remainingMotionMs = durationMs;
    return new Promise<void>((resolve) => {
      this.pendingMotionResolve = resolve;
      this.schedulePendingMotionTimer(this.remainingMotionMs);
    });
  }

  private schedulePendingMotionTimer(delayMs: number): void {
    this.activeTimer?.cancel();
    this.motionStartMs = this.clock.now();
    this.activeTimer = this.clock.schedule(delayMs, () => {
      this.activeTimer = null;
      this.remainingMotionMs = 0;
      const done = this.pendingMotionResolve;
      this.pendingMotionResolve = null;
      done?.();
    });
  }

  private clearPendingTimerAndWakeWaiter(): void {
    if (this.activeTimer) {
      this.activeTimer.cancel();
      this.activeTimer = null;
    }
    const done = this.pendingMotionResolve;
    this.pendingMotionResolve = null;
    done?.();
  }

  private supersededResult(book: Readonly<EventBook> | null): PresentationResult {
    return buildSupersededResult(this.stateMachine.getState(), this.activeAdapter.adapterName, book);
  }
}
