"use client";

export type JadeAudioCategory =
  | "ambient"
  | "movement"
  | "interface"
  | "transition"
  | "character"
  | "cinematic";

/**
 * Sintetizador Web Audio 100% autoral da Lebre de Jade.
 * Zero áudio proprietário extraído, zero autoplay e respeito estrito a mute/volume.
 */
export const JadeAudioSynth = (() => {
  let ctx: AudioContext | null = null;
  let volumeLevel = 0.45;

  function ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      ctx ??= new AudioCtor();
      if (ctx.state === "suspended") void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function scheduleTone(
    audioCtx: AudioContext,
    freqHz: number,
    delaySec: number,
    durSec: number,
    peak: number,
    type: OscillatorType = "triangle",
  ) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const t0 = audioCtx.currentTime + delaySec;
    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * volumeLevel), t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + durSec + 0.02);
  }

  return {
    getVolume(): number {
      return volumeLevel;
    },
    setVolume(next: number): void {
      volumeLevel = Math.max(0, Math.min(1, next));
    },
    playCategory(category: JadeAudioCategory, enabled: boolean): void {
      if (!enabled || volumeLevel <= 0.01) return;
      const audioCtx = ensureCtx();
      if (!audioCtx) return;
      try {
        switch (category) {
          case "ambient":
            scheduleTone(audioCtx, 220, 0, 0.45, 0.04, "sine");
            scheduleTone(audioCtx, 329.63, 0.08, 0.45, 0.03, "sine");
            break;
          case "movement":
            scheduleTone(audioCtx, 392, 0, 0.1, 0.08, "triangle");
            scheduleTone(audioCtx, 440, 0.06, 0.1, 0.06, "triangle");
            break;
          case "interface":
            scheduleTone(audioCtx, 587.33, 0, 0.07, 0.06, "sine");
            break;
          case "transition":
            scheduleTone(audioCtx, 440, 0, 0.14, 0.07, "triangle");
            scheduleTone(audioCtx, 659.25, 0.07, 0.18, 0.07, "triangle");
            break;
          case "character":
            scheduleTone(audioCtx, 523.25, 0, 0.09, 0.07, "sine");
            scheduleTone(audioCtx, 659.25, 0.05, 0.12, 0.07, "sine");
            break;
          case "cinematic":
            // Arpejo pentatônico constante sincronizado à sequência 14D.5.1
            [392.0, 440.0, 523.25, 587.33, 783.99].forEach((freq, idx) => {
              scheduleTone(audioCtx, freq, idx * 0.14, 0.42, 0.08, "triangle");
            });
            break;
        }
      } catch {
        // Headless sem saída de áudio ignora com segurança.
      }
    },
  };
})();
