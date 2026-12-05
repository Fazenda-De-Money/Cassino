"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MOTION_DURATION_MS } from "@/lib/motion/motion-tokens";
import type { EventBookV1, VisualPresentationState } from "./event-book-types";
import { createNeutralSoundCue } from "./sound-cue";
import { validateEventBookV1 } from "./validate-event-book";

declare global {
  interface Window {
    __czActivePresentationResources?: number;
  }
}

export type FallbackReason = "manual_toggle" | "webgl_unavailable" | "webgl_context_lost" | null;

export interface PresentationControllerState {
  visualState: VisualPresentationState;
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
}

export interface UsePresentationControllerOptions {
  book: EventBookV1;
  reducedMotion: boolean;
  soundEnabled: boolean;
  soundVolume: number;
}

const PREPARE_MS = 80;
const REVEAL_MS = 140;

export function usePresentationController({
  book,
  reducedMotion,
  soundEnabled,
  soundVolume,
}: UsePresentationControllerOptions) {
  const validation = useMemo(() => validateEventBookV1(book), [book]);

  const [state, setState] = useState<PresentationControllerState>(() => ({
    visualState: validation.valid ? "IDLE" : "ERROR",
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
  }));

  const [trackedBookId, setTrackedBookId] = useState(book.book_id);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedProgressRef = useRef(0);
  const soundEnabledRef = useRef(soundEnabled);
  const soundVolumeRef = useRef(soundVolume);
  const stateRef = useRef(state);
  const soundCueRef = useRef<ReturnType<typeof createNeutralSoundCue> | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    soundVolumeRef.current = soundVolume;
    stateRef.current = state;
  }, [soundEnabled, soundVolume, state]);

  const clearScheduled = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  if (trackedBookId !== book.book_id) {
    setTrackedBookId(book.book_id);
    const check = validateEventBookV1(book);
    setState((prev) => ({
      ...prev,
      visualState: check.valid ? "IDLE" : "ERROR",
      progress: 0,
      activeOpSeq: check.valid ? 0 : -1,
      revealed: false,
      replayCount: 0,
      ariaAnnouncement: "",
      errorMessage: check.valid ? null : check.errors[0] ?? "EventBook inválido.",
      pauseReason: null,
    }));
  }

  useEffect(() => {
    pausedProgressRef.current = 0;
    return () => clearScheduled();
  }, [book.book_id, clearScheduled]);

  const finishPresentation = useCallback(() => {
    clearScheduled();
    pausedProgressRef.current = 1;
    const check = validateEventBookV1(book);
    if (!check.valid) {
      setState((prev) => ({
        ...prev,
        visualState: "ERROR",
        errorMessage: check.errors[0] ?? "Falha de validação.",
        revealed: false,
      }));
      return;
    }
    soundCueRef.current?.playCue("reveal");
    setState((prev) => ({
      ...prev,
      visualState: "COMPLETED",
      progress: 1,
      activeOpSeq: 5,
      revealed: true,
      pauseReason: null,
      ariaAnnouncement: book.ops[2].accessible_text,
    }));
  }, [book, clearScheduled]);

  const runPlayingLoop = useCallback(
    (startRatio: number) => {
      clearScheduled();
      const totalMs = MOTION_DURATION_MS.stagePresentation;
      const initialElapsed = Math.min(1, Math.max(0, startRatio)) * totalMs;
      const startTime = performance.now() - initialElapsed;

      const tick = (now: number) => {
        const ratio = Math.min(1, Math.max(0, (now - startTime) / totalMs));
        pausedProgressRef.current = ratio;
        if (ratio < 1) {
          setState((prev) => ({
            ...prev,
            visualState: "PLAYING",
            progress: ratio,
            activeOpSeq: 1,
            pauseReason: null,
          }));
          rafRef.current = requestAnimationFrame(tick);
          return;
        }
        rafRef.current = null;
        setState((prev) => ({
          ...prev,
          visualState: "REVEALING",
          progress: 1,
          activeOpSeq: 3,
          revealed: true,
          pauseReason: null,
        }));
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          finishPresentation();
        }, REVEAL_MS);
      };

      setState((prev) => ({
        ...prev,
        visualState: "PLAYING",
        progress: startRatio,
        activeOpSeq: 1,
        pauseReason: null,
      }));
      rafRef.current = requestAnimationFrame(tick);
    },
    [clearScheduled, finishPresentation],
  );

  const runFromBeginning = useCallback(
    (isReplay: boolean) => {
      const check = validateEventBookV1(book);
      if (!check.valid) {
        clearScheduled();
        setState((prev) => ({
          ...prev,
          visualState: "ERROR",
          errorMessage: check.errors[0] ?? "EventBook inválido.",
          activeOpSeq: -1,
          revealed: false,
        }));
        return;
      }

      clearScheduled();
      pausedProgressRef.current = 0;
      soundCueRef.current?.playCue("start");

      if (reducedMotion) {
        soundCueRef.current?.playCue("reveal");
        pausedProgressRef.current = 1;
        setState((prev) => ({
          ...prev,
          visualState: "COMPLETED",
          progress: 1,
          activeOpSeq: 5,
          revealed: true,
          pauseReason: null,
          errorMessage: null,
          replayCount: isReplay ? prev.replayCount + 1 : prev.replayCount,
          ariaAnnouncement: book.ops[2].accessible_text,
        }));
        return;
      }

      setState((prev) => ({
        ...prev,
        visualState: "PREPARING",
        progress: 0,
        activeOpSeq: 0,
        revealed: false,
        pauseReason: null,
        errorMessage: null,
        ariaAnnouncement: "",
        replayCount: isReplay ? prev.replayCount + 1 : prev.replayCount,
      }));

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        runPlayingLoop(0);
      }, PREPARE_MS);
    },
    [book, clearScheduled, reducedMotion, runPlayingLoop],
  );

  const start = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s !== "IDLE" && s !== "COMPLETED" && s !== "CANCELLED") return;
    runFromBeginning(false);
  }, [runFromBeginning]);

  const replay = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s !== "COMPLETED" && s !== "CANCELLED") return;
    runFromBeginning(true);
  }, [runFromBeginning]);

  const pause = useCallback(() => {
    if (stateRef.current.visualState !== "PLAYING") return;
    clearScheduled();
    setState((prev) => ({ ...prev, visualState: "PAUSED", pauseReason: "user" }));
  }, [clearScheduled]);

  const resume = useCallback(() => {
    if (stateRef.current.visualState !== "PAUSED") return;
    if (reducedMotion) {
      finishPresentation();
      return;
    }
    runPlayingLoop(pausedProgressRef.current);
  }, [finishPresentation, reducedMotion, runPlayingLoop]);

  const skip = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s !== "PREPARING" && s !== "PLAYING" && s !== "REVEALING" && s !== "PAUSED") return;
    finishPresentation();
  }, [finishPresentation]);

  const cancel = useCallback(() => {
    const s = stateRef.current.visualState;
    if (s === "REVEALING") {
      finishPresentation();
      return;
    }
    if (s !== "PREPARING" && s !== "PLAYING" && s !== "PAUSED") return;
    clearScheduled();
    pausedProgressRef.current = 0;
    setState((prev) => ({
      ...prev,
      visualState: "CANCELLED",
      progress: 0,
      activeOpSeq: 0,
      revealed: false,
      pauseReason: null,
      ariaAnnouncement: "Apresentação cancelada pelo usuário. Nenhum dado matemático foi alterado.",
    }));
  }, [clearScheduled, finishPresentation]);

  const reset = useCallback(() => {
    clearScheduled();
    pausedProgressRef.current = 0;
    const check = validateEventBookV1(book);
    setState((prev) => ({
      ...prev,
      visualState: check.valid ? "IDLE" : "ERROR",
      progress: 0,
      activeOpSeq: check.valid ? 0 : -1,
      revealed: false,
      pauseReason: null,
      ariaAnnouncement: "",
      errorMessage: check.valid ? null : check.errors[0] ?? "EventBook inválido.",
    }));
  }, [book, clearScheduled]);

  const previewState = useCallback(
    (target: VisualPresentationState) => {
      clearScheduled();
      const seqMap: Record<VisualPresentationState, number> = {
        IDLE: 0,
        PREPARING: 0,
        PLAYING: 1,
        REVEALING: 3,
        COMPLETED: 5,
        PAUSED: 1,
        CANCELLED: 0,
        ERROR: -1,
      };
      const prog = target === "COMPLETED" || target === "REVEALING" ? 1 : target === "PLAYING" || target === "PAUSED" ? 0.52 : 0;
      pausedProgressRef.current = prog;
      setState((prev) => ({
        ...prev,
        visualState: target,
        progress: prog,
        activeOpSeq: seqMap[target],
        revealed: target === "REVEALING" || target === "COMPLETED",
        pauseReason: target === "PAUSED" ? "user" : null,
        errorMessage: target === "ERROR" ? "Falha simulada de payload ou renderizador (fail-closed)." : null,
        ariaAnnouncement: target === "COMPLETED" ? book.ops[2].accessible_text : "",
      }));
    },
    [book, clearScheduled],
  );

  const setFallback = useCallback((active: boolean, reason: FallbackReason = "manual_toggle") => {
    setState((prev) => ({
      ...prev,
      fallbackActive: active,
      fallbackReason: active ? reason : null,
    }));
  }, []);

  const simulateInvalidPayload = useCallback(() => {
    clearScheduled();
    const broken = { ...book, real_money_enabled: true };
    const check = validateEventBookV1(broken);
    setState((prev) => ({
      ...prev,
      visualState: "ERROR",
      activeOpSeq: -1,
      revealed: false,
      errorMessage: check.errors[0] ?? "Payload rejeitado.",
    }));
  }, [book, clearScheduled]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const cue = createNeutralSoundCue(
      () => soundEnabledRef.current,
      () => soundVolumeRef.current,
    );
    soundCueRef.current = cue;
    window.__czActivePresentationResources = (window.__czActivePresentationResources ?? 0) + 1;

    const handleVisibility = () => {
      if (document.hidden && stateRef.current.visualState === "PLAYING") {
        clearScheduled();
        setState((prev) => ({ ...prev, visualState: "PAUSED", pauseReason: "tab_hidden" }));
      }
    };
    const handleViewportChange = () => {
      setState((prev) => ({ ...prev, viewportEpoch: prev.viewportEpoch + 1 }));
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);

    return () => {
      clearScheduled();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
      cue.dispose();
      soundCueRef.current = null;
      window.__czActivePresentationResources = Math.max(
        0,
        (window.__czActivePresentationResources ?? 1) - 1,
      );
    };
  }, [clearScheduled]);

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
  };
}
