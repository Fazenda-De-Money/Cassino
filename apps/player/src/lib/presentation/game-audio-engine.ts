import type { PresentationModelId } from "./event-book-types";

export type FestivalAudioTheme = "obsidian_festival" | "lunar_rabbit_festival";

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
  startGoldenForgeMusic: (durationMs: number, theme?: FestivalAudioTheme) => void;
  playWinFanfare: (multiplierRatio: number, style?: "slots" | "arcade" | "table", theme?: FestivalAudioTheme) => void;
  startBackgroundMusic: (theme?: FestivalAudioTheme) => void;
  stopBackgroundMusic: () => void;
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
  let bgmActive = false;
  let bgmTimer: number | null = null;
  let bgmDuckTimer: number | null = null;
  let bgmBus: GainNode | null = null;
  let bgmScheduledNodes: AudioScheduledSourceNode[] = [];
  let bgmBarIndex = 0;
  let activeBgmTheme: FestivalAudioTheme = "obsidian_festival";
  let realBuffers: Partial<Record<"cheer" | "fireworks", AudioBuffer>> = {};
  let samplesLoadStarted = false;
  let activeSampleSources: AudioBufferSourceNode[] = [];

  const REAL_SAMPLE_URLS = {
    cheer: "/audio/crowd-cheer-applause.mp3",
    fireworks: "/audio/fireworks-real.mp3",
  } as const;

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

  const preloadRealSamples = (audio: AudioContext) => {
    if (samplesLoadStarted) return;
    if (typeof fetch !== "function" || typeof audio.decodeAudioData !== "function") return;
    samplesLoadStarted = true;
    (Object.entries(REAL_SAMPLE_URLS) as [keyof typeof REAL_SAMPLE_URLS, string][]).forEach(([key, url]) => {
      void fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? audio.decodeAudioData(arr.slice(0)) : null))
        .then((decoded) => {
          if (decoded) {
            realBuffers[key] = decoded;
          }
        })
        .catch(() => {
          // Mantém fallback sintetizado silencioso caso fetch/decode falhe
        });
    });
  };

  const playRealSample = (
    audio: AudioContext,
    key: "cheer" | "fireworks",
    delaySec: number,
    gainLevel: number,
    durationLimitSec?: number,
  ): boolean => {
    const buffer = realBuffers[key];
    if (!buffer) return false;
    try {
      const t0 = audio.currentTime + Math.max(0, delaySec);
      const src = audio.createBufferSource();
      src.buffer = buffer;
      const gain = audio.createGain();
      const targetDur = durationLimitSec ? Math.min(buffer.duration, durationLimitSec) : buffer.duration;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.01, gainLevel), t0 + 0.025);
      if (targetDur > 0.35) {
        gain.gain.setValueAtTime(Math.max(0.01, gainLevel), t0 + targetDur - 0.28);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + targetDur);
      }
      src.connect(gain);
      gain.connect(ensureMasterBus(audio));
      src.start(t0);
      src.stop(t0 + targetDur + 0.03);
      if (activeSampleSources.length > 16) {
        activeSampleSources = activeSampleSources.slice(-8);
      }
      activeSampleSources.push(src);
      return true;
    } catch {
      return false;
    }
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
      realBuffers = {};
      samplesLoadStarted = false;
    }
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    preloadRealSamples(ctx);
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

  const playNoiseOnNode = (
    audio: AudioContext,
    dest: AudioNode,
    centerHz: number,
    q: number,
    durSec: number,
    level: number,
    delaySec = 0,
    trackList?: AudioScheduledSourceNode[],
  ) => {
    const buf = ensureNoiseBuffer(audio);
    if (!buf) return;
    const t0 = audio.currentTime + delaySec;
    const src = audio.createBufferSource();
    src.buffer = buf;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(Math.max(0.0005, level), t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
    if (typeof audio.createBiquadFilter === "function") {
      const filter = audio.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(centerHz, t0);
      filter.Q.setValueAtTime(q, t0);
      src.connect(filter);
      filter.connect(gain);
    } else {
      src.connect(gain);
    }
    gain.connect(dest);
    src.start(t0);
    src.stop(t0 + durSec + 0.015);
    if (trackList) trackList.push(src);
  };

  const playFilteredClick = (
    audio: AudioContext,
    centerHz: number,
    q: number,
    durSec: number,
    level: number,
    delaySec = 0,
  ) => {
    playNoiseOnNode(audio, ensureMasterBus(audio), centerHz, q, durSec, level, delaySec);
  };

  const playFilteredTone = (
    audio: AudioContext,
    freqStart: number,
    freqEnd: number,
    delaySec: number,
    durSec: number,
    type: OscillatorType,
    level: number,
    lowpassHz?: number,
    dest: AudioNode = ensureMasterBus(audio),
    trackList?: AudioScheduledSourceNode[],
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
    if (lowpassHz && typeof audio.createBiquadFilter === "function") {
      const lp = audio.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(lowpassHz, t0);
      osc.connect(lp);
      lp.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t0 + durSec + 0.02);
    if (trackList) trackList.push(osc);
  };

  const duckBgm = (targetLevel: number, holdSec: number) => {
    if (!bgmActive || !bgmBus || !ctx) return;
    if (bgmDuckTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(bgmDuckTimer);
      bgmDuckTimer = null;
    }
    try {
      const now = ctx.currentTime;
      bgmBus.gain.cancelScheduledValues(now);
      bgmBus.gain.setTargetAtTime(Math.max(0.05, targetLevel), now, 0.04);
      if (typeof window !== "undefined") {
        bgmDuckTimer = window.setTimeout(() => {
          bgmDuckTimer = null;
          if (bgmActive && bgmBus && ctx && ctx.state === "running") {
            try {
              bgmBus.gain.setTargetAtTime(1, ctx.currentTime, 0.18);
            } catch {
              // Ignora caso nó tenha fechado
            }
          }
        }, Math.round(holdSec * 1000));
      }
    } catch {
      // Ignora caso nó já tenha fechado
    }
  };

  const scheduleBgmBar = (audio: AudioContext) => {
    if (!bgmActive || !bgmBus || !getEnabled()) return;
    if (bgmScheduledNodes.length > 96) {
      bgmScheduledNodes = bgmScheduledNodes.slice(-48);
    }
    const g = baseGain();
    const barIsB = bgmBarIndex % 2 === 1;
    bgmBarIndex += 1;
    const isRabbit = activeBgmTheme === "lunar_rabbit_festival";

    // Coelho Lunar (~134 BPM, Fá maior pentatônica) vs Touro (~128 BPM, Ré maior pentatônica)
    const stepSec = isRabbit ? 0.1119 : 0.1171875;
    const scale = isRabbit
      ? ([698.46, 783.99, 880, 1046.5, 1174.66, 1396.91, 1567.98] as const)
      : ([587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51] as const);
    const phraseA = isRabbit
      ? ([0, 2, 3, -1, 5, 4, 3, 2, 1, 3, 4, -1, 6, 5, 3, -1] as const)
      : ([0, -1, 2, 3, 4, -1, 3, 2, 1, 2, 3, -1, 5, 4, 3, -1] as const);
    const phraseB = isRabbit
      ? ([4, 5, 6, -1, 5, 3, 4, 2, 3, 4, 5, -1, 3, 2, 0, -1] as const)
      : ([3, -1, 4, 5, 6, -1, 5, 4, 3, 2, 4, -1, 2, 1, 0, -1] as const);
    const melody = barIsB ? phraseB : phraseA;
    const bassSteps = isRabbit
      ? barIsB
        ? ([
            [0, 174.61],
            [4, 196.0],
            [8, 146.83],
            [12, 130.81],
          ] as const)
        : ([
            [0, 174.61],
            [4, 130.81],
            [8, 146.83],
            [12, 174.61],
          ] as const)
      : barIsB
        ? ([
            [0, 146.83],
            [4, 164.81],
            [8, 123.47],
            [12, 110.0],
          ] as const)
        : ([
            [0, 146.83],
            [4, 110.0],
            [8, 123.47],
            [12, 146.83],
          ] as const);

    for (let s = 0; s < 16; s += 1) {
      const delay = s * stepSec;
      const noteIdx: number = melody[s] ?? -1;
      const hz = noteIdx >= 0 ? scale[noteIdx] : undefined;
      if (hz !== undefined) {
        playFilteredTone(audio, hz, hz * 1.003, delay, 0.17, "triangle", g * 0.22, 3200, bgmBus, bgmScheduledNodes);
        if (s % 4 === 0) {
          playFilteredTone(audio, hz * 2, hz * 2, delay, 0.08, "sine", g * 0.09, undefined, bgmBus, bgmScheduledNodes);
        }
      }
      // Percussão alegre estilo festival oriental (taiko nos tempos + woodblock + shaker sutil)
      if (s % 4 === 0) {
        playFilteredTone(audio, 112, 46, delay, 0.11, "sine", g * 0.24, undefined, bgmBus, bgmScheduledNodes);
      } else if (s % 4 === 2) {
        playFilteredTone(audio, 740, 620, delay, 0.045, "triangle", g * 0.12, undefined, bgmBus, bgmScheduledNodes);
      }
      if (s % 2 === 1) {
        playNoiseOnNode(audio, bgmBus, 5800, 3.6, 0.022, g * 0.08, delay, bgmScheduledNodes);
      }
    }

    for (const [step, bassHz] of bassSteps) {
      const delay = step * stepSec;
      playFilteredTone(audio, bassHz, bassHz, delay, 0.28, "sine", g * 0.2, undefined, bgmBus, bgmScheduledNodes);
      playFilteredTone(audio, bassHz * 2, bassHz * 2, delay, 0.14, "triangle", g * 0.08, 900, bgmBus, bgmScheduledNodes);
    }
  };

  const stopBackgroundMusicInternal = () => {
    bgmActive = false;
    bgmBarIndex = 0;
    if (typeof window !== "undefined") {
      if (bgmTimer !== null) {
        window.clearInterval(bgmTimer);
        bgmTimer = null;
      }
      if (bgmDuckTimer !== null) {
        window.clearTimeout(bgmDuckTimer);
        bgmDuckTimer = null;
      }
    }
    if (bgmBus && ctx) {
      try {
        const now = ctx.currentTime;
        bgmBus.gain.cancelScheduledValues(now);
        bgmBus.gain.setValueAtTime(Math.max(0.0001, bgmBus.gain.value || 0.05), now);
        bgmBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      } catch {
        // Ignora
      }
    }
    for (const node of bgmScheduledNodes) {
      try {
        node.stop((ctx?.currentTime ?? 0) + 0.06);
      } catch {
        // Ignora caso nó já tenha encerrado
      }
    }
    bgmScheduledNodes = [];
    bgmBus = null;
  };

  const playApplauseBurst = (
    audio: AudioContext,
    delaySec: number,
    durSec: number,
    clapCount: number,
    intensity: number,
    lcgSeed: number,
  ) => {
    let seed = lcgSeed >>> 0;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    const bus = ensureMasterBus(audio);
    for (let i = 0; i < clapCount; i += 1) {
      const progress = i / Math.max(1, clapCount - 1);
      // Envelope sobe rápido no início dos aplausos e dissolve no final
      const env = progress < 0.2 ? 0.55 + progress * 2.25 : 1 - (progress - 0.2) * 0.72;
      const tOffset = delaySec + progress * durSec + (nextRand() - 0.5) * 0.045;
      const hz = 1050 + nextRand() * 1300;
      const q = 1.4 + nextRand() * 1.2;
      const clapDur = 0.028 + nextRand() * 0.02;
      playNoiseOnNode(audio, bus, hz, q, clapDur, intensity * Math.max(0.18, env), Math.max(0, tOffset));
    }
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
    for (const src of activeSampleSources) {
      try {
        src.stop((ctx?.currentTime ?? 0) + 0.03);
      } catch {
        // Ignora caso sample já tenha encerrado
      }
    }
    activeSampleSources = [];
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

    startGoldenForgeMusic(durationMs, theme = "obsidian_festival") {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const isRabbit = theme === "lunar_rabbit_festival";
      const durSec = Math.max(0.8, Math.min(5, durationMs / 1000));
      duckBgm(0.18, durSec + 0.15);
      const now = audio.currentTime;

      const bus = audio.createGain();
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.exponentialRampToValueAtTime(1, now + 0.035);
      bus.gain.setValueAtTime(1, now + Math.max(0.1, durSec - 0.14));
      bus.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
      bus.connect(ensureMasterBus(audio));
      masterMusicGain = bus;

      // Ignição explosiva logo no segundo 0
      playTone(audio, isRabbit ? 146.83 : 125, isRabbit ? 42 : 36, 0, 0.34, "sawtooth", g * 0.95);
      playTone(audio, isRabbit ? 110 : 96, 34, 0, 0.38, "sine", g * 1.1);
      playFilteredClick(audio, isRabbit ? 840 : 680, 0.9, 0.28, g * 1.15, 0);
      playTone(audio, isRabbit ? 261.63 : 220, isRabbit ? 1046.5 : 880, 0.02, 0.26, "triangle", g * 0.72);

      const scale = isRabbit
        ? ([698.46, 783.99, 880, 1046.5, 1174.66, 1396.91, 1567.98, 1760] as const)
        : ([587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98] as const);
      const pattern = isRabbit
        ? ([0, 2, 3, 5, 6, 4, 5, 7, 5, 6, 7, 7] as const)
        : ([0, 2, 3, 5, 4, 6, 5, 7, 4, 5, 6, 7] as const);
      const stepSec = isRabbit ? 0.108 : 0.115;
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

    playWinFanfare(multiplierRatio, style = "arcade", theme = "obsidian_festival") {
      stopContinuous();
      const audio = ensureContext();
      if (!audio) return;
      const g = baseGain();
      const isGoodWin = multiplierRatio >= 2;
      const isMega = multiplierRatio >= 5;
      const isRabbit = theme === "lunar_rabbit_festival";
      duckBgm(0.15, isMega ? 3.5 : isGoodWin ? 2.8 : 2.1);

      // 1. Abertura explosiva: sub-bass boom + cymbal shimmer + acorde de metais filtrado
      playTone(audio, 138, 36, 0, 0.34, "sine", g * 1.12);
      playFilteredClick(audio, 4800, 1.4, 0.36, g * 0.78, 0);
      playFilteredClick(audio, 920, 1.1, 0.24, g * 1.0, 0);
      const brassChord = isRabbit
        ? ([698.46, 880, 1046.5] as const)
        : ([523.25, 659.25, 783.99] as const);
      brassChord.forEach((hz) => {
        playFilteredTone(audio, hz, hz * 1.004, 0.01, 0.28, "sawtooth", g * 0.34, 2200);
      });

      // 2. Música celebratória animada (Fá maior brilhante para Coelho / Dó-Ré para Touro)
      const phrase1 = isRabbit
        ? [698.46, 880, 1046.5, 1396.91, 1567.98, 1760.0, 2093.0]
        : style === "slots"
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
          : [587.33, 739.99, 880, 1174.66, 1479.98];
      phrase1.forEach((hz, idx) => {
        const dt = 0.04 + idx * 0.068;
        playTone(audio, hz, hz * 1.005, dt, 0.24, "triangle", g * 0.85);
        playTone(audio, hz * 1.5, hz * 1.505, dt, 0.13, "sine", g * 0.28);
        if (idx % 2 === 0) {
          playTone(audio, isRabbit ? 174.61 : 130.81, 65, dt, 0.12, "sine", g * 0.48);
        }
      });

      if (isGoodWin) {
        const phrase2 = isRabbit
          ? ([880, 1046.5, 1396.91, 1567.98, 1760.0, 2093.0] as const)
          : ([783.99, 987.77, 1174.66, 1567.98, 1760.0, 2093.0] as const);
        phrase2.forEach((hz, idx) => {
          const dt = 0.62 + idx * 0.095;
          playFilteredTone(audio, hz, hz * 1.006, dt, 0.28, "triangle", g * 0.82, 3800);
          playTone(audio, hz * 2, hz * 2.004, dt, 0.12, "sine", g * 0.26);
          if (idx % 2 === 0) {
            playTone(audio, 146.83, 62, dt, 0.13, "sine", g * 0.5);
          }
        });
      }

      // Acorde final triunfal + sinos de jackpot no fechamento da contagem
      const resolveAt = isGoodWin ? 1.32 : 0.72;
      const jackpotBells = [1046.5, 1318.51, 1567.98, 2093.0, 2637.02, 3135.96] as const;
      jackpotBells.forEach((hz, idx) => {
        playTone(audio, hz, hz * 1.003, resolveAt + idx * 0.03, 0.42, "sine", g * 0.4);
      });

      // 3. Aplausos reais da plateia comemorando ("hurray" + palmas) com fallback limpo
      const playedRealCheer = playRealSample(
        audio,
        "cheer",
        0.08,
        g * (isMega ? 1.38 : isGoodWin ? 1.24 : 0.92),
        isGoodWin ? 3.4 : 2.3,
      );
      if (!playedRealCheer) {
        const clapCount = isMega ? 72 : isGoodWin ? 54 : 28;
        const applauseDur = isGoodWin ? 2.75 : 1.55;
        playApplauseBurst(audio, 0.12, applauseDur, clapCount, g * (isGoodWin ? 0.42 : 0.3), 0x9e3779b9);
        if (isGoodWin) {
          playFilteredClick(audio, 880, 1.1, 0.36, g * 0.48, 0.22);
          playFilteredClick(audio, 1120, 1.3, 0.38, g * 0.44, 0.72);
        }
      }

      // 4. Chuva de moedas metálicas douradas equilibrada abaixo dos aplausos e fogos
      const coinCount = isMega ? 16 : isGoodWin ? 12 : 8;
      for (let c = 0; c < coinCount; c += 1) {
        const dt = 0.1 + c * (isGoodWin ? 0.065 : 0.055);
        playTone(audio, 2240 + (c % 5) * 240, 2520, dt, 0.07, "sine", g * 0.32);
        playTone(audio, 3360 + (c % 3) * 260, 3180, dt + 0.01, 0.045, "sine", g * 0.16);
      }

      // 5. Fogos de artifício reais (sem assobio agudo sintético "piu piu")
      const playedRealFireworks = playRealSample(
        audio,
        "fireworks",
        0,
        g * (isMega ? 1.32 : isGoodWin ? 1.2 : 0.96),
        isGoodWin ? 3.2 : 2.1,
      );
      if (!playedRealFireworks) {
        const burstMarks = isGoodWin ? [0.06, 0.45, 0.92, 1.48] : [0.06, 0.52, 1.04];
        burstMarks.forEach((dt, idx) => {
          playTone(audio, 96 + idx * 6, 28, dt, 0.22, "sine", g * 0.85);
          playFilteredClick(audio, 680 + idx * 90, 0.9, 0.28, g * 0.78, dt + 0.01);
          playFilteredClick(audio, 2400 + idx * 140, 2.2, 0.09, g * 0.34, dt + 0.08);
        });
      }
    },

    startBackgroundMusic(theme = "obsidian_festival") {
      const audio = ensureContext();
      if (!audio) return;
      preloadRealSamples(audio);
      if (bgmActive && bgmBus && activeBgmTheme === theme) {
        try {
          bgmBus.gain.setTargetAtTime(1, audio.currentTime, 0.1);
        } catch {
          // Ignora
        }
        return;
      }
      if (bgmActive && activeBgmTheme !== theme) {
        stopBackgroundMusicInternal();
      }
      activeBgmTheme = theme;
      bgmActive = true;
      bgmBarIndex = 0;
      const bus = audio.createGain();
      bus.gain.setValueAtTime(0.0001, audio.currentTime);
      bus.gain.exponentialRampToValueAtTime(1, audio.currentTime + 0.25);
      bus.connect(ensureMasterBus(audio));
      bgmBus = bus;

      scheduleBgmBar(audio);
      const barMs = theme === "lunar_rabbit_festival" ? 1791 : 1875;
      if (typeof window !== "undefined") {
        bgmTimer = window.setInterval(() => {
          if (bgmActive && ctx && getEnabled()) {
            scheduleBgmBar(ctx);
          }
        }, barMs);
      }
    },

    stopBackgroundMusic: stopBackgroundMusicInternal,

    dispose() {
      stopContinuous();
      stopBackgroundMusicInternal();
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
      ctx = null;
      noiseBuffer = null;
      masterBus = null;
      masterCtx = null;
      realBuffers = {};
      samplesLoadStarted = false;
    },
  };
}
