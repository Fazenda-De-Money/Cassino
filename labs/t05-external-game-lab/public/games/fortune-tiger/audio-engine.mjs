export class TigerAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled && !this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq, dur, type = 'triangle', gain = 0.08, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playSpinStart() { [392, 523.25, 659.25].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.06, i * 0.05)); }
  playReelStop(col) { this.tone(180 + col * 42, 0.09, 'sine', 0.09); }
  playStickyLock() { this.tone(880, 0.22, 'sine', 0.07); this.tone(1318.5, 0.2, 'triangle', 0.05, 0.04); }
  playFeatureGong() { this.tone(146.8, 0.7, 'sawtooth', 0.08); this.tone(293.6, 0.65, 'triangle', 0.07); }
  playWin(isX10) {
    const notes = isX10 ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99];
    notes.forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.08, i * 0.07));
  }
}
