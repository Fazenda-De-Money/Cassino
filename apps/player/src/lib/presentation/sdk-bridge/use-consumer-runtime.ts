"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createNeutralSoundCue } from "../sound-cue";
import {
  ConsumerState,
  type ConsumerResourceStats,
  type DOMAdapter,
  type EventBookV1,
  type RendererAdapter,
  type SVGAdapter,
  type VisualPresentationState,
} from "./contracts";
import { validateEventBookV1 } from "./event-book-validation";
import { EmeraldPresentationRuntime } from "./presentation-runtime";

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
  | "csp_strict_svg_fallback"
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
  initialFallbackReason?: Exclude<FallbackReason, null>;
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
  initialFallbackReason,
}: UseConsumerRuntimeOptions) {
  const validation = useMemo(() => validateEventBookV1(book), [book]);
  const [trackedBookId, setTrackedBookId] = useState(book.book_id);
  const soundEnabledRef = useRef(soundEnabled);
  const soundVolumeRef = useRef(soundVolume);

  const [runtime] = useState(
    () =>
      new EmeraldPresentationRuntime({
        adapter: adapter ?? createNoopAdapter("svg_dom", "DefaultStageAdapter"),
        fallbackAdapter: fallbackAdapter ?? createNoopAdapter("svg_dom", "DefaultFallbackSvgAdapter"),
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
    fallbackActive: Boolean(initialFallbackReason),
    fallbackReason: initialFallbackReason ?? null,
    pauseReason: null,
    viewportEpoch: 0,
    resourceStats: null,
  }));

  const stateRef = useRef(state);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    soundVolumeRef.current = soundVolume;
    stateRef.current = state;
  }, [soundEnabled, soundVolume, state]);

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
      fallbackActive: Boolean(initialFallbackReason),
      fallbackReason: initialFallbackReason ?? null,
      pauseReason: null,
    }));
  }

  useEffect(() => {
    runtime.resetToIdle();
    if (initialFallbackReason) {
      runtime.setFallbackState(true, initialFallbackReason);
    }
  }, [book.book_id, initialFallbackReason, runtime]);

  useEffect(() => {
    const rt = runtime;
    const cue = createNeutralSoundCue(
      () => soundEnabledRef.current,
      () => soundVolumeRef.current,
    );
    if (typeof window !== "undefined") {
      window.__czActivePresentationResources = (window.__czActivePresentationResources ?? 0) + 1;
    }

    const unsubState = rt.subscribeState((evt) => {
      if (evt.to === ConsumerState.PREPARING) cue.playCue("start");
      else if (evt.to === ConsumerState.REVEALING) cue.playCue("reveal");
      const currentBook = rt.getLastBook();
      setState((prev) => ({
        ...prev,
        visualState: mapToUiState(evt.to),
        consumerState: evt.to,
        activeOpSeq: evt.activeOpSeq,
        revealed: evt.revealed,
        progress: evt.to === ConsumerState.COMPLETED || evt.to === ConsumerState.REVEALING ? 1 : prev.progress,
        fallbackActive: evt.usedFallback,
        fallbackReason: evt.fallbackReason,
        ariaAnnouncement:
          evt.to === ConsumerState.COMPLETED && currentBook
            ? currentBook.ops[2].accessible_text
            : evt.to === ConsumerState.CANCELLED
              ? "Apresentação cancelada pelo usuário. Nenhum dado matemático foi alterado."
              : prev.ariaAnnouncement,
        resourceStats: rt.getResourceStats(),
      }));
    });

    let pausedByTab = false;
    const handleVisibility = () => {
      if (document.hidden && rt.getState() === ConsumerState.PLAYING) {
        pausedByTab = true;
        rt.pause();
        setState((prev) => ({ ...prev, pauseReason: "tab_hidden" }));
      } else if (!document.hidden) {
        const shouldResume = pausedByTab && rt.getState() === ConsumerState.PAUSED;
        pausedByTab = false;
        if (shouldResume) {
          setState((prev) => ({ ...prev, pauseReason: null }));
          rt.resume();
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
      unsubState();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
      void rt.unmount();
      cue.dispose();
      if (typeof window !== "undefined") {
        window.__czActivePresentationResources = Math.max(0, (window.__czActivePresentationResources ?? 1) - 1);
      }
    };
  }, [runtime]);

  const executePresent = useCallback(
    (isReplay: boolean) => {
      if (isReplay) {
        setState((prev) => ({ ...prev, replayCount: prev.replayCount + 1, ariaAnnouncement: "", errorMessage: null }));
      } else {
        setState((prev) => ({ ...prev, ariaAnnouncement: "", errorMessage: null }));
      }
      void runtime.present(book, { reducedMotion, replay: isReplay }).then((res) => {
        if (res.status === "SUPERSEDED") return;
        setState((prev) => ({
          ...prev,
          visualState: mapToUiState(res.finalConsumerState),
          consumerState: res.finalConsumerState,
          progress: res.status === "COMPLETED" ? 1 : 0,
          revealed: res.status === "COMPLETED",
          errorMessage: res.error?.message ?? null,
          resourceStats: runtime.getResourceStats(),
        }));
      });
    },
    [book, reducedMotion, runtime],
  );

  const start = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s !== "IDLE" && s !== "COMPLETED" && s !== "CANCELLED") return;
    executePresent(false);
  }, [executePresent]);

  const replay = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s !== "COMPLETED" && s !== "CANCELLED") return;
    executePresent(true);
  }, [executePresent]);

  const pause = useCallback(() => {
    runtime.pause();
    setState((prev) => ({ ...prev, pauseReason: "user" }));
  }, [runtime]);

  const resume = useCallback(() => {
    setState((prev) => ({ ...prev, pauseReason: null }));
    runtime.resume();
  }, [runtime]);

  const skip = useCallback(() => runtime.skip(), [runtime]);
  const cancel = useCallback(() => runtime.cancel("cancelled_by_user"), [runtime]);
  const reset = useCallback(() => {
    runtime.resetToIdle();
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
  }, [book, runtime]);

  const previewState = useCallback(
    (target: VisualPresentationState) => {
      runtime.resetToIdle();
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
    [book, runtime],
  );

  const setFallback = useCallback((active: boolean, reason: FallbackReason = "manual_toggle") => {
    runtime.setFallbackState(active, reason);
    setState((prev) => ({ ...prev, fallbackActive: active, fallbackReason: active ? reason : null }));
  }, [runtime]);

  const simulateInvalidPayload = useCallback(() => {
    runtime.resetToIdle();
    const check = validateEventBookV1({ ...book, real_money_enabled: true });
    setState((prev) => ({
      ...prev,
      visualState: "ERROR",
      consumerState: ConsumerState.ERROR,
      activeOpSeq: -1,
      revealed: false,
      errorMessage: check.errors[0] ?? "Payload rejeitado.",
    }));
  }, [book, runtime]);

  const simulateAssetFailure = useCallback(() => {
    setFallback(true, "asset_load_error");
  }, [setFallback]);

  const subscribeProgress = useCallback(
    (listener: (progress: number) => void) => runtime.subscribeMotionProgress(listener),
    [runtime],
  );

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
  };
}
