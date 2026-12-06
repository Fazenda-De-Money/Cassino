/**
 * Áudio interativo opt-in via Web Audio API (desligado por padrão, audio_required = false).
 */

export type SoundCueKind = "start" | "reveal" | "win" | "loss";

export interface SoundCueController {
  playCue: (kind: SoundCueKind) => void;
  dispose: () => void;
}

export function createNeutralSoundCue(
  getEnabled: () => boolean,
  getVolume: () => number,
): SoundCueController {
  let ctx: AudioContext | null = null;

  const ensureContext = (): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const playTone = (audio: AudioContext, freq: number, delaySec: number, durSec: number, level: number) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const startAt = audio.currentTime + delaySec;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(level, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durSec);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(startAt);
    osc.stop(startAt + durSec + 0.01);
  };

  return {
    playCue(kind) {
      if (!getEnabled()) return;
      const audio = ensureContext();
      if (!audio) return;
      const gainLevel = Math.min(0.28, Math.max(0.02, getVolume() * 0.28));

      if (kind === "win") {
        playTone(audio, 523.25, 0, 0.11, gainLevel);
        playTone(audio, 659.25, 0.075, 0.12, gainLevel);
        playTone(audio, 783.99, 0.15, 0.22, gainLevel * 1.05);
        return;
      }
      if (kind === "loss") {
        playTone(audio, 310, 0, 0.1, gainLevel * 0.75);
        playTone(audio, 235, 0.08, 0.15, gainLevel * 0.65);
        return;
      }
      playTone(audio, kind === "start" ? 440 : 540, 0, 0.09, gainLevel * 0.85);
    },
    dispose() {
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
      ctx = null;
    },
  };
}
