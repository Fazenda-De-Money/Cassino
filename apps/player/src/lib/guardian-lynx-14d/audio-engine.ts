"use client";

export type LynxAudioCueId =
  | "ambience_loop"
  | "ui_click"
  | "cloth_move"
  | "character_gesture"
  | "scene_enter"
  | "scene_exit";

const STORAGE_MUTED_KEY = "esmeralda.lynx.audio.muted";
const STORAGE_VOLUME_KEY = "esmeralda.lynx.audio.volume";

export function readStoredAudioPrefs(): { muted: boolean; volume: number } {
  if (typeof window === "undefined") return { muted: false, volume: 0.65 };
  try {
    const muted = window.localStorage.getItem(STORAGE_MUTED_KEY) === "1";
    const rawStr = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    const rawVol = rawStr === null ? Number.NaN : Number(rawStr);
    const volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 0.65;
    return { muted, volume };
  } catch {
    return { muted: false, volume: 0.65 };
  }
}

export function writeStoredAudioPrefs(muted: boolean, volume: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_MUTED_KEY, muted ? "1" : "0");
    window.localStorage.setItem(STORAGE_VOLUME_KEY, String(Math.max(0, Math.min(1, volume))));
  } catch {
    // Armazenamento indisponível
  }
}

export class LynxAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buffers = new Map<LynxAudioCueId, AudioBuffer>();
  private loading = new Map<LynxAudioCueId, Promise<AudioBuffer | null>>();
  private activeSources = new Set<AudioBufferSourceNode>();
  private ambienceSource: AudioBufferSourceNode | null = null;
  private muted: boolean;
  private volume: number;
  private disposed = false;

  constructor(initial?: { muted?: boolean; volume?: number }) {
    const stored = readStoredAudioPrefs();
    this.muted = initial?.muted ?? stored.muted;
    this.volume = initial?.volume ?? stored.volume;
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === "undefined") return null;
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (typeof Ctor !== "function") return null;
    const ctx = new Ctor();
    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.volume;
    gain.connect(ctx.destination);
    this.ctx = ctx;
    this.masterGain = gain;
    return ctx;
  }

  private async loadCueBuffer(cue: LynxAudioCueId): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(cue);
    if (cached) return cached;
    const inflight = this.loading.get(cue);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const task = (async () => {
      for (const ext of ["ogg", "mp3"]) {
        try {
          const res = await fetch(`/art/games/guardian-lynx/audio/${cue}.${ext}`);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          if (this.disposed) return null;
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(cue, decoded);
          return decoded;
        } catch {
          // Tenta próximo formato
        }
      }
      return null;
    })();

    this.loading.set(cue, task);
    return task;
  }

  public unlockAndPlayCue(cue: LynxAudioCueId): void {
    if (this.disposed || this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    void this.loadCueBuffer(cue).then((buf) => {
      if (!buf || this.disposed || this.muted || !this.masterGain || !this.ctx) return;
      if (cue === "ambience_loop") {
        this.startAmbienceLoop(buf);
        return;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.masterGain);
      this.activeSources.add(src);
      src.onended = () => {
        this.activeSources.delete(src);
      };
      src.start();
    });
  }

  private startAmbienceLoop(buf: AudioBuffer): void {
    if (!this.ctx || !this.masterGain || this.ambienceSource || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const ambGain = this.ctx.createGain();
    ambGain.gain.value = 0.35;
    src.connect(ambGain);
    ambGain.connect(this.masterGain);
    src.start();
    this.ambienceSource = src;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    writeStoredAudioPrefs(this.muted, this.volume);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    if (muted) {
      this.cancelAll();
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    writeStoredAudioPrefs(this.muted, this.volume);
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public cancelAll(): void {
    if (this.ambienceSource) {
      try {
        this.ambienceSource.stop();
        this.ambienceSource.disconnect();
      } catch {
        // Já parado
      }
      this.ambienceSource = null;
    }
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Já parado
      }
    }
    this.activeSources.clear();
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelAll();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.buffers.clear();
    this.loading.clear();
  }
}
