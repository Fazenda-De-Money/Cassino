"use client";

import { useCallback, useState } from "react";
import { readCsrfToken } from "@/lib/client/api";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import type { EventBookV1 } from "@/lib/presentation/event-book-types";
import {
  usePresentationController,
  type FallbackReason,
  type PresentationControllerState,
} from "@/lib/presentation/use-presentation-controller";
import type { LabDemoRoundResponse, LabSyntheticSessionResponse } from "./fixture-provider";
import type { FortuneDemoSlug } from "./portfolio-registry";

/** TextureManager: gerencia pré-carregamento em memória de texturas autorais (AVIF/WebP/JPG). */
export const TextureManager = (() => {
  const loadedUrls = new Set<string>();

  return {
    preload(urls: readonly string[]): void {
      if (typeof window === "undefined") return;
      for (const url of urls) {
        if (!url || loadedUrls.has(url)) continue;
        loadedUrls.add(url);
        const img = new window.Image();
        img.decoding = "async";
        img.src = url;
      }
    },
    has(url: string): boolean {
      return loadedUrls.has(url);
    },
    clear(): void {
      loadedUrls.clear();
    },
  };
})();

/** AudioController: síntese discreta via Web Audio API, mutada por padrão e zero autoplay. */
export const AudioController = (() => {
  let ctx: AudioContext | null = null;

  function playTone(freqHz: number, durationSec: number, gainPeak: number): void {
    if (typeof window === "undefined") return;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    try {
      ctx ??= new AudioCtor();
      if (ctx.state === "suspended") void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freqHz;
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationSec + 0.02);
    } catch {
      // Ambientes headless sem dispositivo de áudio ignoram com segurança.
    }
  }

  return {
    playCue(kind: "spin" | "complete", enabled: boolean): void {
      if (!enabled) return;
      if (kind === "spin") playTone(392, 0.09, 0.04);
      else playTone(523.25, 0.14, 0.05);
    },
  };
})();

/** SessionController: cliente tipado para sessão e rodadas sintéticas locais. */
export const SessionController = {
  async fetchSession(demo: FortuneDemoSlug): Promise<LabSyntheticSessionResponse> {
    const res = await fetch(`/api/game-lab-13d2/session?demo=${encodeURIComponent(demo)}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as LabSyntheticSessionResponse;
  },

  async executeManualRound(
    demo: FortuneDemoSlug,
    scenarioIndex: number,
    currentCreditsMinor: number,
  ): Promise<LabDemoRoundResponse> {
    const res = await fetch("/api/game-lab-13d2/demo-round", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": readCsrfToken(),
      },
      body: JSON.stringify({
        demo,
        scenario_index: scenarioIndex,
        current_credits_minor: currentCreditsMinor,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as LabDemoRoundResponse;
  },
};

export interface LabAnimationControllerHandle {
  readonly state: PresentationControllerState;
  readonly subscribeProgress: (cb: (progress: number) => void) => () => void;
  readonly start: () => void;
  readonly reset: () => void;
  readonly setFallback: (active: boolean, reason: FallbackReason) => void;
  readonly reportGpuResources: (textures: number, tickers: number) => void;
}

/** AnimationController: ponte canônica para o controlador @core-zero/consumer-lab@0.2.0. */
export function useAnimationController(options: {
  book: EventBookV1;
  reducedMotion: boolean;
  soundEnabled: boolean;
}): LabAnimationControllerHandle {
  const [adapters] = useState(() => createStageAdapterPair("slots_3x1"));
  const controller = usePresentationController({
    book: options.book,
    reducedMotion: options.reducedMotion,
    soundEnabled: options.soundEnabled,
    soundVolume: 0.25,
    adapter: adapters.primary,
    fallbackAdapter: adapters.fallback,
  });

  const reportGpuResources = useCallback(
    (textures: number, tickers: number) => {
      const candidate = adapters.primary as { reportGpuResources?: (t: number, k: number) => void };
      candidate.reportGpuResources?.(textures, tickers);
    },
    [adapters],
  );

  return {
    state: controller.state,
    subscribeProgress: controller.subscribeProgress,
    start: controller.start,
    reset: controller.reset,
    setFallback: controller.setFallback,
    reportGpuResources,
  };
}

export const AnimationController = {
  useSlots: useAnimationController,
};
