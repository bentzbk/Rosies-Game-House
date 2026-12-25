/** Small synth noises, plus Rosie's bark for a wrong cut. Nothing plays until the first touch. */
import { load, save } from '../../shared/storage';
import { meta } from './meta';

export class Sfx {
  muted = load<boolean>(meta.id, 'muted', false);
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bark: AudioBuffer | null = null;
  private last: Record<string, number> = {};

  unlock() {
    if (this.muted || typeof window === 'undefined') return;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      const ctx = this.ctx = new AC();
      this.out = ctx.createGain(); this.out.gain.value = 0.6; this.out.connect(ctx.destination);
      fetch('assets/sounds/bark.mp3').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((a) => ctx.decodeAudioData(a)).then((b) => { this.bark = b; }).catch(() => { /* the synth noise plays instead */ });
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  toggle() { this.muted = !this.muted; save(meta.id, 'muted', this.muted); if (this.muted) void this.ctx?.suspend(); else this.unlock(); return this.muted; }
  close() { void this.ctx?.close().catch(() => {}); this.ctx = null; }

  private gate(key: string, gap: number) {
    if (this.muted || !this.ctx || !this.out) return false;
    const n = this.ctx.currentTime;
    if (n - (this.last[key] ?? -9) < gap) return false;
    this.last[key] = n;
    return true;
  }
  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out!); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, vol: number, f0: number, f1: number, q: number, type: BiquadFilterType) {
    const c = this.ctx!, t = c.currentTime, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out!); s.start(t);
  }
  toss() { if (this.gate('toss', 0.08)) this.tone(170, 380, 0.16, 0.12, 'triangle'); }
  /** Chop on the board; the note climbs as more go in one swipe. */
  cut(combo: number) {
    if (!this.gate('cut', 0.03)) return;
    this.noise(0.1, 0.5, 3200, 700, 1.2, 'bandpass'); this.tone(150, 60, 0.09, 0.45, 'sine', 0.02);
    const f = 520 * 2 ** (Math.min(7, combo) / 6); this.tone(f, f, 0.13, 0.12, 'triangle', 0.03);
  }
  swish() { if (this.gate('swish', 0.22)) this.noise(0.14, 0.12, 900, 3000, 1.6, 'bandpass'); }
  combo(n: number) { if (this.gate('combo', 0.2)) for (let i = 0; i < Math.min(5, n + 1); i++) this.tone(523 * 2 ** (i / 4), 523 * 2 ** (i / 4), 0.14, 0.13, 'triangle', i * 0.07); }
  drop() { if (this.gate('drop', 0.15)) this.tone(300, 120, 0.24, 0.14, 'triangle'); }
  wrong() {
    if (!this.gate('wrong', 0.3)) return;
    if (this.bark) { const s = this.ctx!.createBufferSource(), g = this.ctx!.createGain(); s.buffer = this.bark; g.gain.value = 1.1; s.connect(g); g.connect(this.out!); s.start(0, 1.0, 0.4); }
    else this.tone(200, 90, 0.3, 0.3, 'square');
  }
  round() { if (this.gate('round', 0.3)) { this.tone(440, 440, 0.1, 0.12, 'triangle'); this.tone(660, 660, 0.18, 0.12, 'triangle', 0.11); } }
  done(all: boolean) { if (this.gate('done', 0.3)) (all ? [523, 659, 784, 1047] : [523, 659, 784]).forEach((f, i) => this.tone(f, f, 0.24, 0.16, 'triangle', i * 0.13)); }
}
