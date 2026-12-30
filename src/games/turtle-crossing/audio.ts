/** Pool Crossing's sounds: splashes and hops made on the spot, plus the house's own recordings (see CREDITS.md). */
type Clip = 'bark' | 'crunch' | 'pop' | 'win' | 'squeak';
const CLIPS: Record<Clip, [start: number, length: number, volume: number]> = { bark: [1.0, 0.4, 0.7], crunch: [1.05, 0.6, 0.7], pop: [0.25, 0.16, 0.4], win: [0, 3.2, 0.5], squeak: [0, 0.38, 0.45] };

export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private clips: Partial<Record<Clip, AudioBuffer>> = {};
  muted = false;

  /** Browsers only allow sound after a touch, so call this from one. */
  unlock() {
    if (this.muted) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      const ctx = new AC();
      this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 0.7; this.out.connect(ctx.destination);
      for (const k of Object.keys(CLIPS) as Clip[])
        fetch(`assets/sounds/${k}.mp3`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).then((b) => { this.clips[k] = b; }).catch(() => { /* the made-up sounds still play */ });
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  setMuted(m: boolean) { this.muted = m; if (m) this.rest(); else this.unlock(); }
  rest() { if (this.ctx?.state === 'running') void this.ctx.suspend(); }
  close() { void this.ctx?.close().catch(() => {}); this.ctx = null; this.clips = {}; }

  private ready() { return !this.muted && this.ctx !== null && this.out !== null; }
  private clip(k: Clip, at = 0, rate = 1) {
    const b = this.clips[k];
    if (!this.ready() || !b) return;
    const [from, len, vol] = CLIPS[k], s = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.out!); s.start(this.ctx!.currentTime + at, from, len);
  }
  private tone(f0: number, f1: number, dur: number, vol: number, at = 0, type: OscillatorType = 'sine') {
    if (!this.ready()) return;
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out!); o.start(t); o.stop(t + dur + 0.02);
  }
  private splash(at: number, dur: number, vol: number) {
    if (!this.ready()) return;
    const c = this.ctx!, t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out!); s.start(t);
  }
  hop() { this.tone(240, 560, 0.14, 0.16, 0, 'triangle'); }
  off() { this.tone(480, 240, 0.13, 0.12, 0, 'triangle'); }
  no() { this.tone(190, 150, 0.12, 0.16, 0, 'square'); }
  row(strokes: number) { for (let i = 0; i < strokes; i++) this.splash(0.05 + i * 0.36, 0.3, 0.26); }
  land() { this.clip('pop'); this.tone(330, 660, 0.16, 0.12, 0.05, 'triangle'); }
  chase() { this.clip('bark', 0.05); this.clip('bark', 0.55, 1.1); this.clip('squeak', 1.1); for (let i = 0; i < 6; i++) this.tone(300 + (i % 2) * 160, 420 + (i % 2) * 160, 0.12, 0.09, 0.4 + i * 0.2, 'triangle'); }
  munch() { this.clip('crunch', 0.45); this.clip('crunch', 1.05, 0.92); this.tone(170, 85, 0.35, 0.22, 2.05, 'sawtooth'); }
  win() { this.clip('win'); [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f * 1.005, 0.34, 0.16, i * 0.12, 'triangle')); }
}
