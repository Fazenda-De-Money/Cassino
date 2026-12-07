"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createGameAudioEngine, type GameAudioEngine } from "@/lib/presentation/game-audio-engine";

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useDemoPreferences() {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [fallbackActive, setFallbackActive] = useState(false);
  const systemReduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
  const [reducedOverride, setReducedOverride] = useState<boolean | null>(null);
  const reducedMotion = reducedOverride ?? systemReduced;

  const soundEnabledRef = useRef(soundEnabled);
  const audioRef = useRef<GameAudioEngine | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    if (!soundEnabled) {
      audioRef.current?.stopContinuous();
      audioRef.current?.stopBackgroundMusic();
    }
  }, [soundEnabled]);

  useEffect(() => {
    const engine = createGameAudioEngine(() => soundEnabledRef.current, () => 0.5);
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  const playCue = useCallback((kind: "start" | "reveal") => {
    if (kind === "start") audioRef.current?.playUiClick("bet");
    else audioRef.current?.playWinFanfare(2, "arcade");
  }, []);

  const getAudio = useCallback(() => audioRef.current, []);

  return {
    soundEnabled,
    toggleSound: () => setSoundEnabled((prev) => !prev),
    reducedMotion,
    toggleReducedMotion: () => setReducedOverride(!reducedMotion),
    fallbackActive,
    toggleFallback: () => setFallbackActive((prev) => !prev),
    playCue,
    getAudio,
  };
}
