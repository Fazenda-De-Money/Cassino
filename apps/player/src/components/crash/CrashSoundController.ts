/**
 * Controlador de áudio WebAudio para o NobreBet Crash/Aviador.
 * 100% sintetizado localmente (zero dependências externas, compatível com CSP estrita).
 */
export class CrashSoundController {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stopEngine();
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) this.ctx = new Ctx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playTakeoff() {
    const ctx = this.getCtx();
    if (!ctx) return;
    this.stopEngine();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.35);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    this.engineOsc = osc;
    this.engineGain = gain;
  }

  updatePitch(multiplierRatio: number) {
    if (!this.ctx || !this.engineOsc || this.muted) return;
    const clamped = Math.max(1, Math.min(20, multiplierRatio));
    const targetFreq = 190 + Math.log2(clamped) * 145;
    try {
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
    } catch {
      // ignora se contexto fechado
    }
  }

  stopEngine() {
    if (this.engineGain && this.ctx) {
      try {
        this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      } catch {
        // noop
      }
    }
    if (this.engineOsc) {
      try {
        this.engineOsc.stop(this.ctx ? this.ctx.currentTime + 0.06 : 0);
      } catch {
        // noop
      }
      this.engineOsc = null;
      this.engineGain = null;
    }
  }

  playCashout(x100: number) {
    this.stopEngine();
    const ctx = this.getCtx();
    if (!ctx) return;
    const notes =
      x100 >= 500
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : x100 >= 250
          ? [523.25, 659.25, 783.99, 1046.5]
          : [880, 1318.5];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  playCrash() {
    this.stopEngine();
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.32);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }
}
