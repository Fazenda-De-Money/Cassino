"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createGameAudioEngine } from "../game-audio-engine";
import {
  ConsumerState,
  createStagePresentationSession,
  type ConsumerResourceStats,
  type DOMAdapter,
  type RendererAdapter,
  type StagePresentationViewModel,
  type SVGAdapter,
} from "@core-zero/consumer-lab";
import type { EventBookV1, VisualPresentationState } from "./contracts";
import { createBrowserStructuralValidator, validateEventBookV1 } from "./event-book-validation";

declare global {
  interface Window {
    __czActivePresentationResources?: number;
  }
}

export type FallbackReason =
  | "manual_toggle"
  | "webgl_unavailable"
  | "webgl_context_lost"
  | "asset_load_error"
  | null;

export interface PresentationControllerState {
  visualState: VisualPresentationState;
  consumerState: ConsumerState;
  progress: number;
  activeOpSeq: number;
  revealed: boolean;
  replayCount: number;
  ariaAnnouncement: string;
  errorMessage: string | null;
  fallbackActive: boolean;
  fallbackReason: FallbackReason;
  pauseReason: "user" | "tab_hidden" | null;
  viewportEpoch: number;
  resourceStats: ConsumerResourceStats | null;
}

export interface UseConsumerRuntimeOptions {
  book: EventBookV1;
  reducedMotion: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  adapter?: RendererAdapter;
  fallbackAdapter?: SVGAdapter | DOMAdapter;
}

function createNoopAdapter(kind: "svg_dom" | "pixi_webgl", name: string): SVGAdapter {
  let disposed = false;
  let calls = 0;
  return {
    adapterName: name,
    adapterKind: kind as "svg_dom",
    supports: () => true,
    mount: () => {
      if (disposed) throw new Error("disposed");
    },
    onStagePrepare: () => {},
    onMotionStart: () => {},
    onRevealResult: () => {},
    onHighlightOutcome: () => {},
    onPayoutBanner: () => {},
    onRoundComplete: () => {},
    onCancel: () => {},
    onInterrupt: () => {},
    dispose: () => {
      calls++;
      disposed = true;
    },
    getResourceUsage: () => ({ activeTextures: 0, activeTickers: 0, activeNodes: 0, disposed, disposeCalls: calls }),
    getSnapshot: () => ({
      adapterName: name,
      adapterKind: kind,
      sceneProfile: null,
      phase: "IDLE",
      reducedMotion: false,
      ariaLiveText: "",
      highlightTargets: [],
      payoutBanner: null,
      authoritativeSummary: null,
      cancelledPreReveal: false,
      interruptedFinalized: false,
    }),
    renderSvgMarkup: () => "<svg/>",
  };
}

function mapToUiState(c: ConsumerState): VisualPresentationState {
  if (c === ConsumerState.VALIDATING) return "PREPARING";
  if (c === ConsumerState.INTERRUPTED) return "CANCELLED";
  return c;
}

export function useConsumerRuntime({
  book,
  reducedMotion,
  soundEnabled,
  soundVolume,
  adapter,
  fallbackAdapter,
}: UseConsumerRuntimeOptions) {
  const validation = useMemo(() => validateEventBookV1(book), [book]);
  const [trackedBookId, setTrackedBookId] = useState(book.book_id);
  const soundEnabledRef = useRef(soundEnabled);
  const soundVolumeRef = useRef(soundVolume);
  const bookRef = useRef(book);
  const lastSoundPhaseRef = useRef<ConsumerState | null>(null);
  const elapsedMotionMsRef = useRef(0);
  const audioRef = useRef<ReturnType<typeof createGameAudioEngine> | null>(null);

  const [progressListeners] = useState(() => new Set<(progress: number) => void>());

  const [session] = useState(() =>
    createStagePresentationSession({
      structuralValidator: createBrowserStructuralValidator(),
      adapter: adapter ?? createNoopAdapter("svg_dom", "DefaultStageAdapter"),
      fallbackAdapter: fallbackAdapter ?? createNoopAdapter("svg_dom", "DefaultFallbackSvgAdapter"),
      reducedMotion,
    }),
  );

  const [state, setState] = useState<PresentationControllerState>(() => ({
    visualState: validation.valid ? "IDLE" : "ERROR",
    consumerState: validation.valid ? ConsumerState.IDLE : ConsumerState.ERROR,
    progress: 0,
    activeOpSeq: validation.valid ? 0 : -1,
    revealed: false,
    replayCount: 0,
    ariaAnnouncement: "",
    errorMessage: validation.valid ? null : validation.errors[0] ?? "EventBook inválido.",
    fallbackActive: false,
    fallbackReason: null,
    pauseReason: null,
    viewportEpoch: 0,
    resourceStats: null,
  }));

  const stateRef = useRef(state);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    soundVolumeRef.current = soundVolume;
    bookRef.current = book;
    stateRef.current = state;
  }, [book, soundEnabled, soundVolume, state]);

  if (trackedBookId !== book.book_id) {
    setTrackedBookId(book.book_id);
    const check = validateEventBookV1(book);
    setState((prev) => ({
      ...prev,
      visualState: check.valid ? "IDLE" : "ERROR",
      consumerState: check.valid ? ConsumerState.IDLE : ConsumerState.ERROR,
      progress: 0,
      activeOpSeq: check.valid ? 0 : -1,
      revealed: false,
      replayCount: 0,
      ariaAnnouncement: "",
      errorMessage: check.valid ? null : check.errors[0] ?? "EventBook inválido.",
      fallbackActive: false,
      fallbackReason: null,
      pauseReason: null,
    }));
  }

  // Subscreve exclusivamente no StagePresentationSession canônico (@core-zero/consumer-lab@0.2.0)
  useEffect(() => {
    const audio = createGameAudioEngine(
      () => soundEnabledRef.current,
      () => soundVolumeRef.current,
    );
    audioRef.current = audio;
    if (typeof window !== "undefined") {
      window.__czActivePresentationResources = (window.__czActivePresentationResources ?? 0) + 1;
    }

    const syncFromVm = (vm: StagePresentationViewModel) => {
      if (vm.consumerState !== lastSoundPhaseRef.current) {
        lastSoundPhaseRef.current = vm.consumerState;
        const activeBook = bookRef.current;
        if (vm.consumerState === ConsumerState.PREPARING) {
          audio.onRoundStart(activeBook.model.model_id);
        } else if (vm.consumerState === ConsumerState.REVEALING) {
          const s = activeBook.authoritative_summary;
          audio.onRoundReveal(activeBook.model.model_id, s.won, s.multiplier_num / s.multiplier_den);
        } else if (
          vm.consumerState === ConsumerState.PAUSED ||
          vm.consumerState === ConsumerState.CANCELLED ||
          vm.consumerState === ConsumerState.ERROR ||
          vm.consumerState === ConsumerState.IDLE
        ) {
          audio.stopContinuous();
        }
      }

      const nextUiState = mapToUiState(vm.consumerState);
      setState((prev) => {
        const keepAssetReason = prev.fallbackReason === "asset_load_error" && vm.fallbackActive;
        const resolvedFallbackReason: FallbackReason = !vm.fallbackActive
          ? prev.fallbackActive && prev.fallbackReason
            ? prev.fallbackReason
            : null
          : keepAssetReason
            ? "asset_load_error"
            : vm.fallbackReason;
        return {
          ...prev,
          visualState: nextUiState,
          consumerState: vm.consumerState,
          activeOpSeq: vm.activeOpSeq,
          revealed: vm.revealed && (nextUiState === "REVEALING" || nextUiState === "COMPLETED"),
          replayCount: Math.max(prev.replayCount, vm.replayCount),
          progress: vm.consumerState === ConsumerState.COMPLETED || vm.consumerState === ConsumerState.REVEALING ? 1 : prev.progress,
          fallbackActive: prev.fallbackReason === "manual_toggle" && !prev.fallbackActive ? false : vm.fallbackActive || prev.fallbackActive,
          fallbackReason: resolvedFallbackReason,
          ariaAnnouncement:
            vm.ariaAnnouncement ||
            (vm.revealed
              ? bookRef.current.ops[2].accessible_text
              : vm.consumerState === ConsumerState.CANCELLED
                ? "Apresentação cancelada pelo usuário. Nenhum dado matemático foi alterado."
                : prev.ariaAnnouncement),
          errorMessage: vm.errorMessage,
          resourceStats: session.getResourceStats(),
        };
      });
    };

    const unsub = session.subscribe(syncFromVm);

    let pausedByTab = false;
    const handleVisibility = () => {
      const cur = session.getSnapshot().consumerState;
      if (document.hidden && cur === ConsumerState.PLAYING) {
        pausedByTab = true;
        session.pause();
        setState((prev) => ({ ...prev, pauseReason: "tab_hidden" }));
      } else if (!document.hidden) {
        const shouldResume = pausedByTab && cur === ConsumerState.PAUSED;
        pausedByTab = false;
        if (shouldResume) {
          setState((prev) => ({ ...prev, pauseReason: null }));
          session.resume();
        }
      }
    };
    const handleViewportChange = () => {
      setState((prev) => ({ ...prev, viewportEpoch: prev.viewportEpoch + 1 }));
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);

    return () => {
      unsub();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
      void session.dispose();
      audioRef.current = null;
      audio.dispose();
      if (typeof window !== "undefined") {
        window.__czActivePresentationResources = Math.max(0, (window.__czActivePresentationResources ?? 1) - 1);
      }
    };
  }, [session]);

  // Canal visual imperativo 60 FPS durante PLAYING (sem re-renders React e sem duplicar máquina de estados)
  useEffect(() => {
    const emit = (value: number) => {
      for (const listener of [...progressListeners]) listener(value);
    };
    if (state.visualState === "IDLE" || state.visualState === "PREPARING" || state.visualState === "CANCELLED" || state.visualState === "ERROR") {
      elapsedMotionMsRef.current = 0;
      emit(0);
      return;
    }
    if (state.visualState === "REVEALING" || state.visualState === "COMPLETED") {
      elapsedMotionMsRef.current = 0;
      emit(1);
      return;
    }
    if (state.visualState === "PAUSED") return;

    if (reducedMotion) {
      emit(1);
      return;
    }

    const durationMs = Math.max(400, book.ops[1].target_duration_ms);
    const activeModelId = book.model.model_id;
    let limboTargetRatio = 1;
    let limboMaxExponent = 0;
    if (activeModelId === "limbo") {
      const p = book.ops[2].payload as { result_x100?: number; target_x100?: number };
      const resX = Math.max(100, p.result_x100 ?? 100);
      const tarX = Math.max(100, p.target_x100 ?? 200);
      limboMaxExponent = Math.log(resX / 100);
      limboTargetRatio = resX >= tarX && limboMaxExponent > 0 ? Math.log(tarX / 100) / limboMaxExponent : 2;
    }
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const delta = Math.max(0, now - lastTs);
      lastTs = now;
      elapsedMotionMsRef.current = Math.min(durationMs, elapsedMotionMsRef.current + delta);
      const rawP = Math.min(0.995, elapsedMotionMsRef.current / durationMs);
      emit(rawP);
      const easedInOut = rawP < 0.5 ? 2 * rawP * rawP : 1 - Math.pow(-2 * rawP + 2, 2) / 2;
      audioRef.current?.onRoundProgress(activeModelId, rawP, {
        limboTargetRatio,
        limboCurrentRatio: easedInOut,
      });
      if (elapsedMotionMsRef.current < durationMs) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [book.model.model_id, book.ops, progressListeners, reducedMotion, state.visualState]);

  const start = useCallback(
    (overrideBook?: EventBookV1) => {
      const s = stateRef.current.visualState;
      if (s !== "IDLE" && s !== "COMPLETED" && s !== "CANCELLED") return;
      const targetBook = overrideBook ?? book;
      if (overrideBook) {
        const check = validateEventBookV1(overrideBook);
        if (!check.valid) {
          setState((prev) => ({
            ...prev,
            visualState: "ERROR",
            consumerState: ConsumerState.ERROR,
            errorMessage: check.errors[0] ?? "EventBook inválido.",
          }));
          return;
        }
        bookRef.current = targetBook;
        setTrackedBookId(targetBook.book_id);
      }
      elapsedMotionMsRef.current = 0;
      setState((prev) => ({
        ...prev,
        revealed: false,
        ariaAnnouncement: "",
        errorMessage: null,
        pauseReason: null,
      }));
      void session.loadAndStart(targetBook, { reducedMotion });
    },
    [book, reducedMotion, session],
  );

  const replay = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s !== "COMPLETED" && s !== "CANCELLED") return;
    elapsedMotionMsRef.current = 0;
    setState((prev) => ({ ...prev, revealed: false, ariaAnnouncement: "", errorMessage: null, pauseReason: null }));
    void session.replay({ reducedMotion }).then((res) => {
      if (res.status === "ERROR") {
        void session.loadAndStart(book, { reducedMotion });
      }
    });
  }, [book, reducedMotion, session]);

  const pause = useCallback(() => {
    const cur = session.getSnapshot().consumerState;
    if (cur === ConsumerState.PREPARING || cur === ConsumerState.PLAYING || cur === ConsumerState.REVEALING) {
      session.pause();
      setState((prev) => ({ ...prev, pauseReason: "user" }));
    }
  }, [session]);

  const resume = useCallback(() => {
    if (session.getSnapshot().consumerState === ConsumerState.PAUSED) {
      setState((prev) => ({ ...prev, pauseReason: null }));
      session.resume();
    }
  }, [session]);

  const skip = useCallback(() => session.skip(), [session]);
  const cancel = useCallback(() => session.cancel("cancelled_by_user"), [session]);

  const reset = useCallback(() => {
    const cur = session.getSnapshot().consumerState;
    if (cur === ConsumerState.COMPLETED || cur === ConsumerState.CANCELLED || cur === ConsumerState.INTERRUPTED || cur === ConsumerState.ERROR) {
      session.reset();
    } else if (cur !== ConsumerState.IDLE) {
      session.cancel("reset_by_user");
    }
    const check = validateEventBookV1(book);
    setState((prev) => ({
      ...prev,
      visualState: check.valid ? "IDLE" : "ERROR",
      consumerState: check.valid ? ConsumerState.IDLE : ConsumerState.ERROR,
      progress: 0,
      activeOpSeq: check.valid ? 0 : -1,
      revealed: false,
      pauseReason: null,
      ariaAnnouncement: "",
      errorMessage: check.valid ? null : check.errors[0] ?? "EventBook inválido.",
    }));
  }, [book, session]);

  const previewState = useCallback(
    (target: VisualPresentationState) => {
      const cur = session.getSnapshot().consumerState;
      if (cur === ConsumerState.COMPLETED || cur === ConsumerState.CANCELLED || cur === ConsumerState.INTERRUPTED || cur === ConsumerState.ERROR) {
        session.reset();
      }
      const seqMap: Record<VisualPresentationState, number> = {
        IDLE: 0, PREPARING: 0, PLAYING: 1, REVEALING: 3, COMPLETED: 5, PAUSED: 1, CANCELLED: 0, ERROR: -1,
      };
      const prog = target === "COMPLETED" || target === "REVEALING" ? 1 : target === "PLAYING" || target === "PAUSED" ? 0.52 : 0;
      setState((prev) => ({
        ...prev,
        visualState: target,
        consumerState: target,
        progress: prog,
        activeOpSeq: seqMap[target],
        revealed: target === "REVEALING" || target === "COMPLETED",
        pauseReason: target === "PAUSED" ? "user" : null,
        errorMessage: target === "ERROR" ? "Falha simulada de payload ou renderizador (fail-closed)." : null,
        ariaAnnouncement: target === "COMPLETED" ? book.ops[2].accessible_text : "",
      }));
    },
    [book, session],
  );

  const setFallback = useCallback(
    (active: boolean, reason: FallbackReason = "manual_toggle") => {
      if (active) {
        const sdkReason = reason === "webgl_context_lost" ? "webgl_context_lost" : reason === "webgl_unavailable" ? "webgl_unavailable" : "manual_toggle";
        if (reason !== "asset_load_error") {
          session.activateFallback(sdkReason);
        }
        setState((prev) => ({ ...prev, fallbackActive: true, fallbackReason: reason }));
      } else {
        setState((prev) => ({ ...prev, fallbackActive: false, fallbackReason: null }));
      }
    },
    [session],
  );

  const simulateInvalidPayload = useCallback(() => {
    void session.loadAndStart({ ...book, real_money_enabled: true });
  }, [book, session]);

  const simulateAssetFailure = useCallback(() => {
    setFallback(true, "asset_load_error");
  }, [setFallback]);

  const subscribeProgress = useCallback(
    (listener: (progress: number) => void) => {
      progressListeners.add(listener);
      return () => {
        progressListeners.delete(listener);
      };
    },
    [progressListeners],
  );

  const playUiClick = useCallback((kind?: "chip" | "select" | "bet") => {
    audioRef.current?.playUiClick(kind);
  }, []);

  return {
    state,
    validation,
    start,
    pause,
    resume,
    skip,
    cancel,
    replay,
    reset,
    previewState,
    setFallback,
    simulateInvalidPayload,
    simulateAssetFailure,
    subscribeProgress,
    playUiClick,
  };
}
