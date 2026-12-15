/**
 * A play-date (plain TS): one garden, two dogs, and a race for bones. The first dog to collect enough wins.
 * A bark close to the other dog makes it stop and drop a bone, and it can do the same to Rosie.
 */
import { mulberry32, type Pt } from './world';
import { DOGS, type DogDef } from './dogs';
import { GARDENS, THEMES, type Theme } from './gardens';

export const ROSIE_SPEED = 3.5; // squares a second
/** Rosie's bark reaches this far (squares), and is ready again after this long. */
export const BARK_R = 2.3;
export const BARK_WAIT = 4;
export const COUNT = 2.4;

export interface Bone { x: number; y: number; gold: boolean; age: number }
export interface Pup { x: number; y: number; tx: number; ty: number; fx: number; fy: number; moving: boolean; stun: number; safe: number; bones: number; bark: number; wait: number; pop: number }
export interface Play {
  id: number; dog: DogDef; rnd: ReturnType<typeof mulberry32>; lvl: number; grid: string[]; gw: number; gh: number; theme: Theme; memo: Map<number, number[]>;
  phase: 'intro' | 'count' | 'go' | 'end'; won: boolean; t: number; count: number; need: number;
  p: Pup; o: Pup; bones: Bone[]; next: number; made: number;
  /** The other dog is taking a breath to bark (seconds left), or sniffing about. */
  puff: number; nap: number; aim: Bone | null;
}
export type PEv =
  | { k: 'tick' | 'go' | 'bark' | 'woof' | 'puff' | 'gotThem' | 'gotUs' | 'won' | 'lost' }
  | { k: 'bone' | 'boneThem'; x: number; y: number; gold: boolean };

const pup = (x: number, y: number): Pup => ({ x, y, tx: x, ty: y, fx: 1, fy: 0, moving: false, stun: 0, safe: 0, bones: 0, bark: 0, wait: 0, pop: 0 });
/** `again`: how many times these two have already played today; each time it is another garden. */
export function newPlay(id: number, seed: number, again = 0): Play {
  const lvl = Math.pow(id / (DOGS.length - 1), 0.95), rnd = mulberry32(seed * 97 + id * 31 + 1);
  const g = Math.max(0, Math.min(GARDENS.length - 1, id + [0, 1, -1, 2][again % 4])), grid = GARDENS[g], gw = grid[0].length, gh = grid.length, mid = (gw - 1) / 2;
  return {
    id, dog: DOGS[id], rnd, lvl, grid, gw, gh, theme: THEMES[g % THEMES.length], memo: new Map(), phase: 'intro', won: false, t: 0, count: COUNT, need: id < 2 ? 8 : id < 6 ? 10 : id < 14 ? 12 : 14,
    p: pup(mid, gh - 1), o: { ...pup(mid, 0), wait: 5 }, bones: [], next: 0, made: 0, puff: 0, nap: 0, aim: null,
  };
}
export function go(a: Play): void {
  if (a.phase === 'intro') a.phase = 'count';
}
export const bushAt = (a: Play, x: number, y: number) => x < 0 || y < 0 || x >= a.gw || y >= a.gh || a.grid[y][x] === '#';
export const rivalSpeed = (a: Play) => (1.8 + a.lvl * 1.65) * a.dog.fast;
export const puffTime = (a: Play) => 1.05 - a.lvl * 0.4;

const is = (a: Play, x: number, y: number, c: string) => y >= 0 && y < a.gh && a.grid[y][x] === c;
export const mudAt = (a: Play, x: number, y: number) => is(a, Math.round(x), Math.round(y), '~');
export const burrowAt = (a: Play, x: number, y: number) => is(a, x, y, 'o');
/** Where a dog ends up after stepping onto (x, y): the opposite burrow, or just there. */
export function land(a: Play, x: number, y: number): Pt {
  if (!burrowAt(a, x, y)) return { x, y };
  const p = { x: a.gw - 1 - x, y: a.gh - 1 - y };
  return burrowAt(a, p.x, p.y) ? p : { x, y: p.y };
}
const FOUR = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** Steps to (x, y) from every square (burrows and all). Mud counts double. */
export function steps(a: Play, x: number, y: number): number[] {
  const known = a.memo.get(y * a.gw + x);
  if (known) return known;
  const out = new Array<number>(a.gw * a.gh).fill(99), q: [number, number, number][] = [[0, x, y]];
  out[y * a.gw + x] = 0;
  while (q.length) {
    let m = 0;
    for (let k = 1; k < q.length; k++) if (q[k][0] < q[m][0]) m = k;
    const [d, kx, ky] = q.splice(m, 1)[0];
    if (d > out[ky * a.gw + kx]) continue;
    // a burrow is reached by stepping into its partner
    const from = land(a, kx, ky);
    for (const [i, j] of FOUR) {
      const nx = from.x + i, ny = from.y + j, nd = d + (mudAt(a, kx, ky) ? 2 : 1);
      if (!bushAt(a, nx, ny) && nd < out[ny * a.gw + nx]) { out[ny * a.gw + nx] = nd; q.push([nd, nx, ny]); }
    }
  }
  a.memo.set(y * a.gw + x, out);
  return out;
}
const at = (a: Play, d: number[], b: Pt) => d[b.y * a.gw + b.x];

function grow(a: Play): void {
  const dp = steps(a, a.p.tx, a.p.ty), dr = steps(a, a.o.tx, a.o.ty), list: { x: number; y: number; s: number }[] = [];
  for (let y = 0; y < a.gh; y++)
    for (let x = 0; x < a.gw; x++) {
      if (bushAt(a, x, y) || burrowAt(a, x, y) || dp[y * a.gw + x] > 90 || a.bones.some((b) => b.x === x && b.y === y)) continue;
      const m = dp[y * a.gw + x], r = dr[y * a.gw + x];
      if (Math.min(m, r) < 2) continue;
      list.push({ x, y, s: Math.abs(m - r) + a.rnd() * 4 + (a.bones.some((b) => Math.abs(b.x - x) + Math.abs(b.y - y) < 3) ? 4 : 0) });
    }
  if (!list.length) return;
  const b = list.sort((m, n) => m.s - n.s)[0];
  a.made++;
  a.bones.push({ x: b.x, y: b.y, gold: a.made % 5 === 0, age: 0 });
}
/** Barked at: stops, and drops one bone on a free square close by. */
function drop(a: Play, d: Pup): void {
  d.stun = 1.25;
  d.safe = 2.4;
  if (d.bones <= 0) return;
  d.bones--;
  const cx = Math.round(d.x), cy = Math.round(d.y);
  for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const x = cx + i, y = cy + j;
    if (!bushAt(a, x, y) && !burrowAt(a, x, y) && !a.bones.some((b) => b.x === x && b.y === y)) { a.bones.push({ x, y, gold: false, age: -0.4 }); return; }
  }
}
export const apart = (a: Play) => Math.hypot(a.p.x - a.o.x, a.p.y - a.o.y);

/** The A button: Rosie barks. */
export function bark(a: Play): PEv[] {
  const { p, o } = a;
  if (a.phase !== 'go' || p.wait > 0 || p.stun > 0) return [];
  p.wait = BARK_WAIT;
  p.bark = 0.35;
  const ev: PEv[] = [{ k: 'bark' }];
  if (apart(a) <= BARK_R && o.safe <= 0) {
    drop(a, o);
    a.puff = 0;
    ev.push({ k: 'gotThem' });
  }
  return ev;
}

/** Square to square, one way at a time. */
function move(a: Play, d: Pup, sp: number, dt: number, dx: number, dy: number): void {
  if (d.moving && (dx || dy) && dx === -d.fx && dy === -d.fy) { d.tx += dx; d.ty += dy; d.fx = dx; d.fy = dy; }
  let left = sp * dt * (mudAt(a, d.x, d.y) ? 0.5 : 1), turns = 0;
  for (;;) {
    const ex = d.tx - d.x, ey = d.ty - d.y, l = Math.abs(ex) + Math.abs(ey);
    if (l > left) {
      d.x += Math.sign(ex) * Math.min(left, Math.abs(ex));
      d.y += Math.sign(ey) * Math.min(left, Math.abs(ey));
      d.moving = true;
      return;
    }
    d.x = d.tx;
    d.y = d.ty;
    left -= l;
    if (l > 0 && burrowAt(a, d.x, d.y)) {
      const p = land(a, d.x, d.y);
      d.x = d.tx = p.x;
      d.y = d.ty = p.y;
      d.pop = 0.3;
      break; // out of the burrow: look round before going on
    }
    if ((!dx && !dy) || turns++) break;
    d.fx = dx;
    d.fy = dy;
    if (bushAt(a, d.x + dx, d.y + dy)) break;
    d.tx += dx;
    d.ty += dy;
  }
  d.moving = false;
}

/** Where the other dog wants to go next. */
function think(a: Play): [number, number] {
  const { o, p } = a;
  if (!a.aim || !a.bones.includes(a.aim)) {
    let best = 1e9;
    a.aim = null;
    for (const b of a.bones) {
      const way = steps(a, b.x, b.y), d = at(a, way, { x: o.tx, y: o.ty }), mine = at(a, way, { x: p.tx, y: p.ty });
      // clever dogs leave the bones Rosie will reach first, and like gold
      const s = d + (mine < d - 1 ? a.lvl * 4 : 0) - (b.gold ? a.lvl * 3 : 0) + a.rnd() * 5 * (1 - a.lvl);
      if (s < best) { best = s; a.aim = b; }
    }
  }
  if (!a.aim) return [0, 0];
  const to = steps(a, a.aim.x, a.aim.y);
  let bd = 1e9, dir: [number, number] = [0, 0];
  for (const [i, j] of [[o.fx, o.fy], [1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][])
    if ((i || j) && !bushAt(a, o.tx + i, o.ty + j)) {
      const n = land(a, o.tx + i, o.ty + j), v = at(a, to, n) + (mudAt(a, o.tx + i, o.ty + j) ? 1 : 0);
      if (v < bd) { bd = v; dir = [i, j]; }
    }
  if (o.tx === a.aim.x && o.ty === a.aim.y) return [0, 0];
  return dir;
}

export function stepPlay(a: Play, dt: number, mx: number, my: number): PEv[] {
  const ev: PEv[] = [], { p, o } = a;
  if (a.phase === 'count') {
    const was = Math.ceil(a.count / 0.8);
    a.count -= dt;
    if (a.count <= 0) {
      a.phase = 'go';
      for (let k = 0; k < 2; k++) grow(a);
      ev.push({ k: 'go' });
    } else if (Math.ceil(a.count / 0.8) !== was) ev.push({ k: 'tick' });
    return ev;
  }
  if (a.phase !== 'go') return ev;
  a.t += dt;
  for (const d of [p, o]) {
    d.stun = Math.max(0, d.stun - dt);
    d.safe = Math.max(0, d.safe - dt);
    d.bark = Math.max(0, d.bark - dt);
    d.pop = Math.max(0, d.pop - dt);
    d.wait = Math.max(0, d.wait - dt);
  }
  for (const b of a.bones) b.age += dt;

  // Rosie
  // one way at a time: the way the stick leans most, or the other when a bush is there
  const horiz = Math.abs(mx) >= Math.abs(my), still = p.x === p.tx && p.y === p.ty;
  const open = horiz ? !bushAt(a, p.tx + Math.sign(mx), p.ty) : !bushAt(a, p.tx, p.ty + Math.sign(my));
  if (horiz === (open || !still || !mx || !my)) my = 0;
  else mx = 0;
  if (p.stun <= 0) move(a, p, ROSIE_SPEED, dt, Math.sign(mx), Math.sign(my));
  else p.moving = false;

  // the other dog: runs for bones, stops to sniff, and (later dogs) barks when Rosie is close
  a.nap = Math.max(0, a.nap - dt);
  const there = o.x === o.tx && o.y === o.ty;
  if (o.stun > 0) o.moving = false;
  else if (a.puff > 0) {
    a.puff -= dt;
    if (a.puff <= 0) {
      a.puff = 0;
      o.bark = 0.4;
      o.wait = (6.5 - a.lvl * 2.5) * (0.8 + a.rnd() * 0.5);
      ev.push({ k: 'woof' });
      if (apart(a) <= a.dog.loud && p.safe <= 0) {
        drop(a, p);
        ev.push({ k: 'gotUs' });
      }
    }
  } else if (a.dog.loud > 0 && o.wait <= 0 && there && apart(a) <= a.dog.loud * 0.85) {
    a.puff = puffTime(a);
    o.moving = false;
    ev.push({ k: 'puff' });
  } else if (a.nap <= 0 || !there) {
    const [dx, dy] = there || !burrowAt(a, o.tx, o.ty) ? think(a) : [0, 0];
    move(a, o, rivalSpeed(a), dt, dx, dy);
  } else o.moving = false;

  // bones
  for (const d of [p, o]) {
    if (d.stun > 0) continue;
    const k = a.bones.findIndex((b) => b.age > 0.15 && Math.abs(b.x - d.x) + Math.abs(b.y - d.y) < 0.45);
    if (k < 0) continue;
    const b = a.bones[k];
    a.bones.splice(k, 1);
    d.bones += b.gold ? 2 : 1;
    ev.push({ k: d === p ? 'bone' : 'boneThem', x: b.x, y: b.y, gold: b.gold });
    if (d === o) a.nap = (1.1 - a.lvl * 1.05) * (0.6 + a.rnd() * 0.8);
    if (d.bones >= a.need) {
      a.phase = 'end';
      a.won = d === p;
      ev.push({ k: a.won ? 'won' : 'lost' });
      return ev;
    }
  }
  a.next -= dt;
  if (a.bones.length < 2 && a.next <= 0) {
    grow(a);
    a.next = 0.35;
  }
  return ev;
}
