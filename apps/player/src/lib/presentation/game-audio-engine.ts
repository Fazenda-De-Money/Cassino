import type { PresentationModelId } from "./event-book-types";

export interface RoundProgressAudioContext {
  limboTargetRatio?: number;
  limboCurrentRatio?: number;
}

export interface GameAudioEngine {
  playUiClick: (kind?: "chip" | "select" | "bet") => void;
  onRoundStart: (modelId: PresentationModelId) => void;
  onRoundProgress: (
    modelId: PresentationModelId,
    progress: number,
    context?: RoundProgressAudioContext,
  ) => void;
  onRoundReveal: (modelId: PresentationModelId, won: boolean, multiplierRatio: number) => void;
  playMinesGem: (streak: number) => void;
  playMinesBoom: () => void;
  playCrashStart: () => void;
  updateCrashPitch: (multiplierRatio: number) => void;
  playCrashBoom: () => void;
  playCashout: (bigWin: boolean) => void;
  playWheelTick: (speedNorm: number) => void;
  startGoldenForgeMusic: (durationMs: number) => void;
  playWinFanfare: (multiplierRatio: number, style?: "slots" | "arcade" | "table") => void;
  stopContinuous: () => void;
  dispose: () => void;
}

const PLINKO_PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51] as const;

/**
 * Motor Web Audio API sintetizado por jogo (zero assets externos, zero Math.random(),
 * compatível com CSP estrita e opt-out via controle de áudio).
 */
export function createGameAudioEngine(
  getEnabled: () => boolean,
  getVolume: () => number,
): GameAudioEngine {
  let ctx: AudioContext | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let limboOsc: OscillatorNode | null = null;
  let limboSubOsc: OscillatorNode | null = null;
  let limboGain: GainNode | null = null;
  let masterMusicGain: GainNode | null = null;
  let scheduledMusicNodes: AudioScheduledSourceNode[] = [];
  let masterBus: AudioNode | null = null;
  let masterCtx: AudioContext | null = null;

  let slotLastTickStep = -1;
  let slotLockedReels = [false, false, false];
  let rouletteLastFretIdx = -1;
  let plinkoLastPeg = -1;
  let diceLastBounce = -1;
  let coinLastPulse = -1;
  let coinLanded = false;
  let limboCrossedTarget = false;

  const resetProgressTrackers = () => {
    slotLastTickStep = -1;
    slotLockedReels = [false, false, false];
    rouletteLastFretIdx = -1;
    plinkoLastPeg = -1;
    diceLastBounce = -1;
    coinLastPulse = -1;
    coinLanded = false;
    limboCrossedTarget = false;
  };

  const ensureContext = (): AudioContext | null => {
    if (!getEnabled() || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioCtx();
      noiseBuffer = null;
      masterBus = null;
      masterCtx = null;
    }
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const ensureMasterBus = (audio: AudioContext): AudioNode => {
    if (masterBus && masterCtx === audio) return masterBus;
    if (typeof audio.createDynamicsCompressor === "function") {
      const comp = audio.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, audio.currentTime);
      comp.knee.setValueAtTime(12, audio.currentTime);
      comp.ratio.setValueAtTime(6, audio.currentTime);
      comp.attack.setValueAtTime(0.004, audio.currentTime);
      comp.release.setValueAtTime(0.14, audio.currentTime);
      comp.connect(audio.destination);
      masterBus = comp;
      masterCtx = audio;
      return comp;
    }
    return audio.destination;
  };

  const baseGain = (): number => Math.min(0.58, Math.max(0.04, getVolume() * 0.52));

  const ensureNoiseBuffer = (audio: AudioContext): AudioBuffer | null => {
    if (noiseBuffer && noiseBuffer.sampleRate === audio.sampleRate) return noiseBuffer;
    const len = Math.max(1, Math.floor(audio.sampleRate * 0.38));
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    // Ruído branco determinístico via LCG (sem Math.random para atender gate CSP)
    let seed = 0x5f3759df;
    for (let i = 0; i < len; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  };

  const playTone = (
    audio: AudioContext,
    freqStart: number,
    freqEnd: number,
    delaySec: number,
    durSec: number,
    type: OscillatorType,
    level: number,
  ) => {
    const t0 = audio.currentTime + delaySec;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + durSec);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level), t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
    osc.connect(gain);
    gain.connect(ensureMasterBus(audio));
    osc.start(t0);
    osc.stop(t0 + durSec + 0.01);
  };

  const playFilteredClick = (
    audio: AudioContext,
    centerHz: number,
    q: number,
    durSec: number,
    level: number,
    delaySec = 0,
  ) => {
    const buf = ensureNoiseBuffer(audio);
    if (!buf) return;
    const t0 = audio.currentTime + delaySec;
    const src = audio.createBufferSource();
    src.buffer = buf;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(centerHz, t0);
    filter.Q.setValueAtTime(q, t0);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, level), t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ensureMasterBus(audio));
    src.start(t0);
    src.stop(t0 + durSec + 0.01);
  };

  const stopContinuous = () => {
    if (limboGain && ctx) {
      try {
        const now = ctx.currentTime;
        limboGain.gain.cancelScheduledValues(now);
        limboGain.gain.setValueAtTime(Math.max(0.0001, limboGain.gain.value || 0.01), now);
        limboGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      } catch {
        // Ignora caso nó já finalizado
      }
    }
    if (limboOsc) {
      try {
        limboOsc.stop((ctx?.currentTime ?? 0) + 0.05);
      } catch {
        // Ignora
      }
      limboOsc = null;
    }
    if (limboSubOsc) {
      try {
        limboSubOsc.stop((ctx?.currentTime ?? 0) + 0.05);
      } catch {
        // Ignora
      }
      limboSubOsc = null;
    }
    limboGain = null;

    if (masterMusicGain && ctx) {
      try {
        const now = ctx.currentTime;
        masterMusicGain.gain.cancelScheduledValues(now);
        masterMusicGain.gain.setValueAtTime(Math.max(0.0001, masterMusicGain.gain.value || 0.05), now);
        masterMusicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      } catch {
        // Ignora
      }
    }
    for (const node of scheduledMusicNodes) {
      try {
        node.stop((ctx?.currentTime ?? 0) + 0.05);
      } catch {
        // Ignora caso nó já tenha parado
      }
    }
    scheduledMusicNodes = [];
    masterMusicGain = null;
  };

  return {
    playUiClick(kind = "select") {
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain() * 0.45;
      if (kind === "chip") {
        playTone(audio, 1320, 1760, 0, 0.045, "sine", g);
        return;
      }
      if (kind === "bet") {
        playTone(audio, 360, 620, 0, 0.08, "triangle", g * 1.25);
        playFilteredClick(audio, 1800, 3, 0.03, g * 0.6);
        return;
      }
      playTone(audio, 720, 900, 0, 0.035, "triangle", g * 0.8);
    },

    onRoundStart(modelId) {
      resetProgressTrackers();
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();

      if (modelId === "slots_3x1") {
        // Alavanca firme + grave encorpado + arranque ascendente dos cilindros
        playFilteredClick(audio, 1050, 2.0, 0.065, g * 1.15);
        playTone(audio, 118, 54, 0, 0.12, "sine", g * 0.9);
        playTone(audio, 180, 440, 0.02, 0.16, "sawtooth", g * 0.5);
        return;
      }

      if (modelId === "roulette_eu") {
        // Bola lançada na pista de madeira
        playFilteredClick(audio, 1900, 4, 0.05, g * 0.85);
        playTone(audio, 280, 420, 0, 0.11, "sine", g * 0.35);
        return;
      }

      if (modelId === "plinko") {
        // Soltura da esfera no topo
        playTone(audio, 980, 660, 0, 0.075, "sine", g * 0.75);
        return;
      }

      if (modelId === "limbo") {
        // Synth contínuo de ascensão (sobe em onRoundProgress)
        const now = audio.currentTime;
        const osc = audio.createOscillator();
        const sub = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "triangle";
        sub.type = "sine";
        osc.frequency.setValueAtTime(210, now);
        sub.frequency.setValueAtTime(105, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(g * 0.42, now + 0.08);
        osc.connect(gain);
        sub.connect(gain);
        gain.connect(audio.destination);
        osc.start(now);
        sub.start(now);
        limboOsc = osc;
        limboSubOsc = sub;
        limboGain = gain;
        return;
      }

      if (modelId === "dice") {
        // Chacoalhar inicial no copo
        playFilteredClick(audio, 1300, 2.6, 0.04, g * 0.85, 0);
        playFilteredClick(audio, 1650, 3.0, 0.04, g * 0.75, 0.06);
        return;
      }

      // coinflip: tinido metálico agudo característico de moeda lançada com o polegar
      playTone(audio, 2780, 2840, 0, 0.24, "sine", g * 0.6);
      playTone(audio, 4320, 4260, 0, 0.18, "sine", g * 0.42);
      playTone(audio, 6180, 6080, 0, 0.13, "sine", g * 0.28);
    },

    onRoundProgress(modelId, progress, context) {
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const p = Math.min(1, Math.max(0, progress));

      if (modelId === "slots_3x1") {
        const stopThresholds = [0.62, 0.8, 0.96] as const;
        const lockChordHz = [261.63, 329.63, 392.0] as const;
        for (let r = 0; r < 3; r += 1) {
          if (!slotLockedReels[r] && p >= stopThresholds[r]!) {
            slotLockedReels[r] = true;
            // Sub-thud pesado + acorde ascendente C-E-G na trava de cada cilindro
            playTone(audio, 132 + r * 14, 48, 0, 0.095, "sine", g * 1.1);
            playTone(audio, lockChordHz[r]!, lockChordHz[r]! * 1.01, 0, 0.1, "triangle", g * 0.85);
            playFilteredClick(audio, 1350 + r * 280, 3.2, 0.045, g * 1.0);
          }
        }
        const activeReels = (p < 0.62 ? 1 : 0) + (p < 0.8 ? 1 : 0) + (p < 0.96 ? 1 : 0);
        if (activeReels > 0) {
          const tickStep = Math.floor(p * 32);
          if (tickStep > slotLastTickStep) {
            slotLastTickStep = tickStep;
            playFilteredClick(audio, 2550, 4.8, 0.018, g * 0.3);
          }
        }
        return;
      }

      if (modelId === "roulette_eu") {
        const eased = 1 - Math.pow(1 - p, 3);
        const fretIdx = Math.floor(eased * 18);
        if (fretIdx > rouletteLastFretIdx && p < 0.96) {
          rouletteLastFretIdx = fretIdx;
          const decayGain = g * (0.48 - eased * 0.22);
          playFilteredClick(audio, 2800 - eased * 900, 6.5, 0.022, Math.max(0.02, decayGain));
        }
        return;
      }

      if (modelId === "plinko") {
        const eased = 1 - Math.pow(1 - p, 3);
        const pegIdx = Math.min(7, Math.floor(eased * 8));
        if (eased >= 0.05 && pegIdx > plinkoLastPeg && p < 0.96) {
          plinkoLastPeg = pegIdx;
          const hz = PLINKO_PENTATONIC_HZ[pegIdx] ?? 783.99;
          playTone(audio, hz, hz * 1.02, 0, 0.07, "sine", g * 0.55);
        }
        return;
      }

      if (modelId === "limbo") {
        const curRatio = context?.limboCurrentRatio ?? p;
        const targetRatio = context?.limboTargetRatio ?? 1;
        if (limboOsc && limboSubOsc) {
          const hz = 210 + curRatio * 740;
          limboOsc.frequency.setTargetAtTime(hz, audio.currentTime, 0.03);
          limboSubOsc.frequency.setTargetAtTime(hz * 0.5, audio.currentTime, 0.03);
        }
        if (!limboCrossedTarget && curRatio >= targetRatio && targetRatio > 0) {
          limboCrossedTarget = true;
          playTone(audio, 1046.5, 1318.51, 0, 0.14, "sine", g * 0.65);
        }
        return;
      }

      if (modelId === "dice") {
        const bounceMarks = [0.22, 0.48, 0.7, 0.86] as const;
        for (let i = 0; i < bounceMarks.length; i += 1) {
          if (i > diceLastBounce && p >= bounceMarks[i]!) {
            diceLastBounce = i;
            const amp = g * (0.95 - i * 0.2);
            playFilteredClick(audio, 750 - i * 90, 2.4, 0.04, amp);
            playTone(audio, 220 - i * 30, 95, 0, 0.05, "triangle", amp * 0.6);
          }
        }
        return;
      }

      // coinflip
      const pulse = Math.floor(p * 4);
      if (pulse > coinLastPulse && p < 0.86) {
        coinLastPulse = pulse;
        playTone(audio, 2900 + pulse * 140, 2700, 0, 0.045, "sine", g * 0.22);
      }
      if (!coinLanded && p >= 0.92) {
        coinLanded = true;
        playFilteredClick(audio, 1400, 3.2, 0.035, g * 0.75);
      }
    },

    onRoundReveal(modelId, won, multiplierRatio) {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();

      if (!won) {
        if (modelId === "limbo") {
          playTone(audio, 260, 110, 0, 0.18, "sawtooth", g * 0.42);
        } else {
          playTone(audio, 310, 210, 0, 0.13, "triangle", g * 0.4);
        }
        return;
      }

      if (modelId === "slots_3x1") {
        // Sinos dourados + cascata rápida de moedas
        const fanfare = [523.25, 659.25, 783.99, 1046.5] as const;
        fanfare.forEach((hz, idx) => {
          playTone(audio, hz, hz, idx * 0.06, 0.2, "triangle", g * 0.85);
        });
        const coinCount = multiplierRatio >= 5 ? 7 : 4;
        for (let c = 0; c < coinCount; c += 1) {
          playTone(audio, 2200 + (c % 3) * 320, 2400, 0.16 + c * 0.055, 0.075, "sine", g * 0.42);
        }
        return;
      }

      if (modelId === "roulette_eu") {
        // Fichas de mesa + acorde quente
        playTone(audio, 1880, 1950, 0, 0.06, "sine", g * 0.55);
        playTone(audio, 2240, 2320, 0.045, 0.06, "sine", g * 0.5);
        playTone(audio, 440, 440, 0.08, 0.22, "triangle", g * 0.75);
        playTone(audio, 659.25, 659.25, 0.12, 0.24, "triangle", g * 0.7);
        return;
      }

      if (modelId === "plinko") {
        const chord = multiplierRatio >= 3 ? [587.33, 880, 1174.66, 1567.98] : [523.25, 659.25, 783.99];
        chord.forEach((hz, idx) => {
          playTone(audio, hz, hz * 1.01, idx * 0.045, 0.22, "sine", g * 0.78);
        });
        return;
      }

      if (modelId === "limbo") {
        playTone(audio, 523.25, 523.25, 0, 0.16, "triangle", g * 0.8);
        playTone(audio, 783.99, 783.99, 0.06, 0.2, "triangle", g * 0.8);
        playTone(audio, 1046.5, 1046.5, 0.12, 0.28, "sine", g * 0.85);
        return;
      }

      // dice / coinflip
      playTone(audio, 587.33, 587.33, 0, 0.12, "triangle", g * 0.75);
      playTone(audio, 880, 880, 0.065, 0.18, "sine", g * 0.8);
      playTone(audio, 1760, 1760, 0.12, 0.09, "sine", g * 0.45);
    },

    stopContinuous,

    playMinesGem(streak) {
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const idx = Math.min(PLINKO_PENTATONIC_HZ.length - 1, Math.max(0, streak - 1));
      const hz = PLINKO_PENTATONIC_HZ[idx] ?? 523.25;
      playTone(audio, hz, hz * 1.04, 0, 0.14, "sine", g * 0.78);
      playTone(audio, hz * 2, hz * 2.02, 0.02, 0.09, "triangle", g * 0.35);
    },

    playMinesBoom() {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      playTone(audio, 145, 38, 0, 0.34, "sawtooth", g * 0.95);
      playFilteredClick(audio, 340, 1.1, 0.28, g * 1.15);
    },

    playCrashStart() {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const sub = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "triangle";
      sub.type = "sine";
      osc.frequency.setValueAtTime(190, now);
      sub.frequency.setValueAtTime(95, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(g * 0.38, now + 0.09);
      osc.connect(gain);
      sub.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      sub.start(now);
      limboOsc = osc;
      limboSubOsc = sub;
      limboGain = gain;
    },

    updateCrashPitch(multiplierRatio) {
      const audio = ensureContext();
      if (!audio || !limboOsc || !limboSubOsc) return;
      const clamped = Math.max(1, Math.min(20, multiplierRatio));
      const hz = 190 + Math.log2(clamped) * 195;
      limboOsc.frequency.setTargetAtTime(hz, audio.currentTime, 0.035);
      limboSubOsc.frequency.setTargetAtTime(hz * 0.5, audio.currentTime, 0.035);
    },

    playCrashBoom() {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      playTone(audio, 165, 42, 0, 0.32, "sawtooth", g * 0.9);
      playFilteredClick(audio, 420, 1.3, 0.24, g * 1.1);
    },

    playCashout(bigWin) {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      playTone(audio, 587.33, 587.33, 0, 0.14, "triangle", g * 0.85);
      playTone(audio, 880, 880, 0.055, 0.18, "sine", g * 0.85);
      playTone(audio, 1174.66, 1174.66, 0.11, 0.24, "sine", g * 0.82);
      if (bigWin) {
        for (let c = 0; c < 6; c += 1) {
          playTone(audio, 2200 + (c % 3) * 340, 2460, 0.14 + c * 0.05, 0.08, "sine", g * 0.44);
        }
      }
    },

    playWheelTick(speedNorm) {
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const amp = Math.max(0.03, g * (0.35 + speedNorm * 0.4));
      playFilteredClick(audio, 1950 + speedNorm * 700, 5.2, 0.022, amp);
    },

    startGoldenForgeMusic(durationMs) {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const durSec = Math.max(0.8, Math.min(5, durationMs / 1000));
      const now = audio.currentTime;

      const bus = audio.createGain();
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.exponentialRampToValueAtTime(1, now + 0.035);
      bus.gain.setValueAtTime(1, now + Math.max(0.1, durSec - 0.14));
      bus.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
      bus.connect(ensureMasterBus(audio));
      masterMusicGain = bus;

      // Ignição explosiva da Forja Dourada logo no segundo 0
      playTone(audio, 125, 36, 0, 0.34, "sawtooth", g * 0.95);
      playTone(audio, 96, 32, 0, 0.38, "sine", g * 1.1);
      playFilteredClick(audio, 680, 0.9, 0.28, g * 1.15, 0);
      playTone(audio, 220, 880, 0.02, 0.26, "triangle", g * 0.72);

      const scale = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98] as const;
      const pattern = [0, 2, 3, 5, 4, 6, 5, 7, 4, 5, 6, 7] as const;
      const stepSec = 0.115;
      const stepCount = Math.floor(durSec / stepSec);

      const scheduleMusicOsc = (
        freqStart: number,
        freqEnd: number,
        delaySec: number,
        noteDur: number,
        type: OscillatorType,
        level: number,
      ) => {
        const t0 = now + delaySec;
        const osc = audio.createOscillator();
        const ng = audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, t0);
        if (freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + noteDur);
        }
        ng.gain.setValueAtTime(0.0001, t0);
        ng.gain.exponentialRampToValueAtTime(Math.max(0.001, level), t0 + 0.008);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + noteDur);
        osc.connect(ng);
        ng.connect(bus);
        osc.start(t0);
        osc.stop(t0 + noteDur + 0.02);
        scheduledMusicNodes.push(osc);
      };

      // Groove rápido em colcheias com riff ascendente, taiko syncopado e brilho metálico
      for (let i = 0; i < stepCount; i += 1) {
        const progress = i / Math.max(1, stepCount - 1);
        const noteIdx = pattern[i % pattern.length]!;
        const hz = scale[noteIdx]! * (progress > 0.68 ? 1.5 : 1);
        const delay = i * stepSec;
        scheduleMusicOsc(hz, hz * 1.006, delay, 0.15, "triangle", g * (0.52 + progress * 0.36));
        scheduleMusicOsc(hz * 0.5, hz * 0.5, delay, 0.14, "sawtooth", g * (0.16 + progress * 0.16));
        if (i % 2 === 0 || progress > 0.55) {
          scheduleMusicOsc(hz * 2, hz * 2.01, delay, 0.09, "sine", g * (0.28 + progress * 0.24));
        }
        if (i % 2 === 0) {
          scheduleMusicOsc(124, 42, delay, 0.11, "sine", g * (0.58 + progress * 0.28));
        } else if (progress > 0.45) {
          playFilteredClick(audio, 4200, 2.2, 0.035, g * 0.38, delay);
        }
      }

      // Acordes quentes evoluindo + riser de tensão antes do clímax
      const chords: readonly (readonly [number, number, number])[] = [
        [293.66, 440, 739.99],
        [329.63, 493.88, 830.61],
        [440, 659.25, 880],
      ];
      const segDur = durSec / chords.length;
      chords.forEach((triad, idx) => {
        const delay = idx * segDur;
        for (const hz of triad) {
          scheduleMusicOsc(hz, hz, delay, segDur + 0.06, "sine", g * 0.22);
        }
      });
      if (durSec > 1.2) {
        const riserStart = durSec * 0.62;
        scheduleMusicOsc(260, 1080, riserStart, durSec - riserStart, "sawtooth", g * 0.24);
      }
    },

    playWinFanfare(multiplierRatio, style = "arcade") {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();

      // Impacto imediato de vitória (sub-bass boom + estalo + acorde de metais)
      playTone(audio, 138, 38, 0, 0.32, "sine", g * 1.12);
      playTone(audio, 165, 52, 0, 0.26, "sawtooth", g * 0.72);
      playFilteredClick(audio, 920, 1.1, 0.24, g * 1.05, 0);
      const chordHits = [523.25, 659.25, 783.99] as const;
      chordHits.forEach((hz) => {
        playTone(audio, hz, hz * 1.004, 0.01, 0.24, "sawtooth", g * 0.34);
      });

      const notes =
        style === "slots"
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
          : [587.33, 739.99, 880, 1174.66, 1479.98];
      notes.forEach((hz, idx) => {
        playTone(audio, hz, hz * 1.006, 0.04 + idx * 0.048, 0.26, "triangle", g * 0.92);
        playTone(audio, hz * 1.5, hz * 1.51, 0.04 + idx * 0.048, 0.14, "sine", g * 0.32);
      });

      // Chuva intensa de moedas metálicas douradas
      const coinCount = multiplierRatio >= 5 ? 14 : 8;
      for (let c = 0; c < coinCount; c += 1) {
        const dt = 0.12 + c * 0.045;
        playTone(audio, 2240 + (c % 5) * 260, 2580, dt, 0.085, "sine", g * 0.52);
        playTone(audio, 3420 + (c % 3) * 310, 3180, dt + 0.01, 0.055, "sine", g * 0.28);
      }

      // Sequência de fogos de artifício: assobio ascendente -> BOOM grave -> crepitação brilhante
      const fireworkTimings =
        multiplierRatio >= 2
          ? [0.06, 0.36, 0.68, 1.02, 1.38, 1.72]
          : [0.06, 0.38, 0.72, 1.08];
      fireworkTimings.forEach((dt, idx) => {
        const whistleAt = Math.max(0, dt - 0.06);
        playTone(audio, 880 + idx * 90, 2150 + idx * 110, whistleAt, 0.11, "sine", g * 0.28);
        playTone(audio, 148 + idx * 8, 36, dt + 0.04, 0.24, "sine", g * 0.95);
        playFilteredClick(audio, 1650 + idx * 240, 1.2, 0.26, g * 0.85, dt + 0.05);
        playFilteredClick(audio, 4600 + idx * 320, 2.1, 0.2, g * 0.62, dt + 0.08);
        playTone(audio, 2900 + idx * 220, 1820, dt + 0.09, 0.14, "sine", g * 0.36);
      });
    },

    dispose() {
      stopContinuous();
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
      ctx = null;
      noiseBuffer = null;
      masterBus = null;
      masterCtx = null;
    },
  };
}
