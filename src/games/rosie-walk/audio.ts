/** Tiny Web Audio synth for Rosie's Big Walk (no sound files). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;

  /** Call from a user gesture. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }
  suspend(): void {
    void this.ctx?.suspend();
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number, delay = 0): void {
    const ctx = this.ctx;
    if (this.muted || !ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private hiss(freq: number, q: number, dur: number, vol: number, to?: number, delay = 0): void {
    const ctx = this.ctx;
    if (this.muted || !ctx || !this.noise) return;
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  private n = 0;
  private lastDot = 0;
  /** Biscuits in a row climb a little scale. */
  biscuit(): void {
    const now = performance.now();
    this.n = now - this.lastDot < 900 ? Math.min(this.n + 1, 11) : 0;
    this.lastDot = now;
    this.tone(523 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][this.n] / 12), 0.09, 0.1, 'triangle');
  }
  tempt(): void {
    this.tone(880, 0.08, 0.14, 'square', 1100);
    this.tone(880, 0.08, 0.14, 'square', 1100, 0.11);
  }
  good(streak: number): void {
    const b = 600 + Math.min(streak, 6) * 60;
    this.tone(b, 0.1, 0.16, 'triangle');
    this.tone(b * 1.5, 0.16, 0.16, 'triangle', undefined, 0.08);
  }
  bad(): void {
    this.tone(220, 0.25, 0.2, 'sawtooth', 110);
  }
  munch(): void {
    for (let i = 0; i < 3; i++) this.hiss(900, 2, 0.09, 0.4, 400, i * 0.12);
    this.tone(160, 0.4, 0.18, 'sawtooth', 80, 0.35);
  }
  bark(pitch = 1): void {
    for (const d of [0, 0.15]) {
      this.hiss(420 * pitch, 1.5, 0.11, 0.5, 260 * pitch, d);
      this.tone(260 * pitch, 0.11, 0.26, 'sawtooth', 150 * pitch, d);
    }
  }
  woof(pitch = 1): void {
    this.hiss(420 * pitch, 1.5, 0.1, 0.45, 260 * pitch);
    this.tone(260 * pitch, 0.1, 0.24, 'sawtooth', 160 * pitch);
  }
  cry(): void {
    for (let i = 0; i < 3; i++) this.tone(700, 0.3, 0.1, 'triangle', 480, 0.35 + i * 0.35);
  }
  dig(): void {
    for (let i = 0; i < 4; i++) this.hiss(500, 1, 0.1, 0.16, 250, i * 0.13);
  }
  treasure(): void {
    [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.18, 0.14, 'triangle', undefined, i * 0.07));
  }
  friend(): void {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 0.12, 'sine', undefined, i * 0.09));
  }
  bell(): void {
    this.tone(1900, 0.25, 0.1, 'sine');
    this.tone(1900, 0.25, 0.1, 'sine', undefined, 0.14);
  }
  bump(): void {
    this.hiss(300, 1, 0.25, 0.5, 120);
    this.tone(120, 0.3, 0.3, 'triangle', 60);
  }
  hop(): void {
    this.tone(300, 0.14, 0.14, 'sine', 620);
  }
  hit(): void {
    this.tone(180, 0.12, 0.28, 'triangle', 90);
    this.tone(780, 0.16, 0.14, 'triangle', 1200, 0.05);
  }
  tele(): void {
    this.tone(330, 0.16, 0.1, 'square', 440);
  }
  ring(): void {
    this.tone(500, 0.35, 0.14, 'sawtooth', 240);
  }
  open(): void {
    this.tone(990, 0.12, 0.12, 'sine', 1320);
  }
  clear(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.24, 0.15, 'triangle', undefined, i * 0.11));
  }
  over(): void {
    [392, 370, 349, 262].forEach((f, i) => this.tone(f, 0.35, 0.15, 'triangle', f * 0.97, i * 0.2));
  }
  tick(): void {
    this.tone(1000, 0.04, 0.08, 'square');
  }
}