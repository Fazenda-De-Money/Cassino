import { MOTION_DURATION_MS } from "@/lib/motion/motion-tokens";
import {
  ALLOWED_TRANSITIONS,
  CANONICAL_VISUAL_OP_KINDS,
  ConsumerError,
  ConsumerErrorCode,
  ConsumerState,
  type CanonicalVisualOpKind,
  type ConsumerResourceStats,
  type DOMAdapter,
  type EventBookV1,
  type PayoutBannerViewModel,
  type PresentationResult,
  type RendererAdapter,
  type SVGAdapter,
} from "./contracts";
import { formatFcredMinor, validateEventBookV1 } from "./event-book-validation";

export interface RuntimeStateEvent {
  readonly from: ConsumerState;
  readonly to: ConsumerState;
  readonly reason: string;
  readonly activeOpSeq: number;
  readonly revealed: boolean;
  readonly usedFallback: boolean;
  readonly fallbackReason:
    | "manual_toggle"
    | "webgl_unavailable"
    | "webgl_context_lost"
    | "asset_load_error"
    | "csp_strict_svg_fallback"
    | null;
}

export interface RuntimeOptions {
  adapter: RendererAdapter;
  fallbackAdapter?: SVGAdapter | DOMAdapter;
  onSoundCue?: (kind: "start" | "reveal") => void;
}

export function buildEducationalBannerViewModel(book: EventBookV1): PayoutBannerViewModel {
  const op = book.ops[4];
  const s = book.authoritative_summary;
  const stakeDisplay = formatFcredMinor(op.stake_minor);
  const payoutDisplay = formatFcredMinor(op.payout_minor);
  return {
    op,
    stakeDisplay,
    payoutDisplay,
    multiplierRational: op.multiplier_rational,
    won: s.won,
    neutralEducationalSummary: s.won
      ? `Resultado ${s.value}: ${payoutDisplay} (${op.multiplier_rational}) sobre ${stakeDisplay}.`
      : `Resultado ${s.value}: sem retorno sobre ${stakeDisplay}.`,
    noNearMissEnforced: true,
    noAutoplayEnforced: true,
  };
}

export class EmeraldPresentationRuntime {
  private readonly primaryAdapter: RendererAdapter;
  private readonly fallbackAdapter?: SVGAdapter | DOMAdapter;
  private readonly onSoundCue?: (kind: "start" | "reveal") => void;

  private state: ConsumerState = ConsumerState.IDLE;
  private disposed = false;
  private runGeneration = 0;
  private lastBook: EventBookV1 | null = null;
  private activeAdapter: RendererAdapter;
  private activeOpSeq = 0;
  private revealed = false;
  private usedFallback = false;
  private fallbackReason: RuntimeStateEvent["fallbackReason"] = null;

  private motionProgress = 0;
  private elapsedMotionMs = 0;
  private totalMotionMs: number = MOTION_DURATION_MS.stagePresentation;
  private motionStartPerf = 0;
  private pausedFrom: ConsumerState | null = null;
  private cancelReason: string | null = null;
  private interruptReason: string | null = null;

  private rafId: number | null = null;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private pendingResolve: (() => void) | null = null;
  private readonly stateListeners = new Set<(evt: RuntimeStateEvent) => void>();
  private readonly progressListeners = new Set<(progress: number) => void>();

  constructor(options: RuntimeOptions) {
    this.primaryAdapter = options.adapter;
    this.fallbackAdapter = options.fallbackAdapter;
    this.onSoundCue = options.onSoundCue;
    this.activeAdapter = this.primaryAdapter;
  }

  getState(): ConsumerState {
    return this.state;
  }

  getLastBook(): EventBookV1 | null {
    return this.lastBook;
  }

  getMotionProgress(): number {
    return this.motionProgress;
  }

  subscribeState(fn: (evt: RuntimeStateEvent) => void): () => void {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  subscribeMotionProgress(fn: (progress: number) => void): () => void {
    this.progressListeners.add(fn);
    fn(this.motionProgress);
    return () => this.progressListeners.delete(fn);
  }

  getResourceStats(): ConsumerResourceStats {
    return {
      state: this.state,
      disposed: this.disposed,
      activeTimers: (this.rafId !== null ? 1 : 0) + (this.timerId !== null ? 1 : 0),
      activeStateListeners: this.stateListeners.size + this.progressListeners.size,
      primaryAdapter: this.primaryAdapter.getResourceUsage(),
      fallbackAdapter: this.fallbackAdapter?.getResourceUsage() ?? null,
    };
  }

  private emitProgress(value: number): void {
    this.motionProgress = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    for (const listener of [...this.progressListeners]) listener(this.motionProgress);
  }

  private transition(next: ConsumerState, reason: string): void {
    const prev = this.state;
    if (prev !== next && !ALLOWED_TRANSITIONS[prev].includes(next)) {
      throw new Error(`Transição inválida do consumidor: ${prev} -> ${next} (${reason})`);
    }
    this.state = next;
    const evt: RuntimeStateEvent = {
      from: prev,
      to: next,
      reason,
      activeOpSeq: this.activeOpSeq,
      revealed: this.revealed,
      usedFallback: this.usedFallback,
      fallbackReason: this.fallbackReason,
    };
    for (const listener of [...this.stateListeners]) listener(evt);
  }

  private clearAsyncWait(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    resolve?.();
  }

  async present(rawBook: unknown, opts: { reducedMotion?: boolean; replay?: boolean; signal?: AbortSignal } = {}): Promise<PresentationResult> {
    if (this.disposed) {
      return { status: "ERROR", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed: Boolean(opts.replay), opsExecuted: [], authoritativeSummary: null, book: null, error: new ConsumerError(ConsumerErrorCode.DISPOSED, "Runtime já desmontado.") };
    }
    const gen = ++this.runGeneration;
    this.clearAsyncWait();
    this.pausedFrom = null;
    this.cancelReason = null;
    this.interruptReason = null;
    this.revealed = false;
    this.activeOpSeq = 0;
    this.emitProgress(0);

    if (this.state !== ConsumerState.IDLE) {
      if (this.state === ConsumerState.VALIDATING) {
        this.transition(ConsumerState.CANCELLED, "superseded");
      } else if (this.state === ConsumerState.PREPARING || this.state === ConsumerState.PLAYING || this.state === ConsumerState.REVEALING || this.state === ConsumerState.PAUSED) {
        this.transition(ConsumerState.INTERRUPTED, "superseded");
      }
      this.transition(ConsumerState.IDLE, "before_present");
    }

    this.transition(ConsumerState.VALIDATING, "validate_event_book");
    const check = validateEventBookV1(rawBook);
    if (!check.valid || !check.book) {
      this.transition(ConsumerState.ERROR, "validation_failed");
      return { status: "ERROR", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed: Boolean(opts.replay), opsExecuted: [], authoritativeSummary: null, book: null, error: new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, check.errors[0] ?? "EventBook inválido.") };
    }

    const book = check.book;
    this.lastBook = book;
    if (opts.replay && !book.playback.replayable) {
      this.transition(ConsumerState.ERROR, "replay_not_allowed");
      return { status: "ERROR", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed: true, opsExecuted: [], authoritativeSummary: book.authoritative_summary, book, error: new ConsumerError(ConsumerErrorCode.INVALID_TRANSITION, "Replay não autorizado.") };
    }

    return this.executeBook(book, gen, Boolean(opts.reducedMotion), Boolean(opts.replay), opts.signal);
  }

  private async executeBook(book: EventBookV1, gen: number, reducedMotion: boolean, replayed: boolean, signal?: AbortSignal): Promise<PresentationResult> {
    const opsExecuted: CanonicalVisualOpKind[] = [];
    const onAbort = () => {
      if (gen === this.runGeneration && !this.disposed) this.cancel("abort_signal");
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const mountCtx = {
        sceneProfile: book.presentation.scene_profile,
        reducedMotion,
        minTouchTargetPx: book.presentation.accessibility.min_touch_target_px,
        assetBundleId: book.presentation.asset_bundle_id,
      };
      if (this.usedFallback && this.fallbackAdapter) {
        this.activeAdapter = this.fallbackAdapter;
        const mf = this.fallbackAdapter.mount(mountCtx);
        if (mf && typeof (mf as Promise<void>).then === "function") await mf;
      } else {
        try {
          const m = this.primaryAdapter.mount(mountCtx);
          if (m && typeof (m as Promise<void>).then === "function") await m;
          this.activeAdapter = this.primaryAdapter;
        } catch {
          if (!this.fallbackAdapter) throw new Error("Falha ao montar palco e sem fallback.");
          this.usedFallback = true;
          this.fallbackReason = this.fallbackReason ?? "asset_load_error";
          this.activeAdapter = this.fallbackAdapter;
          const mf = this.fallbackAdapter.mount(mountCtx);
          if (mf && typeof (mf as Promise<void>).then === "function") await mf;
        }
      }

      this.onSoundCue?.("start");
      for (let i = 0; i < book.ops.length; i++) {
        if (this.disposed || gen !== this.runGeneration) return { status: "SUPERSEDED", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed, opsExecuted, authoritativeSummary: book.authoritative_summary, book };
        if (this.cancelReason || this.interruptReason) break;

        const op = book.ops[i]!;
        this.activeOpSeq = op.seq;
        if (op.kind === "stage_prepare") {
          this.transition(ConsumerState.PREPARING, "op_stage_prepare");
          const r0 = this.activeAdapter.onStagePrepare(op, book);
          if (r0 && typeof (r0 as Promise<void>).then === "function") await r0;
          if (!reducedMotion) await this.waitTimeout(60, gen);
        } else if (op.kind === "motion_start") {
          this.transition(ConsumerState.PLAYING, "op_motion_start");
          const duration = reducedMotion ? 0 : MOTION_DURATION_MS.stagePresentation;
          const r1 = this.activeAdapter.onMotionStart({ op, effectiveDurationMs: duration, reducedMotionApplied: reducedMotion }, book);
          if (r1 && typeof (r1 as Promise<void>).then === "function") await r1;
          if (duration > 0) {
            await this.runMotionFrames(duration, gen);
          } else {
            this.emitProgress(1);
          }
        } else if (op.kind === "reveal_result") {
          this.transition(ConsumerState.REVEALING, "op_reveal_result");
          this.revealed = true;
          this.emitProgress(1);
          this.onSoundCue?.("reveal");
          const r2 = this.activeAdapter.onRevealResult(op, book);
          if (r2 && typeof (r2 as Promise<void>).then === "function") await r2;
        } else if (op.kind === "highlight_outcome") {
          const r3 = this.activeAdapter.onHighlightOutcome(op, book);
          if (r3 && typeof (r3 as Promise<void>).then === "function") await r3;
        } else if (op.kind === "payout_banner") {
          const r4 = this.activeAdapter.onPayoutBanner(buildEducationalBannerViewModel(book), book);
          if (r4 && typeof (r4 as Promise<void>).then === "function") await r4;
        } else if (op.kind === "round_complete") {
          const r5 = this.activeAdapter.onRoundComplete(op, book.authoritative_summary, book);
          if (r5 && typeof (r5 as Promise<void>).then === "function") await r5;
          this.transition(ConsumerState.COMPLETED, "op_round_complete");
        }
        opsExecuted.push(CANONICAL_VISUAL_OP_KINDS[i]!);
      }

      if (this.disposed || gen !== this.runGeneration) return { status: "SUPERSEDED", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed, opsExecuted, authoritativeSummary: book.authoritative_summary, book };

      if (this.interruptReason) {
        await this.activeAdapter.onInterrupt(this.interruptReason, book.authoritative_summary);
        if (ALLOWED_TRANSITIONS[this.state].includes(ConsumerState.INTERRUPTED)) this.transition(ConsumerState.INTERRUPTED, this.interruptReason);
        return { status: "INTERRUPTED", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed, opsExecuted, authoritativeSummary: book.authoritative_summary, book };
      }

      if (this.cancelReason) {
        const preReveal = !this.revealed;
        await this.activeAdapter.onCancel(this.cancelReason, preReveal, book.authoritative_summary);
        if (preReveal && ALLOWED_TRANSITIONS[this.state].includes(ConsumerState.CANCELLED)) {
          this.transition(ConsumerState.CANCELLED, this.cancelReason);
          return { status: "CANCELLED", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed, opsExecuted, authoritativeSummary: book.authoritative_summary, book };
        }
      }

      return { status: "COMPLETED", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed, opsExecuted, authoritativeSummary: book.authoritative_summary, book };
    } catch (err) {
      if (ALLOWED_TRANSITIONS[this.state].includes(ConsumerState.ERROR)) this.transition(ConsumerState.ERROR, "runtime_error");
      return { status: "ERROR", finalConsumerState: this.state, adapterUsed: this.activeAdapter.adapterName, usedFallback: this.usedFallback, replayed, opsExecuted, authoritativeSummary: book.authoritative_summary, book, error: err instanceof ConsumerError ? err : new ConsumerError(ConsumerErrorCode.RENDERER_ERROR, err instanceof Error ? err.message : "Erro no runtime.") };
    } finally {
      signal?.removeEventListener("abort", onAbort);
    }
  }

  private waitTimeout(ms: number, gen: number): Promise<void> {
    if (ms <= 0 || this.disposed || gen !== this.runGeneration || this.cancelReason || this.interruptReason) return Promise.resolve();
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      this.timerId = setTimeout(() => {
        this.timerId = null;
        this.pendingResolve = null;
        resolve();
      }, ms);
    });
  }

  private startTickLoop(gen: number, onDone: () => void): void {
    this.motionStartPerf = performance.now();
    const tick = (now: number) => {
      if (this.disposed || gen !== this.runGeneration || this.cancelReason || this.interruptReason || this.state === ConsumerState.PAUSED) {
        return;
      }
      const elapsed = this.elapsedMotionMs + Math.max(0, now - this.motionStartPerf);
      const ratio = Math.min(1, elapsed / this.totalMotionMs);
      this.emitProgress(ratio);
      if (ratio < 1) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        this.pendingResolve = null;
        onDone();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private runMotionFrames(durationMs: number, gen: number): Promise<void> {
    if (durationMs <= 0) {
      this.emitProgress(1);
      return Promise.resolve();
    }
    this.elapsedMotionMs = 0;
    this.totalMotionMs = durationMs;
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      this.startTickLoop(gen, resolve);
    });
  }

  pause(): void {
    if (this.state !== ConsumerState.PLAYING && this.state !== ConsumerState.PREPARING) return;
    this.pausedFrom = this.state;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.elapsedMotionMs = Math.min(this.totalMotionMs, this.elapsedMotionMs + Math.max(0, performance.now() - this.motionStartPerf));
    }
    this.transition(ConsumerState.PAUSED, "user_pause");
  }

  resume(): void {
    if (this.state !== ConsumerState.PAUSED || !this.pausedFrom) return;
    const target = this.pausedFrom;
    this.pausedFrom = null;
    this.transition(target, "user_resume");
    if (target === ConsumerState.PLAYING && this.pendingResolve) {
      this.startTickLoop(this.runGeneration, this.pendingResolve);
    }
  }

  skip(): void {
    if (this.state !== ConsumerState.PREPARING && this.state !== ConsumerState.PLAYING && this.state !== ConsumerState.PAUSED) return;
    const book = this.lastBook;
    this.runGeneration++;
    this.pausedFrom = null;
    this.clearAsyncWait();
    if (!book) return;
    this.activeOpSeq = 2;
    this.transition(ConsumerState.REVEALING, "op_reveal_result");
    this.revealed = true;
    this.emitProgress(1);
    this.activeAdapter.onRevealResult(book.ops[2], book);
    this.activeOpSeq = 3;
    this.activeAdapter.onHighlightOutcome(book.ops[3], book);
    this.activeOpSeq = 4;
    this.activeAdapter.onPayoutBanner(buildEducationalBannerViewModel(book), book);
    this.activeOpSeq = 5;
    this.activeAdapter.onRoundComplete(book.ops[5], book.authoritative_summary, book);
    this.transition(ConsumerState.COMPLETED, "skip_to_authoritative_final");
  }

  cancel(reason = "cancelled_by_user"): void {
    if (this.state === ConsumerState.IDLE || this.state === ConsumerState.COMPLETED || this.state === ConsumerState.CANCELLED || this.state === ConsumerState.INTERRUPTED) return;
    this.cancelReason = reason;
    this.pausedFrom = null;
    this.runGeneration++;
    this.clearAsyncWait();
    const book = this.lastBook;
    if (book && !this.revealed) {
      void this.activeAdapter.onCancel(reason, true, book.authoritative_summary);
      if (ALLOWED_TRANSITIONS[this.state].includes(ConsumerState.CANCELLED)) {
        this.transition(ConsumerState.CANCELLED, reason);
      }
    }
  }

  interrupt(reason = "interrupted_by_runtime"): void {
    if (this.state === ConsumerState.IDLE || this.state === ConsumerState.COMPLETED || this.state === ConsumerState.CANCELLED || this.state === ConsumerState.INTERRUPTED) return;
    this.interruptReason = reason;
    this.pausedFrom = null;
    this.clearAsyncWait();
  }

  resetToIdle(): void {
    this.runGeneration++;
    this.clearAsyncWait();
    this.pausedFrom = null;
    this.cancelReason = null;
    this.interruptReason = null;
    this.revealed = false;
    this.activeOpSeq = 0;
    this.emitProgress(0);
    if (this.state !== ConsumerState.IDLE) this.transition(ConsumerState.IDLE, "reset_to_idle");
  }

  setFallbackState(active: boolean, reason: RuntimeStateEvent["fallbackReason"]): void {
    this.usedFallback = active;
    this.fallbackReason = active ? reason : null;
    this.activeAdapter = active && this.fallbackAdapter ? this.fallbackAdapter : this.primaryAdapter;
    this.transition(this.state, active ? `fallback_${reason ?? "manual"}` : "restore_primary");
  }

  async unmount(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.runGeneration++;
    this.clearAsyncWait();
    await Promise.resolve(this.primaryAdapter.dispose());
    await Promise.resolve(this.fallbackAdapter?.dispose());
    this.stateListeners.clear();
    this.progressListeners.clear();
  }
}
