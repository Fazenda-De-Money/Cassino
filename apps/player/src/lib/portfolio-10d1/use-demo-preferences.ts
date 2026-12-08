"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createGameAudioEngine, type GameAudioEngine } from "@/lib/presentation/game-audio-engine";
import { useUiStore } from "@/stores/ui-store";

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
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled);
  const masterVolume = useUiStore((s) => s.masterVolume);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useUiStore((s) => s.setGraphicsQuality);
  const storeReduced = useUiStore((s) => s.prefersReducedMotionOverride);
  const setStoreReduced = useUiStore((s) => s.setReducedMotionOverride);
  const systemReduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
  const [localFallback, setLocalFallback] = useState(false);

  const reducedMotion = storeReduced || systemReduced;
  const fallbackActive = localFallback || graphicsQuality === "eco";

  const soundEnabledRef = useRef(soundEnabled);
  const volumeRef = useRef(masterVolume);
  const audioRef = useRef<GameAudioEngine | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    if (!soundEnabled) {
      audioRef.current?.stopContinuous();
      audioRef.current?.stopBackgroundMusic();
    }
  }, [soundEnabled]);

  useEffect(() => {
    volumeRef.current = masterVolume;
  }, [masterVolume]);

  useEffect(() => {
    const engine = createGameAudioEngine(() => soundEnabledRef.current, () => volumeRef.current);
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
    toggleSound: () => setSoundEnabled(!soundEnabled),
    reducedMotion,
    toggleReducedMotion: () => setStoreReduced(!reducedMotion),
    fallbackActive,
    toggleFallback: () => {
      const next = !fallbackActive;
      setLocalFallback(next);
      setGraphicsQuality(next ? "eco" : "high");
    },
    playCue,
    getAudio,
  };
}
