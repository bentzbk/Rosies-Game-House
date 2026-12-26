/** Slugs sounds: small synth noises, plus house recordings (Ben's "slug", Rosie's bark) shared with other games. */
import { load, save } from '../../shared/storage';

type Clip = 'slug' | 'bark' | 'fart' | 'win' | 'squeak' | 'crunch' | 'pop';
const CLIPS: Record<Clip, { start: number; dur: number; vol: number; rate?: number }> = {
  slug: { start: 0, dur: 1.2, vol: 0.9 },
  bark: { start: 1.0, dur: 0.4, vol: 0.9 },
  fart: { start: 0.1, dur: 0.4, vol: 0.9, rate: 0.9 },
  win: { start: 0, dur: 3.6, vol: 0.6 },
  squeak: { start: 0, dur: 0.38, vol: 0.5 },
  crunch: { start: 1.05, dur: 0.6, vol: 0.7 },
  pop: { start: 0.25, dur: 0.16, vol: 0.4 },
};

export class Sfx {
  muted = load<boolean>('slugs', 'muted', false);
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bufs: Partial<Record<Clip, { b: AudioBuffer; n: number }>> = {};
  private loaded = false;
  private last: Record<string, number> = {};
  private hum: { k: string; o: AudioScheduledSourceNode } | null = null;

  /** Browsers only allow sound after a touch, so call this from one. */
  unlock() {
    if (this.muted || typeof window === 'undefined') return;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) { this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.gain.value = 0.7; this.out.connect(this.ctx.destination); }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.loaded) return;
    this.loaded = true;
    for (const k of Object.keys(CLIPS) as Clip[]) {
      fetch(`assets/sounds/${k}.mp3`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((a) => this.ctx!.decodeAudioData(a)).then((b) => {
        let p = 1e-4; const d = b.getChannelData(0); for (let i = 0; i < d.length; i += 4) p = Math.max(p, Math.abs(d[i]));
        this.bufs[k] = { b, n: Math.min(12, 0.95 / p) };
      }).catch(() => { /* the synth sounds still play */ });
    }
  }
  toggle() { this.muted = !this.muted; save('slugs', 'muted', this.muted); if (this.muted) { this.motor(null); void this.ctx?.suspend(); } else this.unlock(); }
  close() { this.motor(null); void this.ctx?.close().catch(() => {}); this.ctx = null; }

  private gate(key: string, gap: number) {
    if (this.muted || !this.ctx || !this.out) return false;
    const n = this.ctx.currentTime;
    if (n - (this.last[key] ?? -9) < gap) return false;
    this.last[key] = n;
    return true;
  }
  clip(k: Clip, gap = 0.12, rate = 1) {
    const s = this.bufs[k], q = CLIPS[k];
    if (!s || !this.gate(k, gap)) return false;
    const n = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
    n.buffer = s.b; n.playbackRate.value = (q.rate ?? 1) * rate; g.gain.value = q.vol * s.n * 0.6;
    n.connect(g); g.connect(this.out!); n.start(0, q.start, q.dur);
    return true;
  }
  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out!); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = 'lowpass') {
    const c = this.ctx!, t = c.currentTime, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out!); s.start(t);
  }
  boom(size: number) { if (this.gate('boom', 0.04)) { const v = Math.min(1, size / 60); this.noise(0.25 + v * 0.4, 0.35 + v * 0.5, 1400, 80); this.tone(150, 38, 0.3 + v * 0.25, 0.5 * v + 0.1); } }
  toss(pow: number) { if (this.gate('toss', 0.05)) { this.noise(0.22, 0.22, 500, 1800 + pow * 1600, 2, 'bandpass'); this.tone(220, 420 + pow * 300, 0.14, 0.12, 'triangle'); } }
  boing(v = 1) { if (this.gate('boing', 0.07)) this.tone(260, 520, 0.12, 0.14 * v, 'triangle'); }
  splash(big: boolean) { if (this.gate('splash', 0.08)) { this.noise(big ? 0.7 : 0.3, big ? 0.6 : 0.25, 2600, 300); if (big) for (let i = 0; i < 5; i++) this.tone(300 + i * 90, 700 + i * 130, 0.09, 0.1, 'sine', 0.35 + i * 0.09); } }
  squish() { if (this.gate('squish', 0.11)) this.noise(0.07, 0.1, 700 + Math.random() * 500, 240, 5, 'bandpass'); }
  hop() { if (this.gate('hop', 0.1)) this.tone(180, 520, 0.16, 0.2, 'triangle'); }
  stick() { if (this.gate('stick', 0.1)) this.noise(0.09, 0.22, 420, 160, 3, 'bandpass'); }
  salt() { if (this.gate('salt', 0.1)) this.noise(0.4, 0.4, 5200, 3000, 1, 'highpass'); }
  dryer() { if (this.gate('dryer', 0.2)) { this.noise(0.9, 0.5, 900, 1500, 1.4, 'bandpass'); this.tone(210, 240, 0.9, 0.12, 'sawtooth'); } }
  gulp() { if (this.gate('gulp', 0.2)) { this.tone(420, 90, 0.35, 0.3); this.tone(120, 500, 0.25, 0.2, 'sine', 0.38); } }
  click() { if (this.gate('click', 0.03)) this.tone(620, 420, 0.05, 0.12, 'triangle'); }
  tick() { if (this.gate('tick', 0.4)) this.tone(900, 860, 0.05, 0.12, 'square'); }
  yum() { if (!this.clip('crunch') && this.gate('yum', 0.2)) this.tone(500, 900, 0.2, 0.2); if (this.gate('yum2', 0.2)) { this.tone(660, 660, 0.1, 0.12, 'triangle', 0.25); this.tone(880, 880, 0.16, 0.12, 'triangle', 0.35); } }
  turn() { if (this.gate('turn', 0.3)) { this.tone(440, 440, 0.09, 0.12, 'triangle'); this.tone(660, 660, 0.14, 0.12, 'triangle', 0.1); } }
  bell() { if (this.gate('bell', 0.3)) for (const [f, at] of [[880, 0], [698, 0.22]] as const) { this.tone(f, f, 0.45, 0.16, 'sine', at); this.tone(f * 2, f * 2, 0.2, 0.05, 'triangle', at); } }
  wake() { if (this.gate('wake', 0.1)) for (const [i, f] of [620, 780, 980, 1240].entries()) this.tone(f, f * 1.06, 0.08, 0.16, 'square', i * 0.17); }
  /** The running noise of whatever is being driven. */
  motor(k: 'vac' | 'rocket' | null) {
    if (this.hum && this.hum.k !== k) { try { this.hum.o.stop(); } catch { /* already stopped */ } this.hum = null; }
    if (!k || this.hum || !this.gate('motor', 0)) return;
    const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter();
    let o: AudioScheduledSourceNode;
    if (k === 'vac') { const w = c.createOscillator(); w.type = 'sawtooth'; w.frequency.value = 118; o = w; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0.09; }
    else {
      const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0), n = c.createBufferSource();
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = b; n.loop = true; o = n; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.8; g.gain.value = 0.2;
    }
    o.connect(f); f.connect(g); g.connect(this.out!); o.start(); this.hum = { k, o };
  }
}
