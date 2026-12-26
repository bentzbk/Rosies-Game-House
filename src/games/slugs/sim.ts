/**
 * Slugs: the rules. Pure and seeded (no DOM, no clock), stepped at 60 Hz, so whole matches can be played by
 * bots in scripts/check-slugs.ts. What makes it a slug game: slugs stick. They crawl up walls, round corners
 * and along ceilings on a limited supply of slime, and only a blast, a hop or a hair dryer gets them off.
 *
 * Two devices can play the same match: with the same Setup and the same inputs at the same ticks, every browser
 * gets the same fight. So a turn travels as its inputs (Act, TurnLog, playActs), and save() and load() carry a
 * match between turns.
 * Keep it that way: no Math.random or clock in here, trigonometry only from ./fmath, and nothing outside this
 * file may change a Match except through its methods.
 */
import { atan2, cos, hypot, sin } from './fmath';
import { H, W, buildMask, mapById, type BattleMap, type MapId } from './maps';

export { W, H };
export const DT = 1 / 60;
export const R = 13; // slug body radius
export const SLIME = 330; // crawl distance per turn
export const TURN_TIME = 40;
export const RETREAT = 4;
export const START_HP = 80;
const G = 620;
export const MAX_SPEED = 960;

export type WeaponId = 'lemon' | 'soap' | 'salt' | 'dryer' | 'tabasco' | 'roomba' | 'drain' | 'paw' | 'rocket' | 'melon' | 'socks' | 'turtle';
/** Saved matches count on this order: add new ones at the end, and see FIRST. */
export const WEAPONS: WeaponId[] = ['lemon', 'rocket', 'soap', 'salt', 'dryer', 'tabasco', 'roomba', 'drain', 'paw', 'melon', 'socks', 'turtle'];
/** How a weapon is used: pull back and let go, point only, tap a place, or just press the button. */
export const USE: Record<WeaponId, 'throw' | 'point' | 'place' | 'press'> = {
  lemon: 'throw', soap: 'throw', tabasco: 'throw', salt: 'point', dryer: 'point', roomba: 'press', drain: 'place', paw: 'place',
  rocket: 'point', melon: 'throw', socks: 'place', turtle: 'throw',
};
/** What every team starts with. The melon and the socks only come in parcels. */
export const AMMO: Record<WeaponId, number> = { lemon: Infinity, rocket: 1, soap: 4, salt: 2, dryer: 2, tabasco: 2, roomba: 1, drain: 2, paw: 1, melon: 0, socks: 0, turtle: 2 };
/** What a parcel can hold: weapon, how many, and its share of the draw. */
const PARCELS: [WeaponId, number, number][] = [['rocket', 1, 5], ['melon', 1, 4], ['socks', 1, 4], ['tabasco', 2, 2], ['roomba', 1, 2], ['paw', 1, 2], ['soap', 2, 1], ['dryer', 1, 1], ['drain', 1, 1]];
/** Heavy things leave the slug slower. */
export const heave = (k: string) => (k === 'melon' ? 0.86 : k === 'turtle' ? 0.6 : 1);

export interface Body { x: number; y: number; ux: number; uy: number }
export interface Slug extends Body {
  id: number; team: number; name: number;
  vx: number; vy: number;
  face: 1 | -1; hp: number; stuck: boolean; alive: boolean;
  /** seconds since it was last hurt, for the art */
  hurt: number; spin: number; crawl: number; drowned: boolean;
  /** seconds since it last sat still, and whether it was set down by the clock (so it does not need ground) */
  loose: number; held: boolean;
}
export type ProjKind = 'lemon' | 'soap' | 'tabasco' | 'drop' | 'grain' | 'roomba' | 'paw' | 'rocket' | 'melon' | 'sock' | 'turtle';
export interface Proj { id: number; k: ProjKind; x: number; y: number; vx: number; vy: number; r: number; age: number; fuse: number; dir: number; rot: number; by: number; aimY?: number;
  /** rocket only: where it points, and the direction it is being steered to (0 to STEERS - 1, or -1 for straight on) */
  ang: number; want: number; pop: boolean }
export interface Leaf { id: number; x: number; y: number; vy: number; landed: boolean }
/** A parcel on a parachute. What is inside stays a surprise until a slug touches it. */
export interface Crate { id: number; x: number; y: number; vy: number; age: number; landed: boolean; chute: boolean; w: WeaponId; n: number }
/** A turtle that has settled in: a mine. `t` counts down once a slug has come near; -1 while it is tucked in. */
export interface Turtle { id: number; x: number; y: number; vy: number; dir: 1 | -1; landed: boolean; t: number }
export interface Team { ammo: Record<WeaponId, number>; cpu: boolean; next: number }

export type Ev =
  | { e: 'boom'; x: number; y: number; r: number; k: ProjKind | 'pop' | 'crate' }
  | { e: 'hit'; id: number; dmg: number; x: number; y: number; k: string }
  | { e: 'fire'; w: WeaponId; x: number; y: number; ang: number }
  | { e: 'bounce'; x: number; y: number; k: ProjKind | 'slug' }
  | { e: 'splash'; x: number; y: number; big: boolean; slug: number }
  | { e: 'slime'; x: number; y: number; team: number }
  | { e: 'die'; id: number; x: number; y: number }
  | { e: 'hop' | 'stick'; id: number; x: number; y: number }
  | { e: 'eat'; id: number; x: number; y: number }
  | { e: 'teleport'; x0: number; y0: number; x: number; y: number }
  | { e: 'turn'; team: number; slug: number }
  | { e: 'crate'; x: number; y: number }
  | { e: 'open'; id: number; w: WeaponId; n: number; x: number; y: number }
  | { e: 'tuck' | 'wake' | 'swim'; x: number; y: number }
  | { e: 'rise' | 'leaf' | 'timeout' | 'over' };

/**
 * One thing a player did. `n` is the tick within the turn (60 a second, 0 is the turn's first) that it came before.
 *   m  crawl: direction `d` held for `k` ticks          f  fire weapon `w` at `ang` with `pow`, or at the point (x, y)
 *   h  hop                                              s  steer the rocket towards `v` (0..63, a 64th of a turn each, clockwise from right; -1 lets go)
 *   t  turn to face `d` without moving                  b  set off the rocket or the robo-vac
 *   r  "ready" on the pass-the-phone screen             x  give the turn up
 *   z  nothing done; the turn has got this far (sent along, never recorded)
 */
export type Act =
  | { n: number; a: 'm'; d: -1 | 1; k: number }
  | { n: number; a: 't'; d: -1 | 1 }
  | { n: number; a: 'f'; w: WeaponId; ang: number; pow: number; x?: number; y?: number }
  | { n: number; a: 's'; v: number }
  | { n: number; a: 'h' | 'b' | 'r' | 'x' | 'z' };
/** Everything another device needs to play a turn, and a fingerprint of the match after it to check both agree. */
export interface TurnLog { turn: number; team: number; ticks: number; acts: Act[]; sum: number }

export type Phase = 'pass' | 'aim' | 'shot' | 'settle' | 'dying' | 'over';

export const BLAST: Record<string, { r: number; dmg: number; knock: number }> = {
  lemon: { r: 46, dmg: 42, knock: 430 },
  soap: { r: 56, dmg: 52, knock: 520 },
  tabasco: { r: 34, dmg: 22, knock: 300 },
  drop: { r: 18, dmg: 11, knock: 150 },
  roomba: { r: 62, dmg: 56, knock: 540 },
  paw: { r: 68, dmg: 58, knock: 360 },
  pop: { r: 24, dmg: 12, knock: 260 },
  rocket: { r: 54, dmg: 50, knock: 470 },
  melon: { r: 84, dmg: 66, knock: 600 },
  sock: { r: 34, dmg: 24, knock: 280 },
  crate: { r: 40, dmg: 24, knock: 380 },
  turtle: { r: 56, dmg: 46, knock: 500 },
};

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- ground

export type Mask = Uint8Array;
export const solid = (m: Mask, x: number, y: number) => {
  const ix = x | 0, iy = y | 0;
  return ix >= 0 && iy >= 0 && ix < W && iy < H && m[iy * W + ix] === 1;
};
const RING: [number, number][] = Array.from({ length: 24 }, (_, i) => [cos((i / 24) * Math.PI * 2), sin((i / 24) * Math.PI * 2)]);
/** No ground inside the circle (edge and an inner ring are sampled). */
export function free(m: Mask, x: number, y: number, r: number) {
  for (const [c, s] of RING) if (solid(m, x + c * r, y + s * r)) return false;
  for (let i = 0; i < 24; i += 4) if (solid(m, x + RING[i][0] * r * 0.55, y + RING[i][1] * r * 0.55)) return false;
  return !solid(m, x, y);
}
/** Unit vector pointing out of the ground near (x, y), or null in open air. */
export function normal(m: Mask, x: number, y: number, r: number): [number, number] | null {
  let nx = 0, ny = 0;
  for (let dy = -r; dy <= r; dy += 3) for (let dx = -r; dx <= r; dx += 3)
    if (dx * dx + dy * dy <= r * r && solid(m, x + dx, y + dy)) { nx -= dx; ny -= dy; }
  const l = hypot(nx, ny);
  return l < 1e-6 ? null : [nx / l, ny / l];
}
function carve(m: Mask, cx: number, cy: number, r: number) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) m[y * W + x] = 0;
}
/** Any ground at all within r. Every point is looked at: a broken edge can end in a tip that `free` samples past. */
export function touching(m: Mask, x: number, y: number, r: number) {
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(H - 1, Math.ceil(y + r));
  for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) if (m[iy * W + ix] === 1 && (ix + 0.5 - x) * (ix + 0.5 - x) + (iy + 0.5 - y) * (iy + 0.5 - y) <= r * r) return true;
  return false;
}
export const supported = (m: Mask, b: Body) => touching(m, b.x, b.y, R + 6);
/** Nothing may keep a turn from ending: a slug still loose after this long is set down where it is. */
export const LOOSE_MAX = 7;
export const PHASE_MAX = 24;

const STEP = 2;
const SWEEP: [number, number][] = Array.from({ length: 27 }, (_, i) => { const a = ((i * 10 - 90) * Math.PI) / 180; return [cos(a), sin(a)]; });
/** One 2-unit crawl along whatever the slug is stuck to: walls, corners, ceilings. */
export function crawl(m: Mask, b: Body, dir: 1 | -1): boolean {
  const tx = -b.uy * dir, ty = b.ux * dir;
  // a second pass with a slightly thinner slug gets it past sharp corners
  for (const r of [R, R - 1.5]) for (const [c, s] of SWEEP) {
    let x = b.x + (tx * c + b.ux * s) * STEP, y = b.y + (ty * c + b.uy * s) * STEP;
    if (x < R || x > W - R || y < R || !free(m, x, y, r) || !free(m, x, y, R - 4)) continue;
    const n = normal(m, x, y, R + 7);
    if (!n) continue;
    // hug the surface
    for (let i = 0; i < 4 && free(m, x - n[0], y - n[1], r) && free(m, x - n[0], y - n[1], R - 4); i++) { x -= n[0]; y -= n[1]; }
    b.x = x; b.y = y;
    const ux = b.ux * 0.55 + n[0] * 0.45, uy = b.uy * 0.55 + n[1] * 0.45, l = hypot(ux, uy) || 1;
    b.ux = ux / l; b.uy = uy / l;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- shots (shared with the computer player)

export const WIND_MAX = 150;
const windy: Partial<Record<ProjKind, number>> = { lemon: 1, tabasco: 0.8, drop: 0.5, melon: 0.35, turtle: 0 };
/** Moves a thrown thing one tick through the air (no collisions). */
export function flyProj(p: { k: ProjKind; vx: number; vy: number }, wind: number, dt: number) {
  p.vy += G * dt;
  p.vx += wind * (windy[p.k] ?? 0) * dt;
}
export const muzzle = (s: Body, ang: number): [number, number] => [s.x + s.ux * 4 + cos(ang) * (R + 8), s.y + s.uy * 4 + sin(ang) * (R + 8)];

// the hairspray rocket: flies where it is steered until the can is empty, then drops
export const STEERS = 64;
export const ROCKET_FUEL = 6;
const ROCKET_SPEED = 370, ROCKET_TURN = 3.6;
/** The steering direction (0..63) nearest to (dx, dy). */
export const heading = (dx: number, dy: number) => ((Math.round((atan2(dy, dx) / (Math.PI * 2)) * STEERS) % STEERS) + STEERS) % STEERS;
/** Turns, speeds up and burns fuel for one tick; the caller moves it and looks for hits. */
export function flyRocket(p: { vx: number; vy: number; ang: number; want: number; fuse: number }, dt: number) {
  p.fuse -= dt;
  if (p.fuse <= 0) { p.vy += G * dt; p.ang = atan2(p.vy, p.vx); return; }
  if (p.want >= 0) {
    let d = (p.want / STEERS) * Math.PI * 2 - p.ang;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    p.ang += Math.max(-ROCKET_TURN * dt, Math.min(ROCKET_TURN * dt, d));
  }
  const v = Math.min(ROCKET_SPEED, hypot(p.vx, p.vy) + 300 * dt);
  p.vx = cos(p.ang) * v; p.vy = sin(p.ang) * v;
}

/** Soap slides: it loses little speed along the ground and about half going into it. */
export function bounceSoap(m: Mask, p: { x: number; y: number; vx: number; vy: number; r: number }, dt: number): boolean {
  let hit = false;
  const n = Math.max(1, Math.ceil((hypot(p.vx, p.vy) * dt) / 4));
  for (let i = 0; i < n; i++) {
    const x = p.x + (p.vx * dt) / n, y = p.y + (p.vy * dt) / n;
    if (free(m, x, y, p.r)) { p.x = x; p.y = y; continue; }
    const nn = normal(m, x, y, p.r + 4) ?? [0, -1];
    const vn = p.vx * nn[0] + p.vy * nn[1];
    if (vn < 0) {
      const soft = -vn < 50;
      const k = soft ? 1 : 1.52;
      p.vx = (p.vx - k * vn * nn[0]) * (soft ? 0.994 : 0.95);
      p.vy = (p.vy - k * vn * nn[1]) * (soft ? 0.994 : 0.95);
      if (!soft) hit = true;
    }
    p.x += nn[0] * 0.6; p.y += nn[1] * 0.6;
  }
  return hit;
}

// the turtle: thrown a short way, it slides to a stop, tucks in, and wakes up when a slug comes near
export const TURTLE_SETTLE = 3.5;
export const TURTLE_NEAR = 52;
export const TURTLE_WARN = 0.8;
/** One tick of a thrown turtle: it bounces like the soap, but its belly drags. */
export function slideTurtle(m: Mask, p: { k: ProjKind; x: number; y: number; vx: number; vy: number; r: number }, dt: number) {
  flyProj(p, 0, dt);
  const hit = bounceSoap(m, p, dt);
  if (!free(m, p.x, p.y + 2, p.r)) { p.vx *= 0.9; p.vy *= 0.9; }
  return hit;
}
/** Is there something for a turtle to sit on? */
export const sits = (m: Mask, x: number, y: number) => solid(m, x, y + 11) || solid(m, x - 7, y + 11) || solid(m, x + 7, y + 11);

export function blastAt(s: { x: number; y: number }, x: number, y: number, k: string) {
  const b = BLAST[k];
  const d = Math.max(0, hypot(s.x - x, s.y - y) - R * 0.8);
  const f = 1 - d / (b.r * 1.45);
  return f <= 0 ? 0 : Math.max(1, Math.round(b.dmg * Math.min(1, f * 1.15)));
}

// ---------------------------------------------------------------- match

/** `clock: false` leaves out the time limit on a turn. */
export interface Setup { map: MapId; seed: number; teams: { cpu: boolean }[]; perTeam: number; hotseat: boolean; clock?: boolean }

/** A match between two turns, as plain JSON of a few KB. The ground is the untouched room plus the holes in it. */
export interface State {
  v: 1; map: MapId; rng: number; id: number; t: number; turn: number; team: number; cur: number; wind: number; level: number; over: boolean; winner: number;
  /** x, y, up x, up y, facing, health, alive, drowned, stuck, held, crawl, name */
  slugs: number[][];
  /** ammo in WEAPONS order (-1 = never runs out), then whose go it is within the team */
  teams: number[][];
  leaves: number[][]; crates: number[][];
  /** x, y, r and the index of what made it in BLASTS */
  holes: number[][];
  /** Turtles came later: each team's supply, and the ones sitting about (id, x, y, fall speed, facing, landed). Matches saved before, or by a phone that hasn't updated, don't have it. */
  turtles?: { ammo: number[]; out: number[][] };
}
/** What `State` can name. A phone with an older Slugs turns away a state with numbers it doesn't know, so later weapons and blasts stay out of these lists. */
const FIRST = WEAPONS.slice(0, 11), BLASTS = ['lemon', 'soap', 'tabasco', 'drop', 'roomba', 'paw', 'pop', 'rocket', 'melon', 'sock', 'crate'];

export class Match {
  map: BattleMap;
  mask: Mask;
  slugs: Slug[] = [];
  teams: Team[] = [];
  projs: Proj[] = [];
  leaves: Leaf[] = [];
  crates: Crate[] = [];
  turtles: Turtle[] = [];
  events: Ev[] = [];
  phase: Phase = 'aim';
  t = 0;
  phaseT = 0;
  timer = TURN_TIME;
  turn = -1;
  team = -1;
  cur = 0;
  wind = 0;
  slime = SLIME;
  weapon: WeaponId = 'lemon';
  level: number;
  winner = -1; // -1 while playing or on a draw
  fired = false;
  /** How often the safety net had to set a slug down (0 in a healthy match). */
  holds = 0;
  /** Ticks since the turn began, and what has been done in it so far; `history` has the turns before. */
  turnTick = 0;
  acts: Act[] = [];
  history: TurnLog[] = [];
  /** Every hole blown so far: x, y, r, kind. */
  holes: [number, number, number, string][] = [];
  private seed: number;
  private id = 1;
  hotseat: boolean;

  constructor(public setup: Setup) {
    this.map = mapById(setup.map);
    this.mask = buildMask(this.map);
    this.level = this.map.level;
    this.seed = setup.seed | 0;
    this.hotseat = setup.hotseat;
    this.teams = setup.teams.map((x) => ({ ammo: { ...AMMO }, cpu: x.cpu, next: 0 }));
    const spots = this.spawnSpots(setup.teams.length * setup.perTeam);
    const names = Array.from({ length: 12 }, (_, i) => i);
    for (let i = 11; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
    spots.forEach((p, i) => {
      this.slugs.push({
        id: i, team: i % setup.teams.length, name: names[i], x: p[0], y: p[1], ux: 0, uy: -1, vx: 0, vy: 0,
        face: p[0] < W / 2 ? 1 : -1, hp: START_HP, stuck: true, alive: true, hurt: 99, spin: 0, crawl: 0, drowned: false, loose: 0, held: false,
      });
    });
    this.nextTurn();
  }

  /** Random spread-out places standing on top of things, well above the water. */
  private spawnSpots(n: number): [number, number][] {
    const all: [number, number][] = [];
    for (let x = 50; x <= W - 50; x += 14) {
      let air = 0;
      for (let y = 30; y < this.level - 34; y++) {
        if (solid(this.mask, x, y)) {
          if (air > 62 && y > 110) {
            const b: Body = { x, y: y - R - 1, ux: 0, uy: -1 };
            for (let i = 0; i < 12 && !free(this.mask, b.x, b.y, R); i++) b.y--;
            const nn = normal(this.mask, b.x, b.y, R + 7);
            if (free(this.mask, b.x, b.y, R) && nn && nn[1] < -0.8) all.push([b.x, b.y]);
          }
          air = 0;
        } else air++;
      }
    }
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    let gap = 260;
    for (;;) {
      const out: [number, number][] = [];
      for (const p of all) if (out.every((q) => hypot(p[0] - q[0], p[1] - q[1]) > gap)) { out.push(p); if (out.length === n) return out; }
      gap *= 0.86;
      if (gap < 30) return all.slice(0, n);
    }
  }

  /** The same numbers as `mulberry`, with a position that can be saved. */
  private rng = () => {
    const a = (this.seed = (this.seed + 0x6d2b79f5) | 0);
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  /** Only between turns: right after a turn began, or when the match is over. */
  save(): State {
    const b = (v: boolean) => (v ? 1 : 0);
    return {
      v: 1, map: this.map.id, rng: this.seed, id: this.id, t: this.t, turn: this.turn, team: this.team, cur: this.cur, wind: this.wind, level: this.level, over: this.phase === 'over', winner: this.winner,
      slugs: this.slugs.map((s) => [s.x, s.y, s.ux, s.uy, s.face, s.hp, b(s.alive), b(s.drowned), b(s.stuck), b(s.held), s.crawl, s.name]),
      teams: this.teams.map((q) => [...FIRST.map((w) => (Number.isFinite(q.ammo[w]) ? q.ammo[w] : -1)), q.next]),
      leaves: this.leaves.map((l) => [l.id, l.x, l.y, l.vy, b(l.landed)]),
      crates: this.crates.map((c) => [c.id, c.x, c.y, c.vy, c.age, b(c.landed), b(c.chute), WEAPONS.indexOf(c.w), c.n]),
      holes: this.holes.map(([x, y, r, k]) => [x, y, r, BLASTS.indexOf(k)]),
      turtles: { ammo: this.teams.map((q) => q.ammo.turtle), out: this.turtles.map((q) => [q.id, q.x, q.y, q.vy, q.dir, b(q.landed)]) },
    };
  }
  /** Puts a saved state in place of this match. It may come from someone else's device, so nothing in it is trusted. */
  load(q: State): boolean {
    const nums = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e10);
    const list = (a: unknown, n: number, max: number, min = 0): a is number[][] => Array.isArray(a) && a.length >= min && a.length <= max && a.every((r) => nums(r, n));
    const int = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    const ns = this.slugs.length, nt = this.teams.length;
    if (!q || q.v !== 1 || q.map !== this.map.id || !nums([q.rng, q.id, q.t, q.turn, q.team, q.cur, q.wind, q.level, q.winner], 9)) return false;
    if (!list(q.slugs, 12, ns, ns) || !list(q.teams, FIRST.length + 1, nt, nt) || !list(q.leaves, 5, 20) || !list(q.crates, 9, 20) || !list(q.holes, 4, 3000)) return false;
    if (!int(q.turn, 0, 1e6) || !int(q.team, 0, nt - 1) || !int(q.cur, 0, ns - 1) || !int(q.winner, -1, nt - 1) || Math.abs(q.wind) > WIND_MAX || q.level < 0 || q.level > H) return false;
    if (!q.slugs.every((r) => r[1] > -5000 && int(r[11], 0, 11) && r[5] <= START_HP * 3) || !q.crates.every((r) => int(r[7], 0, FIRST.length - 1)) || !q.holes.every((r) => int(r[3], 0, BLASTS.length - 1) && r[2] > 0 && r[2] <= 200)) return false;
    const tu = q.turtles;
    if (tu !== undefined && (!tu || !nums(tu.ammo, nt) || !tu.ammo.every((v) => int(v, 0, 99)) || !list(tu.out, 6, 40))) return false;
    this.seed = q.rng | 0; this.id = q.id; this.t = q.t; this.turn = q.turn; this.team = q.team; this.cur = q.cur; this.wind = q.wind; this.level = q.level; this.winner = q.winner;
    q.slugs.forEach((r, i) => {
      const [x, y, ux, uy, face, hp, alive, drowned, stuck, held, cr, name] = r;
      Object.assign(this.slugs[i], { x, y, ux, uy, face: face < 0 ? -1 : 1, hp, alive: !!alive, drowned: !!drowned, stuck: !!stuck, held: !!held, crawl: cr, name, vx: 0, vy: 0, loose: 0, spin: 0 });
    });
    q.teams.forEach((r, i) => { FIRST.forEach((w, j) => { this.teams[i].ammo[w] = r[j] < 0 ? Infinity : r[j]; }); this.teams[i].next = r[FIRST.length]; });
    // without a word about turtles, this match keeps its own
    if (tu) { this.teams.forEach((x, i) => { x.ammo.turtle = tu.ammo[i]; }); this.turtles = tu.out.map(([id, x, y, vy, dir, landed]) => ({ id, x, y, vy, dir: dir < 0 ? -1 : 1, landed: !!landed, t: -1 })); }
    else this.turtles.forEach((x) => { x.t = -1; });
    this.leaves = q.leaves.map(([id, x, y, vy, landed]) => ({ id, x, y, vy, landed: !!landed }));
    this.crates = q.crates.map(([id, x, y, vy, age, landed, chute, w, n]) => ({ id, x, y, vy, age, landed: !!landed, chute: !!chute, w: FIRST[w], n }));
    this.holes = q.holes.map(([x, y, r, k]) => [x, y, r, BLASTS[k]]);
    this.mask = buildMask(this.map);
    for (const [x, y, r] of this.holes) carve(this.mask, x, y, r);
    this.projs = []; this.events = []; this.acts = []; this.history = []; this.turnTick = 0;
    this.slime = SLIME; this.timer = TURN_TIME; this.fired = false; this.weapon = 'lemon';
    this.setPhase(q.over ? 'over' : this.hotseat && !this.teams[this.team].cpu ? 'pass' : 'aim');
    return true;
  }

  get slug(): Slug { return this.slugs[this.cur]; }
  alive(team: number) { return this.slugs.filter((s) => s.team === team && s.alive); }
  teamHp(team: number) { return this.alive(team).reduce((a, s) => a + s.hp, 0); }
  ammo(w: WeaponId = this.weapon) { return this.teams[this.team].ammo[w]; }
  get cpu() { return this.teams[this.team].cpu; }
  /** The player may crawl while aiming, and while a fuse burns after throwing. */
  get canMove() {
    return this.slug.alive && (this.phase === 'aim' || (this.phase === 'shot' && this.phaseT < RETREAT && this.projs.some((p) => p.fuse > 0 && p.k !== 'grain' && p.k !== 'rocket')));
  }

  private setPhase(p: Phase) { this.phase = p; this.phaseT = 0; }

  /** A number that differs if two devices' matches do. */
  sum(): number {
    const f = new Float64Array(this.slugs.flatMap((s) => [s.x, s.y, s.hp, s.alive ? 1 : 0]).concat(this.crates.flatMap((c) => [c.x, c.y]), this.turtles.flatMap((c) => [c.x, c.y]), this.teams.map((q) => q.ammo.turtle), [this.level, this.slime, this.crates.length, this.leaves.length]));
    let h = 2166136261;
    for (const w of new Uint32Array(f.buffer)) h = Math.imul(h ^ w, 16777619);
    for (let i = 0; i < this.mask.length; i += 7) h = Math.imul(h ^ this.mask[i], 16777619);
    return h >>> 0;
  }

  private nextTurn() {
    if (this.turn >= 0) this.history.push({ turn: this.turn, team: this.team, ticks: this.turnTick, acts: this.acts, sum: this.sum() });
    this.turnTick = 0; this.acts = [];
    const left = this.teams.map((_, i) => i).filter((i) => this.alive(i).length);
    if (left.length <= 1) {
      this.winner = left.length ? left[0] : -1;
      this.setPhase('over');
      this.events.push({ e: 'over' });
      return;
    }
    this.turn++;
    do this.team = (this.team + 1) % this.teams.length; while (!this.alive(this.team).length);
    const tm = this.teams[this.team];
    const mine = this.slugs.filter((s) => s.team === this.team);
    for (let i = 0; i < mine.length; i++) {
      const s = mine[(tm.next + i) % mine.length];
      if (s.alive) { this.cur = s.id; tm.next = (tm.next + i + 1) % mine.length; break; }
    }
    this.wind = Math.round((this.rng() * 2 - 1) * 10) / 10 * WIND_MAX;
    this.slime = SLIME;
    this.timer = TURN_TIME;
    this.fired = false;
    if (tm.ammo[this.weapon] <= 0 || this.weapon !== 'lemon') this.weapon = 'lemon';
    // the flood starts late and keeps a long match from going on for ever
    if (this.turn >= 7 * this.teams.length) { this.level -= 26; this.events.push({ e: 'rise' }); }
    const luck = this.rng();
    if (this.turn > 0 && this.crates.length < 3 && luck < 0.5) this.parcel();
    else if (this.turn > 1 && this.leaves.length < 2 && luck > 0.72) {
      this.leaves.push({ id: this.id++, x: 80 + this.rng() * (W - 160), y: 20, vy: 0, landed: false });
      this.events.push({ e: 'leaf' });
    }
    this.setPhase(this.hotseat && !tm.cpu ? 'pass' : 'aim');
    this.events.push({ e: 'turn', team: this.team, slug: this.cur });
  }

  /** Drops a parcel over somewhere it can land. */
  private parcel() {
    for (let i = 0; i < 20; i++) {
      const x = 60 + Math.floor(this.rng() * (W - 120));
      let y = 40;
      while (y < this.level && !solid(this.mask, x, y)) y += 4;
      if (y > this.level - 40 || y < 90) continue;
      let q = this.rng() * PARCELS.reduce((a, p) => a + p[2], 0), k = 0;
      while (k < PARCELS.length - 1 && (q -= PARCELS[k][2]) > 0) k++;
      this.crates.push({ id: this.id++, x, y: -40, vy: 0, age: 0, landed: false, chute: true, w: PARCELS[k][0], n: PARCELS[k][1] });
      this.events.push({ e: 'crate', x, y: -40 });
      return;
    }
  }

  /** Gives the turn up without firing. */
  skip() { if (this.phase === 'aim') { this.acts.push({ n: this.turnTick, a: 'x' }); this.setPhase('settle'); } }
  ready() { if (this.phase === 'pass') { this.acts.push({ n: this.turnTick, a: 'r' }); this.setPhase('aim'); } }

  // ---- player actions

  move(dir: -1 | 0 | 1) {
    const s = this.slug;
    if (!dir || !this.canMove) return;
    const last = this.acts[this.acts.length - 1];
    if (last?.a === 'm' && last.d === dir && last.n + last.k === this.turnTick) last.k++; else this.acts.push({ n: this.turnTick, a: 'm', d: dir, k: 1 });
    s.face = dir;
    if (!s.stuck || this.slime <= 0) return;
    if (crawl(this.mask, s, dir)) {
      s.held = false;
      this.slime -= STEP;
      s.crawl += STEP * dir;
      if (Math.floor(s.crawl / 8) !== Math.floor((s.crawl - STEP * dir) / 8)) this.events.push({ e: 'slime', x: s.x - s.ux * (R + 2), y: s.y - s.uy * (R + 2), team: s.team });
    }
  }
  /** Look the other way, as when aiming. */
  face(d: -1 | 1) { if (this.phase === 'aim' && this.slug.face !== d) { this.slug.face = d; this.acts.push({ n: this.turnTick, a: 't', d }); } }
  /** Let go: push off along the surface normal, a little forward. Costs slime. */
  hop() {
    const s = this.slug;
    if (!this.canMove || !s.stuck || this.slime < 30) return;
    this.acts.push({ n: this.turnTick, a: 'h' });
    this.slime -= 30;
    s.stuck = false;
    s.x += s.ux * 3; s.y += s.uy * 3;
    s.vx = s.ux * 250 + s.face * 130;
    s.vy = s.uy * 250 - 90;
    this.events.push({ e: 'hop', id: s.id, x: s.x, y: s.y });
  }
  select(w: WeaponId) { if (this.phase === 'aim' && this.ammo(w) > 0) this.weapon = w; }

  canPlace(x: number, y: number) {
    if (this.weapon === 'paw' || this.weapon === 'socks') return x > 0 && x < W;
    return x > R && x < W - R && y > R && y < this.level - 20 && free(this.mask, x, y, R + 2);
  }

  /** `ang` is where the slug faces, `pow` 0..1. For 'place' weapons pass the point instead. */
  fire(ang: number, pow: number, at?: { x: number; y: number }): boolean {
    if (this.phase !== 'aim' || this.fired || this.ammo() <= 0 || !Number.isFinite(ang) || !Number.isFinite(pow)) return false;
    const s = this.slug, w = this.weapon;
    // short numbers to send; everyone, the thrower included, plays the rounded ones
    ang = Math.round(ang * 1e4) / 1e4; pow = Math.round(pow * 1e3) / 1e3;
    if (at) at = { x: Math.round(at.x), y: Math.round(at.y) };
    if (USE[w] === 'place' && (!at || !this.canPlace(at.x, at.y))) return false;
    if (!s.stuck) return false;
    this.acts.push({ n: this.turnTick, a: 'f', w, ang, pow, ...(USE[w] === 'place' ? at : {}) });
    this.teams[this.team].ammo[w]--;
    this.fired = true;
    const cx = cos(ang), cy = sin(ang);
    if (Math.abs(cx) > 0.05 && USE[w] !== 'place') s.face = cx > 0 ? 1 : -1;
    const [mx, my] = muzzle(s, ang);
    this.events.push({ e: 'fire', w, x: mx, y: my, ang });
    const v = MAX_SPEED * Math.max(0.12, Math.min(1, pow)) * heave(w);
    switch (w) {
      case 'lemon': this.add('lemon', mx, my, cx * v, cy * v, 7, 0); break;
      case 'tabasco': this.add('tabasco', mx, my, cx * v, cy * v, 7, 0); break;
      case 'turtle': this.add('turtle', mx, my, cx * v, cy * v, 9, TURTLE_SETTLE); break;
      case 'melon': this.add('melon', mx, my, cx * v, cy * v, 9, 0); break;
      case 'rocket': { const p = this.add('rocket', mx, my, cx * 170, cy * 170, 6, ROCKET_FUEL); p.ang = ang; break; }
      case 'socks': for (let i = 0; i < 5; i++) this.add('sock', at!.x + (i - 2) * 46, -60 - ((i * 2) % 5) * 60, 0, 380, 8, 0); break;
      case 'soap': this.add('soap', mx, my, cx * v, cy * v, 7, 3.4); break;
      case 'salt':
        for (let i = 0; i < 18; i++) {
          const a = ang + (this.rng() - 0.5) * 0.5, sp = 560 + this.rng() * 260;
          this.add('grain', mx, my, cos(a) * sp, sin(a) * sp, 2, 0.34);
        }
        break;
      case 'dryer': this.blow(s, ang); break;
      case 'roomba': {
        const p = this.add('roomba', s.x + s.ux * 8, s.y + s.uy * 8 - 4, s.face * 150, -60, 11, 7);
        p.dir = s.face;
        break;
      }
      case 'drain': {
        this.events.push({ e: 'teleport', x0: s.x, y0: s.y, x: at!.x, y: at!.y });
        s.x = at!.x; s.y = at!.y; s.vx = s.vy = 0; s.stuck = false; s.ux = 0; s.uy = -1;
        break;
      }
      case 'paw': { const p = this.add('paw', at!.x, -60, 0, 1100, 30, 0); p.by = s.id; p.aimY = at!.y; break; }
    }
    this.setPhase('shot');
    return true;
  }
  /** Tap while the Roomba is driving or the rocket is flying. */
  detonate() {
    const p = this.roomba ?? this.rocket;
    if (!p || p.pop || p.age < 0.4) return;
    p.pop = true;
    this.acts.push({ n: this.turnTick, a: 'b' });
  }
  /** Turn the flying rocket towards one of 64 directions (see `heading`), or -1 to fly straight on. */
  steer(v: number) {
    const p = this.rocket;
    if (!p || p.fuse <= 0 || p.want === v || !Number.isInteger(v) || v < -1 || v >= STEERS) return;
    p.want = v;
    this.acts.push({ n: this.turnTick, a: 's', v });
  }
  get roomba() { return this.projs.find((p) => p.k === 'roomba'); }
  get rocket() { return this.projs.find((p) => p.k === 'rocket'); }

  private add(k: ProjKind, x: number, y: number, vx: number, vy: number, r: number, fuse: number) {
    const p: Proj = { id: this.id++, k, x, y, vx, vy, r, age: 0, fuse, dir: vx < 0 ? -1 : 1, rot: 0, by: this.cur, ang: 0, want: -1, pop: false };
    this.projs.push(p);
    return p;
  }

  private blow(from: Slug, ang: number) {
    for (const s of this.slugs) {
      if (!s.alive || s === from) continue;
      const dx = s.x - from.x, dy = s.y - from.y, d = hypot(dx, dy);
      if (d > 210) continue;
      let da = atan2(dy, dx) - ang;
      da = atan2(sin(da), cos(da));
      if (Math.abs(da) > 0.5 && d > R * 2.6) continue;
      const k = 1 - (d / 210) * 0.45;
      s.stuck = false;
      s.x += s.ux * 3; s.y += s.uy * 3;
      s.vx = cos(ang) * 760 * k; s.vy = sin(ang) * 760 * k - 200;
      this.hurt(s, 10, 'dryer');
    }
    for (const l of this.leaves) if (hypot(l.x - from.x, l.y - from.y) < 160) { l.landed = false; l.vy = -200; }
  }

  private hurt(s: Slug, dmg: number, k: string) {
    if (!s.alive || dmg <= 0) return;
    s.hp = Math.max(0, s.hp - dmg);
    s.hurt = 0;
    this.events.push({ e: 'hit', id: s.id, dmg, x: s.x, y: s.y, k });
  }

  private boom(x: number, y: number, k: ProjKind | 'pop' | 'crate') {
    const b = BLAST[k];
    carve(this.mask, x, y, b.r);
    this.holes.push([x, y, b.r, k === 'turtle' ? 'roomba' : k]);
    this.events.push({ e: 'boom', x, y, r: b.r, k });
    for (const s of this.slugs) {
      if (!s.alive) continue;
      const dmg = blastAt(s, x, y, k);
      if (!dmg) continue;
      const f = 0.45 + 0.55 * (dmg / b.dmg);
      let dx = s.x - x, dy = s.y - 8 - y;
      const l = hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      s.stuck = false;
      s.vx += dx * b.knock * f; s.vy += (dy - 0.45) * b.knock * f;
      this.hurt(s, dmg, k);
      // walking into a turtle costs the rest of the turn
      if (k === 'turtle' && this.phase === 'aim' && s.id === this.cur) this.setPhase('settle');
    }
    for (const q of this.turtles) if (hypot(q.x - x, q.y - y) < b.r + 12) { this.wake(q); q.t = Math.min(q.t, 0.3); }
    for (const l of this.leaves) l.landed = false;
    // a parcel caught in a blast goes off too
    for (const q of [...this.crates]) if (hypot(q.x - x, q.y - y) < b.r + 16 && this.crates.includes(q)) { this.crates = this.crates.filter((o) => o !== q); this.boom(q.x, q.y, 'crate'); }
  }

  // ---- the clock

  step(dt = DT) {
    this.t += dt;
    this.turnTick++;
    this.phaseT += dt;
    if (this.phase === 'aim') {
      if (this.setup.clock !== false) this.timer -= dt;
      if (this.timer <= 0) { this.events.push({ e: 'timeout' }); this.setPhase('settle'); }
      if (!this.slug.alive || this.slug.hp <= 0) this.setPhase('settle');
    }
    for (const s of this.slugs) if (s.alive) this.stepSlug(s, dt);
    this.stepProjs(dt);
    this.stepLeaves(dt);
    this.stepCrates(dt);
    this.stepTurtles(dt);
    // whatever goes wrong in the air, the match moves on
    if (this.phase !== 'aim' && this.phase !== 'pass' && this.phase !== 'over' && this.phaseT > PHASE_MAX) {
      this.projs = [];
      this.turtles = this.turtles.filter((q) => q.t < 0);
      for (const s of this.slugs) if (s.alive && !s.stuck) this.hold(s);
    }
    const calm = !this.projs.length && this.turtles.every((q) => q.t < 0 && q.landed) && this.slugs.every((s) => !s.alive || s.stuck);
    if (this.phase === 'shot' && calm && this.phaseT > 0.5) this.setPhase('settle');
    else if (this.phase === 'settle' && calm && this.phaseT > 0.7) {
      const dead = this.slugs.find((s) => s.alive && s.hp <= 0);
      if (dead) { this.setPhase('dying'); this.cur = dead.id; } else this.nextTurn();
    } else if (this.phase === 'dying' && this.phaseT > 1.1) {
      const s = this.slug;
      if (s.alive) {
        s.alive = false;
        this.events.push({ e: 'die', id: s.id, x: s.x, y: s.y });
        this.boom(s.x, s.y, 'pop');
      }
      this.setPhase('settle');
    }
  }

  private stepSlug(s: Slug, dt: number) {
    s.hurt += dt;
    if (s.stuck) {
      s.loose = Math.max(0, s.loose - dt * 4);
      if (s.held) { /* set down by the clock: stays until something moves it */ } else if (!supported(this.mask, s)) { s.stuck = false; s.vx = s.vy = 0; } else if (!free(this.mask, s.x, s.y, R - 4)) this.unbury(s);
    }
    if (!s.stuck) {
      s.held = false;
      s.loose += dt;
      if (s.loose > LOOSE_MAX) { this.hold(s); return; }
      s.vy += G * dt;
      const sp = hypot(s.vx, s.vy);
      if (sp > 1100) { s.vx *= 1100 / sp; s.vy *= 1100 / sp; }
      s.spin += s.vx * dt * 0.03;
      const n = Math.max(1, Math.ceil((sp * dt) / 4));
      for (let i = 0; i < n; i++) {
        const x = s.x + (s.vx * dt) / n, y = s.y + (s.vy * dt) / n;
        if (free(this.mask, x, y, R)) { s.x = x; s.y = y; continue; }
        const nn = normal(this.mask, x, y, R + 5) ?? [0, -1];
        const vn = s.vx * nn[0] + s.vy * nn[1];
        const hard = -vn;
        if (hard > 700) this.hurt(s, Math.min(20, Math.round((hard - 700) * 0.06) + 1), 'fall');
        if (hard < 330 || hypot(s.vx, s.vy) < 240) {
          s.stuck = true; s.vx = s.vy = 0; s.ux = nn[0]; s.uy = nn[1]; s.spin = 0;
          for (let j = 0; j < 14 && !free(this.mask, s.x, s.y, R); j++) { s.x += nn[0]; s.y += nn[1]; }
          for (let j = 0; j < 8 && free(this.mask, s.x - nn[0], s.y - nn[1], R); j++) { s.x -= nn[0]; s.y -= nn[1]; }
          if (!supported(this.mask, s)) { s.stuck = false; }
          this.events.push({ e: 'stick', id: s.id, x: s.x, y: s.y });
          break;
        }
        if (vn < 0) { s.vx = (s.vx - 1.38 * vn * nn[0]) * 0.72; s.vy = (s.vy - 1.38 * vn * nn[1]) * 0.72; }
        s.x += nn[0]; s.y += nn[1];
        this.events.push({ e: 'bounce', x: s.x, y: s.y, k: 'slug' });
        break;
      }
      if (!free(this.mask, s.x, s.y, R - 4)) this.unbury(s);
    }
    if (s.y > this.level - 4 || s.x < -60 || s.x > W + 60) {
      if (s.y > this.level - 4) {
        s.alive = false; s.hp = 0; s.drowned = true;
        this.events.push({ e: 'splash', x: s.x, y: this.level, big: true, slug: s.id });
        if (s.id === this.cur && this.phase === 'aim') this.setPhase('settle');
      }
    }
  }
  private hold(s: Slug) {
    if (!free(this.mask, s.x, s.y, R - 4)) this.unbury(s);
    this.holds++;
    s.vx = s.vy = 0; s.ux = 0; s.uy = -1; s.spin = 0; s.loose = 0; s.stuck = true; s.held = true;
  }
  /** Ground closed over a slug, or a blast pushed it in: walk it out to the nearest open spot. */
  private unbury(s: Slug) {
    for (let r = 2; r < 90; r += 3) for (const [c, k] of RING) {
      const x = s.x + c * r, y = s.y + k * r;
      if (x > R && x < W - R && free(this.mask, x, y, R) && free(this.mask, x, y, R - 4)) { s.x = x; s.y = y; s.stuck = false; return; }
    }
  }

  private near(p: Proj, extra = 0) {
    return this.slugs.find((s) => s.alive && (s.id !== p.by || p.age > 0.35) && hypot(s.x - p.x, s.y - p.y) < R + p.r + extra);
  }

  private stepProjs(dt: number) {
    const now = this.projs;
    this.projs = [];
    for (const p of now) if (this.stepProj(p, dt)) this.projs.push(p);
  }

  private stepProj(p: Proj, dt: number): boolean {
    p.age += dt;
    p.rot += p.vx * dt * 0.035;
    if (p.y > this.level && p.k === 'turtle') { this.events.push({ e: 'swim', x: p.x, y: this.level }); return false; }
    if (p.y > this.level && p.k !== 'paw') {
      if (p.k !== 'grain') this.events.push({ e: 'splash', x: p.x, y: this.level, big: false, slug: -1 });
      return false;
    }
    if (p.x < -500 || p.x > W + 500 || p.age > 14) return false;
    switch (p.k) {
      case 'grain': {
        for (let i = 0; i < 3; i++) {
          p.x += (p.vx * dt) / 3; p.y += (p.vy * dt) / 3;
          if (solid(this.mask, p.x, p.y)) return false;
          const s = this.slugs.find((q) => q.alive && q.id !== p.by && hypot(q.x - p.x, q.y - p.y) < R + 4);
          if (s) { this.hurt(s, 3, 'salt'); s.vx += p.vx * 0.05; s.vy += p.vy * 0.05 - 8; if (hypot(s.vx, s.vy) > 260) s.stuck = false; return false; }
        }
        return p.age < p.fuse;
      }
      case 'soap': {
        flyProj(p, 0, dt);
        const v = hypot(p.vx, p.vy);
        if (bounceSoap(this.mask, p, dt) && v > 90) this.events.push({ e: 'bounce', x: p.x, y: p.y, k: 'soap' });
        p.fuse -= dt;
        if (p.fuse <= 0) { this.boom(p.x, p.y, 'soap'); return false; }
        return true;
      }
      case 'turtle': {
        const v = hypot(p.vx, p.vy);
        if (slideTurtle(this.mask, p, dt) && v > 90) this.events.push({ e: 'bounce', x: p.x, y: p.y, k: 'turtle' });
        p.fuse -= dt;
        if (p.fuse > 0) return true;
        this.turtles.push({ id: p.id, x: p.x, y: p.y, vy: 0, dir: p.dir < 0 ? -1 : 1, landed: false, t: -1 });
        this.events.push({ e: 'tuck', x: p.x, y: p.y });
        return false;
      }
      case 'roomba': {
        p.fuse -= dt;
        if (p.pop || p.fuse <= 0 || (p.age > 0.5 && this.slugs.some((s) => s.alive && s.id !== p.by && hypot(s.x - p.x, s.y - p.y) < R + 15))) { this.boom(p.x, p.y, 'roomba'); return false; }
        // rolls along, climbs small steps, drops off edges, turns round at walls
        p.vy += G * dt;
        if (free(this.mask, p.x, p.y + p.vy * dt, p.r)) p.y += p.vy * dt; else { if (p.vy > 0) p.y = Math.floor(p.y); p.vy = 0; }
        const dx = p.dir * 150 * dt;
        let ok = false;
        for (let up = 0; up <= 9; up++) if (free(this.mask, p.x + dx, p.y - up, p.r)) { p.x += dx; p.y -= up; ok = true; break; }
        if (!ok) { p.dir = -p.dir; this.events.push({ e: 'bounce', x: p.x, y: p.y, k: 'roomba' }); }
        p.vx = p.dir * 150;
        return true;
      }
      case 'paw': {
        for (let i = 0; i < 6; i++) {
          p.y += (p.vy * dt) / 6;
          // Rosie reaches past whatever is above the chosen spot
          if (p.y < (p.aimY ?? 0) - 46) continue;
          if (p.y > this.level - 6 || solid(this.mask, p.x, p.y + 24) || solid(this.mask, p.x - 22, p.y + 18) || solid(this.mask, p.x + 22, p.y + 18) || this.slugs.some((s) => s.alive && Math.abs(s.x - p.x) < 38 && Math.abs(s.y - p.y) < 34)) {
            this.boom(p.x, Math.min(this.level, p.y + 14), 'paw');
            return false;
          }
        }
        return true;
      }
      default: {
        if (p.pop) { this.boom(p.x, p.y, p.k); return false; }
        if (p.k === 'rocket') { flyRocket(p, dt); p.rot = p.ang; }
        else if (p.k !== 'sock') flyProj(p, this.wind, dt);
        const n = Math.max(1, Math.ceil((hypot(p.vx, p.vy) * dt) / 4));
        for (let i = 0; i < n; i++) {
          p.x += (p.vx * dt) / n; p.y += (p.vy * dt) / n;
          if (solid(this.mask, p.x, p.y) || (p.k !== 'drop' && (this.near(p) || this.crates.some((q) => hypot(q.x - p.x, q.y - p.y) < 15 + p.r))) || (p.k === 'drop' && p.age > 0.25 && this.slugs.some((s) => s.alive && hypot(s.x - p.x, s.y - p.y) < R + 3))) {
            this.boom(p.x, p.y, p.k);
            if (p.k === 'tabasco') for (let j = 0; j < 7; j++) {
              const a = -Math.PI / 2 + (j - 3) * 0.3 + (this.rng() - 0.5) * 0.14, sp = 250 + this.rng() * 90;
              this.add('drop', p.x - (p.vx * dt) / n * 2, p.y - 10, cos(a) * sp, sin(a) * sp, 3, 0);
            }
            return false;
          }
        }
        return true;
      }
    }
  }

  private stepLeaves(dt: number) {
    this.leaves = this.leaves.filter((l) => {
      if (!l.landed) {
        l.vy = Math.min(130, l.vy + 300 * dt);
        l.x += sin(this.t * 3 + l.id) * 34 * dt;
        const y = l.y + l.vy * dt;
        if (l.vy > 0 && solid(this.mask, l.x, y + 10)) l.landed = true; else l.y = y;
        if (l.y > this.level) return false;
      } else if (!solid(this.mask, l.x, l.y + 13)) { l.landed = false; l.vy = 0; }
      const s = this.slugs.find((q) => q.alive && hypot(q.x - l.x, q.y - l.y) < R + 16);
      if (s) { s.hp = Math.min(START_HP + 20, s.hp + 25); this.events.push({ e: 'eat', id: s.id, x: s.x, y: s.y }); return false; }
      return true;
    });
  }
  private wake(q: Turtle) {
    if (q.t >= 0) return;
    q.t = TURTLE_WARN;
    this.events.push({ e: 'wake', x: q.x, y: q.y });
  }
  private stepTurtles(dt: number) {
    for (const q of [...this.turtles]) {
      if (!this.turtles.includes(q)) continue;
      const under = sits(this.mask, q.x, q.y);
      if (under) { q.landed = true; q.vy = 0; } else { q.landed = false; q.vy = Math.min(480, q.vy + G * dt); q.y += q.vy * dt; }
      if (q.y > this.level) { this.turtles = this.turtles.filter((o) => o !== q); this.events.push({ e: 'swim', x: q.x, y: this.level }); continue; }
      if (q.t < 0) { const s = this.slugs.find((o) => o.alive && hypot(o.x - q.x, o.y - q.y) < TURTLE_NEAR); if (s) { q.dir = s.x < q.x ? -1 : 1; this.wake(q); } continue; }
      q.t -= dt;
      if (q.t < 0) { this.turtles = this.turtles.filter((o) => o !== q); this.boom(q.x, q.y, 'turtle'); }
    }
  }

  private stepCrates(dt: number) {
    for (const c of [...this.crates]) {
      c.age += dt;
      const under = solid(this.mask, c.x, c.y + 14) || solid(this.mask, c.x - 9, c.y + 14) || solid(this.mask, c.x + 9, c.y + 14);
      if (c.landed && !under) { c.landed = false; c.vy = 0; }
      if (!c.landed) {
        if (under) { c.landed = true; c.chute = false; } else { c.vy = c.chute ? Math.min(120, c.vy + 300 * dt) : Math.min(500, c.vy + G * dt); c.y += c.vy * dt; }
      }
      const s = this.slugs.find((q) => q.alive && q.hp > 0 && hypot(q.x - c.x, q.y - c.y) < R + 18);
      const wet = c.y > this.level;
      if (s) { this.teams[s.team].ammo[c.w] += c.n; this.events.push({ e: 'open', id: s.id, w: c.w, n: c.n, x: c.x, y: c.y }); }
      else if (wet) this.events.push({ e: 'splash', x: c.x, y: this.level, big: false, slug: -1 });
      if (s || wet) this.crates = this.crates.filter((o) => o !== c);
    }
  }
}

/**
 * Feeds one device's inputs to another device's match: call it once before every step(). `acts` may still be
 * growing while the other player's turn is under way, as long as each act arrives before its tick is played.
 */
export function playActs(m: Match, acts: Act[]) {
  const n = m.turnTick;
  for (const a of acts) {
    if (a.a === 'm') { if (n >= a.n && n < a.n + a.k) m.move(a.d); continue; }
    if (a.n !== n) continue;
    switch (a.a) {
      case 't': m.face(a.d); break;
      case 'h': m.hop(); break;
      case 'f': m.select(a.w); m.fire(a.ang, a.pow, a.x === undefined ? undefined : { x: a.x, y: a.y! }); break;
      case 's': m.steer(a.v); break;
      case 'b': m.detonate(); break;
      case 'r': m.ready(); break;
      case 'x': m.skip(); break;
    }
  }
}
/** Plays a finished turn through at once. False means the two matches no longer agree. */
export function playTurn(m: Match, log: TurnLog, onStep?: () => void): boolean {
  if (log.turn !== m.turn || log.team !== m.team) return false;
  for (let i = 0; i < 60 * 120 && m.turn === log.turn && m.phase !== 'over'; i++) { playActs(m, log.acts); m.step(); onStep?.(); m.events.length = 0; }
  const mine = m.history[m.history.length - 1];
  return !!mine && mine.turn === log.turn && mine.ticks === log.ticks && mine.sum === log.sum;
}
