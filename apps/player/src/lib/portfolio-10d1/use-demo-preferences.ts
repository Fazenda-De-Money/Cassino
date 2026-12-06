"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createNeutralSoundCue, type SoundCueController } from "@/lib/presentation/sound-cue";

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
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);
  const systemReduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
  const [reducedOverride, setReducedOverride] = useState<boolean | null>(null);
  const reducedMotion = reducedOverride ?? systemReduced;

  const soundEnabledRef = useRef(soundEnabled);
  const soundRef = useRef<SoundCueController | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundRef.current = createNeutralSoundCue(() => soundEnabledRef.current, () => 0.3);
    return () => {
      soundRef.current?.dispose();
      soundRef.current = null;
    };
  }, []);

  const playCue = useCallback((kind: "start" | "reveal") => {
    soundRef.current?.playCue(kind);
  }, []);

  return {
    soundEnabled,
    toggleSound: () => setSoundEnabled((prev) => !prev),
    reducedMotion,
    toggleReducedMotion: () => setReducedOverride(!reducedMotion),
    fallbackActive,
    toggleFallback: () => setFallbackActive((prev) => !prev),
    playCue,
  };
}
