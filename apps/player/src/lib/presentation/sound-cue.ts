/**
 * Áudio sutil opt-in via Web Audio API (desligado por padrão, sem fanfarra).
 * Nunca obrigatório para compreensão do resultado (audio_required = false).
 */

export interface SoundCueController {
  playCue: (kind: "start" | "reveal") => void;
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

  return {
    playCue(kind) {
      if (!getEnabled()) return;
      const audio = ensureContext();
      if (!audio) return;
      const gainLevel = Math.min(0.25, Math.max(0.02, getVolume() * 0.25));
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const now = audio.currentTime;
      osc.type = "sine";
      // Tom neutro discreto equivalente para qualquer desfecho
      osc.frequency.setValueAtTime(kind === "start" ? 440 : 520, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    },
    dispose() {
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
      ctx = null;
    },
  };
}
