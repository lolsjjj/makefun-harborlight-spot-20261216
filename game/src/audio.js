// audio.js — tiny WebAudio synth: find chimes, miss thuds, hint bells.
// No sound files; every note is an oscillator. Mute lives here too.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  tone(freq, start, dur, type = "sine", gain = 0.16) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  find(streak = 1) {
    const base = 660 + Math.min(streak, 7) * 55;
    this.tone(base, 0, 0.22, "sine", 0.18);
    this.tone(base * 1.5, 0.07, 0.3, "sine", 0.15);
  }

  miss() {
    this.tone(130, 0, 0.24, "triangle", 0.22);
    this.tone(92, 0.02, 0.3, "sine", 0.2);
  }

  hint() {
    this.tone(1175, 0, 0.35, "sine", 0.12);
    this.tone(1568, 0.12, 0.4, "sine", 0.1);
  }

  complete() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.13, 0.45, "sine", 0.16));
  }

  fail() {
    [392, 330, 262].forEach((f, i) => this.tone(f, i * 0.17, 0.4, "triangle", 0.16));
  }

  tick() { this.tone(980, 0, 0.07, "square", 0.05); }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
