/** Draws one game: where everyone stands, hops, floats and gets into trouble. World units, see art.ts. */
import * as A from './art';
import type { Ctx, Mood } from './art';
import { TIMES, type Game } from './game';
import type { Level } from './levels';
import { SIZE, type Kind, type Place, type Trouble } from './logic';

interface Pt { x: number; y: number }
interface Spot extends Pt { on: 'near' | 'far' | 'stone' | 'float' }
interface Actor { from: Pt; k: number; spot: string; at: Pt }

const DOCK: Record<Place, number> = { near: 384, stone: 312, far: 236 };
const ROWS = { near: { back: 494, front: 562 }, far: { back: 104, front: 160 } };
const HOP = 0.36;
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Everyone keeps the same place on both banks: plants behind, animals in front. */
export function places(lv: Level): { x: number; row: 'back' | 'front' }[] {
  const out: { x: number; row: 'back' | 'front' }[] = [];
  for (const row of ['back', 'front'] as const) {
    const ids = lv.cast.flatMap((k, i) => ((k === 'plant' || k === 'pot') === (row === 'back') ? [i] : [])), gap = 10;
    let x = A.W / 2 - (ids.reduce((n, i) => n + A.WIDTH[lv.cast[i]] + gap, 0) - gap) / 2;
    for (const i of ids) { const w = A.WIDTH[lv.cast[i]]; out[i] = { x: x + w / 2, row }; x += w + gap; }
  }
  return out;
}

export class Scene {
  readonly g: Game;
  private actors: Actor[];
  private slots: { x: number; row: 'back' | 'front' }[];
  /** Which look each rabbit or plant has. */
  private looks: number[];
  private float: Pt;
  private bg: { c: HTMLCanvasElement; key: string } | null = null;
  private wonAt = -1;

  constructor(g: Game) {
    this.g = g;
    this.slots = places(g.lv);
    const n: Partial<Record<Kind, number>> = {};
    this.looks = g.lv.cast.map((k) => (n[k] = (n[k] ?? -1) + 1));
    this.float = { x: g.lv.seats > 1 ? 138 : 128, y: DOCK[g.now.float] };
    this.actors = g.lv.cast.map((_, i) => { const s = this.spot(i); return { from: s, k: 1, spot: this.key(i), at: s }; });
  }

  private riding(i: number) { return this.g.phase === 'paddle' || this.g.phase === 'oops' || this.g.phase === 'lost' ? !!this.g.move?.load.includes(i) : this.g.aboard.includes(i); }
  private key(i: number) { return this.riding(i) ? `float${(this.g.move?.load ?? this.g.aboard).indexOf(i)}` : this.g.now.at[i]; }
  private spot(i: number): Spot {
    const { g } = this, kind = g.lv.cast[i];
    if (this.riding(i)) {
      const seat = A.seatsAt(g.lv.seats).seats, load = g.move?.load ?? g.aboard, n = load.indexOf(i);
      return { on: 'float', x: this.float.x + (SIZE[kind] > 1 ? (seat[0] + seat[seat.length - 1]) / 2 : seat[n]), y: this.float.y + 6 };
    }
    const p = g.now.at[i];
    if (p === 'stone') return { on: 'stone', x: A.STONE.x - 2, y: A.STONE.y + 6 };
    return { on: p, x: this.slots[i].x, y: ROWS[p][this.slots[i].row] };
  }

  /** Which two to show for a danger: the closest pair, and never the rabbit that Rosie is after if another one is hungry too. */
  private pair(d: Trouble): [number, number] {
    const { g } = this, here = g.now.at.flatMap((p, i) => (p === d.place && !this.riding(i) ? [i] : [])), of = (...k: Kind[]) => here.filter((i) => k.includes(g.lv.cast[i]));
    const gap = (a: number, b: number) => Math.hypot(this.slots[a].x - this.slots[b].x, this.slots[a].row === this.slots[b].row ? 0 : 60);
    const best = (as: number[], bs: number[]) => as.flatMap((a) => bs.map((b) => [a, b] as [number, number])).sort((x, y) => gap(...x) - gap(...y))[0] ?? [d.who[0], d.who[1]];
    if (d.eater === 'rosie') return best(of('rosie'), of('rabbit'));
    const hunted = of('rosie').length && !of('bone').length ? best(of('rosie'), of('rabbit'))[1] : -1, free = of('rabbit').filter((i) => i !== hunted);
    return best(free.length ? free : of('rabbit'), of('plant', 'pot'));
  }

  /** Where to tap for someone, in world units: where they are hopping to, so that nobody in the air is in the way. */
  hit(i: number) { const a = this.spot(i), k = this.g.lv.cast[i], w = Math.max(50, A.WIDTH[k]), h = Math.max(50, A.HEIGHT[k]); return { x: a.x - w / 2, y: a.y - h + 6, w, h }; }

  step(dt: number) {
    const { g } = this;
    // the float: under way, stopped in its tracks by a mishap, or docked
    let y = DOCK[g.now.float];
    if (g.move) {
      const k = g.phase === 'paddle' ? g.time / g.span : TIMES.oops / g.span;
      y = DOCK[g.now.float] + (DOCK[g.move.to] - DOCK[g.now.float]) * ease(clamp(k, 0, 1));
      this.float.y = y;
    } else this.float.y += (y - this.float.y) * Math.min(1, dt * 14);
    this.actors.forEach((a, i) => {
      const key = this.key(i);
      if (key !== a.spot) { a.spot = key; a.from = { ...a.at }; a.k = 0; }
      a.k = Math.min(1, a.k + dt / HOP);
      const s = this.spot(i), e = ease(a.k), far = Math.hypot(s.x - a.from.x, s.y - a.from.y);
      a.at = { x: a.from.x + (s.x - a.from.x) * e, y: a.from.y + (s.y - a.from.y) * e - Math.sin(a.k * Math.PI) * (far > 2 ? 24 + far * 0.12 : 0) };
    });
    if (g.phase === 'won') { if (this.wonAt < 0) this.wonAt = g.clock; } else this.wonAt = -1;
  }

  /** `view`: the part of the world on the canvas (left, top, scale). */
  draw(c: Ctx, view: { x: number; y: number; s: number; w: number; h: number; dpr: number }, make: (w: number, h: number) => HTMLCanvasElement) {
    const { g } = this, t = g.clock, lv = g.lv, px = view.s * view.dpr;
    const key = [view.x, view.y, px, view.w, view.h].map((v) => v.toFixed(3)).join();
    if (this.bg?.key !== key) {
      const b = make(Math.ceil(view.w * view.dpr), Math.ceil(view.h * view.dpr)), bc = b.getContext('2d')!;
      bc.setTransform(px, 0, 0, px, -view.x * px, -view.y * px);
      A.paintYard(bc, view.x, view.y, view.x + view.w / view.s, view.y + view.h / view.s);
      this.bg = { c: b, key };
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.bg.c, 0, 0);
    c.setTransform(px, 0, 0, px, -view.x * px, -view.y * px);
    c.lineJoin = 'round';

    const oops = (g.phase === 'oops' || g.phase === 'lost') && g.trouble ? { tr: { who: this.pair(g.trouble), eater: g.trouble.eater }, k: g.phase === 'lost' ? TIMES.act + g.time : g.time } : null;
    const all = lv.cast.map((_, i) => i), flying = (i: number) => this.actors[i].k < 1;
    const standing = (on: string) => all.filter((i) => !flying(i) && !this.riding(i) && g.now.at[i] === on).sort((a, b) => this.actors[a].at.y - this.actors[b].at.y);

    for (const i of standing('far')) this.person(c, i, oops);
    A.drawWater(c, t);
    this.turtles(c, t, lv.stone > 0);
    for (const i of standing('stone')) this.person(c, i, oops);
    this.boat(c, all.filter((i) => this.riding(i) && !flying(i)), !!oops);
    for (const i of standing('near')) this.person(c, i, oops);
    for (const i of all) if (flying(i)) this.person(c, i, oops);
    if (oops) this.scuffle(c, oops);
    else if (g.phase === 'idle' && !all.some(flying)) this.warnings(c, t);
    if (g.phase === 'won') this.confetti(c, t - this.wonAt);
  }

  private boat(c: Ctx, riders: number[], worried: boolean) {
    const { g } = this, t = g.clock, seats = g.lv.seats, q = A.seatsAt(seats), going = g.phase === 'paddle', stroke = going ? Math.sin(g.time * 11) : Math.sin(t * 1.6) * 0.12;
    c.save(); c.translate(this.float.x, this.float.y + Math.sin(t * 2) * 1.4); c.rotate(Math.sin(t * 1.5) * 0.012 + (going ? Math.sin(g.time * 11) * 0.018 : 0));
    if (going) { const up = g.move!.to === 'far' || (g.move!.to === 'stone' && g.now.float === 'near') ? 1 : -1; for (let k = 0; k < 3; k++) { c.strokeStyle = `rgba(255,255,255,${0.5 - k * 0.14})`; c.lineWidth = 2; c.beginPath(); c.ellipse(0, up * (16 + k * 9) + 6, 70 - k * 12, 7, 0, up > 0 ? 0.2 : Math.PI + 0.2, up > 0 ? Math.PI - 0.2 : -0.2); c.stroke(); } }
    A.drawFloatBack(c, seats, t);
    c.save(); c.translate(q.bentzi, 3); A.drawBentzi(c, t, stroke, worried ? 'worried' : g.phase === 'won' ? 'happy' : 'calm'); c.restore();
    c.restore();
    for (const i of riders) this.person(c, i, null);
    c.save(); c.translate(this.float.x, this.float.y + Math.sin(t * 2) * 1.4); c.rotate(Math.sin(t * 1.5) * 0.012 + (going ? Math.sin(g.time * 11) * 0.018 : 0));
    A.drawFloatFront(c, seats, t);
    if (!worried && g.phase !== 'won') { c.save(); c.translate(q.bentzi, 3); A.drawPaddle(c, stroke); c.restore(); }
    c.restore();
  }

  private turtles(c: Ctx, t: number, lent: boolean) {
    const put = (x: number, y: number, face: number, swim: boolean, n: number) => { c.save(); c.translate(x, y); c.scale(0.86 * face, 0.86); A.drawTurtle(c, t, swim, n); c.restore(); };
    const lap = (cx: number, cy: number, r: number, sp: number, n: number) => { const a = t * sp + n * 2; put(cx + Math.sin(a) * r, cy + Math.sin(a * 2) * 5, Math.cos(a) * sp > 0 ? 1 : -1, true, n); };
    if (lent) lap(300, 238, 36, 0.33, 0);
    A.drawStone(c, t, lent && !this.g.now.at.includes('stone'));
    if (!lent) put(A.STONE.x - 4, A.STONE.y + 7, -1, false, 0);
    lap(290, 384, 48, -0.28, 1);
  }

  private mood(i: number): { mood: Mood; face: 1 | -1; lift: number } {
    const { g } = this, kind = g.lv.cast[i], here = g.now.at[i], x = this.slots[i].x;
    const mates = g.now.at.flatMap((p, j) => (j !== i && p === here && !this.riding(j) ? [j] : [])), has = (k: Kind) => mates.filter((j) => g.lv.cast[j] === k);
    const toward = (j: number | undefined): 1 | -1 => (j === undefined || this.slots[j].x >= x ? 1 : -1);
    if (g.phase === 'won') return { mood: 'happy', face: 1, lift: Math.abs(Math.sin(g.clock * 6 + i * 0.9)) * 9 };
    if (this.riding(i)) return { mood: 'idle', face: 1, lift: 0 };
    const guarded = here === g.now.float && !g.move, bone = has('bone'), rabbits = has('rabbit'), greens = [...has('plant'), ...has('pot')], rosie = has('rosie');
    const loose = rosie.length > 0 && !bone.length;
    if (kind === 'rosie') return bone.length ? { mood: 'chew', face: toward(bone[0]), lift: 0 } : rabbits.length && guarded ? { mood: 'eager', face: toward(rabbits[0]), lift: 0 } : { mood: 'idle', face: 1, lift: 0 };
    if (kind === 'rabbit') return guarded && loose && !(greens.length && rabbits.length === 0) ? { mood: 'scared', face: toward(rosie[0]), lift: 0 } : guarded && greens.length ? { mood: 'eager', face: toward(greens[0]), lift: 0 } : { mood: 'idle', face: 1, lift: 0 };
    return { mood: guarded && rabbits.length ? 'scared' : 'idle', face: 1, lift: 0 };
  }

  private person(c: Ctx, i: number, oops: { tr: { who: number[]; eater: Kind }; k: number } | null) {
    const { g } = this, a = this.actors[i], t = g.clock, kind = g.lv.cast[i];
    let { mood, face, lift } = this.mood(i), { x, y } = a.at;
    if (oops && oops.tr.who.includes(i)) {
      const [eater, food] = oops.tr.who, e = this.actors[eater].at, f = this.actors[food].at, chase = oops.tr.eater === 'rosie', k = oops.k;
      if (k > 0.4 && k < 1.75) return; // inside the cloud
      if (i === eater) { const go = clamp(k / 0.4, 0, 1), side = e.x <= f.x ? -1 : 1, gap = chase ? 44 : 40; const tx = clamp(f.x + side * gap, 36, A.W - 36); x = e.x + (tx - e.x) * go; y = e.y + (f.y + 2 - e.y) * go; face = side < 0 ? 1 : -1; mood = go < 1 ? 'run' : chase ? 'happy' : 'full'; }
      else mood = k < 0.4 ? 'scared' : chase ? 'soggy' : 'eaten';
    } else if (oops && g.now.at[i] === oops.tr.who.map((w) => g.now.at[w])[0] && !this.riding(i)) mood = kind === 'rosie' || kind === 'bone' ? 'idle' : 'scared';
    const shake = g.shook.who === i && g.clock - g.shook.at < 0.4 ? Math.sin((g.clock - g.shook.at) * 45) * 4 : 0;
    const lit = g.hint?.load.includes(i) && !g.aboard.includes(i) && g.phase === 'idle';
    c.save(); c.translate(x + shake, y);
    if (this.riding(i) && a.k >= 1) { c.translate(0, Math.sin(t * 2) * 1.4); c.scale(0.9, 0.9); }
    else A.shadow(c, A.WIDTH[kind] * 0.9, a.k < 1 ? 0.1 : 0.22);
    if (lit) { const s = 1 + Math.sin(t * 6) * 0.07; c.save(); c.scale(s, s); c.beginPath(); c.ellipse(0, 0, A.WIDTH[kind] * 0.56, 12, 0, 0, Math.PI * 2); c.fillStyle = 'rgba(255,226,110,.75)'; c.fill(); c.strokeStyle = '#fff6cf'; c.lineWidth = 3; c.stroke(); c.restore(); }
    c.translate(0, -lift);
    A.drawKind(c, kind, { t: t + i * 0.83, mood, face }, this.looks[i]);
    c.restore();
  }

  /** Before it goes wrong: a dashed arrow from whoever is hungry, and what they are thinking of. */
  private warnings(c: Ctx, t: number) {
    const kindOf = (i: number) => this.g.lv.cast[i], pairs = this.g.dangers.map((d) => this.pair(d));
    for (const [e, f] of pairs) {
      const a = this.actors[e].at, b = this.actors[f].at, dir = a.x <= b.x ? 1 : -1, food = kindOf(f);
      A.drawArrow(c, a.x + dir * (kindOf(e) === 'rosie' ? 30 : 8), a.y - A.HEIGHT[kindOf(e)] * 0.72, b.x - dir * 6, b.y - A.HEIGHT[food] * (food === 'pot' ? 0.62 : 0.8), t);
    }
    for (const [e, f] of pairs) {
      const a = this.actors[e].at, side = a.x > A.W / 2 ? 1 : -1;
      c.save(); c.translate(clamp(a.x + side * 21, 34, A.W - 34), a.y - A.HEIGHT[kindOf(e)] - 8); c.scale(0.86, 0.86); A.drawThought(c, kindOf(f), this.looks[f], t, side); c.restore();
    }
  }

  private scuffle(c: Ctx, o: { tr: { who: number[]; eater: Kind }; k: number }) {
    const f = this.actors[o.tr.who[1]].at, chase = o.tr.eater === 'rosie';
    if (o.k > 0.4 && o.k < 1.75) { const grow = Math.min(1, (o.k - 0.4) * 7, (1.75 - o.k) * 7); c.save(); c.translate(clamp(f.x + Math.sin(o.k * 23) * 4, 62, A.W - 62), f.y); c.scale(grow, grow); A.drawCloud(c, o.k, chase ? 52 : 42, chase ? 'chase' : 'munch', this.looks[o.tr.who[chase ? 1 : 0]]); c.restore(); }
  }

  private confetti(c: Ctx, t: number) {
    const r = A.rnd(12), cols = ['#f6d13a', '#f58aa3', '#1f9aa6', '#8abf55', '#fffaf0'];
    for (let i = 0; i < 80; i++) {
      const x0 = A.W / 2 + (r() - 0.5) * 60, vx = (r() - 0.5) * 420, vy = -260 - r() * 260, col = cols[i % 5], late = r() * 0.25, k = t - late;
      if (k < 0 || k > 3.2) continue;
      const drag = 1 - Math.exp(-k * 1.4), x = x0 + (vx * drag) / 1.4, y = 270 + (vy * drag) / 1.4 + 95 * k * k * 0.9;
      c.save(); c.translate(x, y); c.rotate(k * (4 + r() * 6)); c.scale(1, Math.cos(k * 9 + i)); c.fillStyle = col; c.globalAlpha = Math.min(1, 3.2 - k); c.fillRect(-4, -3, 8, 6); c.restore();
    }
  }
}
