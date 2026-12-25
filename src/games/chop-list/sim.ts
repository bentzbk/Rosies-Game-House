/**
 * The rules, with no drawing. Three rounds, each with its own job:
 *  1. meet the list: every item flies up, a shop section at a time, slowly. Dropped ones come round once more.
 *  2. rush: bursts to cut in one swipe. Anything dropped so far comes first.
 *  3. from memory: list items mixed with things that aren't on it. Cut only what you need.
 * Nothing ends a game early, so every item is always shown. Sizes are CSS pixels.
 */
import { SECTION_ORDER, decoysFor, seeded, shuffle, type Item } from './list';

export type Round = 0 | 1 | 2;
export interface Flyer {
  key: number; item: Item; decoy: boolean; round: Round;
  /** Seconds since it left the bag (negative: still waiting). */
  t: number; dur: number;
  /** Where it starts and lands across the board, and how far below the highest spot it turns back (all 0 to 1). */
  x0: number; x1: number; peak: number;
  /** Widest its label may be without touching the ones beside it. */
  room: number;
  spin: number; cut: boolean;
}
export type SimEvent =
  | { type: 'round'; round: Round }
  | { type: 'launch'; f: Flyer }
  | { type: 'cut'; f: Flyer; x: number; y: number; angle: number; combo: number; points: number }
  | { type: 'wrong'; f: Flyer; x: number; y: number; angle: number }
  | { type: 'drop'; f: Flyer }
  | { type: 'combo'; n: number; x: number; y: number; points: number }
  | { type: 'done' };

export const INTRO = 2.4;
const AIR = [3.1, 2.6, 2.9];
const POINTS = [10, 15, 20];
const WRONG = 15;
const RUSH_MAX = 12, MEMORY_MAX = 10;
/** Height kept clear for the score at the top. */
export const TOP = 54;

interface Wave { items: { item: Item; decoy: boolean }[]; gap: number; stagger: number }

export class Sim {
  round: Round = 0;
  phase: 'intro' | 'play' | 'done' = 'intro';
  score = 0;
  flyers: Flyer[] = [];
  /** How each item's latest throw went. Missing until it has come down or been cut. */
  readonly last = new Map<number, boolean>();
  readonly shown = new Set<number>();
  wrong = 0;
  bestCombo = 0;
  thrown = 0; planned = 0;
  events: SimEvent[] = [];
  private clock = INTRO;
  private waves: Wave[] = [];
  private again = new Set<number>();
  private key = 0;
  private readonly rnd: () => number;
  private swipe: { n: number; x: number; y: number } | null = null;

  constructor(readonly items: Item[], public w: number, public h: number, seed = 1) {
    this.rnd = seeded(seed);
    this.startRound(0);
  }

  resize(w: number, h: number) { this.w = w; this.h = h; }
  /** How many can fly side by side with their names readable. */
  get lanes() { return Math.max(2, Math.min(4, Math.floor(this.w / 185))); }
  /** Diameter of a drawing. */
  get size() { return Math.max(84, Math.min(150, Math.min(this.w / 3.2, this.h / 4.2))); }

  pos(f: Flyer): { x: number; y: number; scale: number } {
    const u = Math.max(0, Math.min(1, f.t / f.dur)), arc = 4 * u * (1 - u);
    const from = this.h + this.size * 0.8;
    const high = TOP + this.size * 0.56, top = high + Math.max(0, this.h - high - this.size) * f.peak;
    // out of the bag, then quickly over to its own lane, where it can be read
    const go = 1 - (1 - Math.min(1, u / 0.42)) ** 2;
    return { x: (f.x0 + (f.x1 - f.x0) * go) * this.w, y: from - (from - top) * arc, scale: 0.72 + 0.36 * arc };
  }

  private startRound(round: Round) {
    this.round = round; this.phase = 'intro'; this.clock = INTRO; this.again.clear(); this.thrown = 0;
    const real = (item: Item) => ({ item, decoy: false });
    if (round === 0) {
      const sections = shuffle([...SECTION_ORDER], this.rnd);
      const order = sections.flatMap((s) => shuffle(this.items.filter((i) => i.section === s), this.rnd));
      this.waves = chunk(order.map(real), this.items.length <= 4 ? 1 : 2).map((items) => ({ items, gap: 0.5, stagger: 0.55 }));
    } else {
      // dropped ones first, then the rest by chance
      const rest = shuffle([...this.items], this.rnd).sort((a, b) => Number(this.last.get(a.id) ?? false) - Number(this.last.get(b.id) ?? false));
      if (round === 1) {
        let pick = rest.slice(0, RUSH_MAX);
        if (pick.length < 5) pick = [...pick, ...shuffle([...pick], this.rnd)];
        this.waves = chunk(pick.map(real), this.h < 500 ? this.lanes : this.lanes + 1).map((items) => ({ items, gap: 0.7, stagger: 0.24 }));
      } else {
        const pick = rest.slice(0, MEMORY_MAX);
        const decoys = decoysFor(this.items, Math.max(4, Math.min(8, Math.round(pick.length * 0.7))), this.rnd).map((item) => ({ item, decoy: true }));
        this.waves = chunk(shuffle([...pick.map(real), ...decoys], this.rnd), 2).map((items) => ({ items, gap: 0.5, stagger: 0.5 }));
      }
    }
    this.planned = this.waves.reduce((n, w) => n + w.items.length, 0);
    this.events.push({ type: 'round', round });
  }

  private launch(wave: Wave) {
    const lanes = Math.max(wave.items.length, Math.min(this.lanes, 2));
    const slots = shuffle(Array.from({ length: lanes }, (_, i) => i), this.rnd);
    const room = Math.min(210, this.w / Math.max(lanes, this.lanes) - 8);
    // keep the names on screen and off each other
    const edge = Math.min(0.5, (Math.max(this.size, room) / 2 + 5) / this.w);
    wave.items.forEach(({ item, decoy }, i) => {
      const at = lanes === 1 ? 0.5 : edge + (1 - 2 * edge) * (slots[i] / (lanes - 1));
      const drift = (this.rnd() - 0.5) * 0.02;
      const x = (v: number) => Math.max(edge, Math.min(1 - edge, v));
      this.flyers.push({
        key: ++this.key, item, decoy, round: this.round, t: -i * wave.stagger - 0.001, dur: AIR[this.round], x0: 0.5 + ((at - 0.5) * 50) / this.w, x1: x(at + drift), room,
        // neighbours peak at different heights
        peak: 0.03 + (slots[i] % 2) * 0.24 + this.rnd() * 0.05, spin: (this.rnd() - 0.5) * 1.6, cut: false,
      });
      this.thrown++;
    });
    this.clock = wave.items.length * wave.stagger + AIR[this.round] * (this.items.length > 16 ? 0.42 : 0.62) + wave.gap;
  }

  step(dt: number) {
    if (this.phase === 'done') return;
    this.clock -= dt;
    if (this.phase === 'intro') {
      if (this.clock > 0) return;
      this.phase = 'play'; this.clock = 0;
    }
    for (const f of this.flyers) {
      const before = f.t;
      f.t += dt;
      if (before < 0 && f.t >= 0) { if (!f.decoy) this.shown.add(f.item.id); this.events.push({ type: 'launch', f }); }
      if (f.t >= f.dur && !f.cut) {
        if (!f.decoy) {
          this.last.set(f.item.id, false);
          if (f.round === 0 && !this.again.has(f.item.id)) {
            this.again.add(f.item.id); this.planned++;
            const tail = this.waves[this.waves.length - 1];
            if (tail && tail.items.length < 2 && tail.items[0].item.id !== f.item.id) tail.items.push({ item: f.item, decoy: false });
            else this.waves.push({ items: [{ item: f.item, decoy: false }], gap: 0.5, stagger: 0.55 });
          }
        }
        this.events.push({ type: 'drop', f });
      }
    }
    this.flyers = this.flyers.filter((f) => !f.cut && f.t < f.dur);
    if (this.waves.length && (this.clock <= 0 || !this.flyers.length)) this.launch(this.waves.shift()!);
    else if (!this.waves.length && !this.flyers.length) {
      if (this.round < 2) this.startRound((this.round + 1) as Round);
      else { this.phase = 'done'; this.events.push({ type: 'done' }); }
    }
  }

  /** One stretch of a swipe, from (ax, ay) to (bx, by). */
  slash(ax: number, ay: number, bx: number, by: number) {
    const angle = Math.atan2(by - ay, bx - ax);
    for (const f of this.flyers) {
      if (f.cut || f.t < 0) continue;
      const p = this.pos(f);
      if (p.y > this.h || segDist(p.x, p.y, ax, ay, bx, by) > this.size * 0.46 * p.scale) continue;
      f.cut = true;
      if (f.decoy) {
        this.wrong++; this.score = Math.max(0, this.score - WRONG);
        this.events.push({ type: 'wrong', f, x: p.x, y: p.y, angle });
        continue;
      }
      this.last.set(f.item.id, true);
      this.swipe = { n: (this.swipe?.n ?? 0) + 1, x: p.x, y: p.y };
      this.score += POINTS[f.round];
      this.events.push({ type: 'cut', f, x: p.x, y: p.y, angle, combo: this.swipe.n, points: POINTS[f.round] });
    }
  }
  /** The finger lifted or stopped: pays out for cutting several in one go. */
  endSwipe() {
    const s = this.swipe;
    this.swipe = null;
    if (!s || s.n < 2) return;
    const points = s.n * 5;
    this.bestCombo = Math.max(this.bestCombo, s.n);
    this.score += points;
    this.events.push({ type: 'combo', n: s.n, x: s.x, y: s.y, points });
  }

  /** What to look at again: whatever got away the last time it flew. */
  get missed() { return this.items.filter((i) => !this.last.get(i.id)); }
  get got() { return this.items.filter((i) => this.last.get(i.id)); }
}

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
}
