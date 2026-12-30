/**
 * Rosie's Big Walk: rules of a walk (plain TS, no DOM) so scripts/check-rosie-walk.ts can play it.
 * A walk is a short list of stops, one at a time: follow the biscuit trail to the next one, then home.
 * Garbage and kids along the way start a "moment": the world stops and there is one thing to do.
 */
import { DISTRICTS, DX, H, RAILS, W, blocked, distances, idx, lanes, mulberry32, previousWalk, route, type Lane, type Pt } from './world';
import { DOGS } from './dogs';
import { t } from '../../shared/kidsMode';

export const WALKS = 30;
export type TimeOfDay = 'morning' | 'sunset' | 'night';
export type StopKind = 'treasure' | 'friend' | 'dog' | 'home';
export interface WalkDef {
  i: number; district: number; time: TimeOfDay; name: string; stops: StopKind[]; dogs: number[];
  /** Garbage and kids per leg of the walk. */
  trash: number; kids: number; scooters: number; gold: number;
  /** How many times longer than a brisk walk the clock allows. */
  pace: number;
  /** A moment: how long Rosie needs to get there, how wide the green is, how fast the marker moves. */
  trashTime: number; kidTime: number; green: number; needle: number;
}
const TIMES: TimeOfDay[] = ['morning', 'sunset', 'night'];

export function walkDef(i: number): WalkDef {
  const district = Math.floor(i / 3) % DISTRICTS.length, k = i % 3, over = Math.max(0, i - (WALKS - 1));
  const prog = Math.min(1, i / 22), e = over * 0.01;
  const dogs = k === 2 ? [district * 2, district * 2 + 1] : [district * 2 + k];
  const stops: StopKind[] = i === 0 ? ['treasure', 'dog'] : k === 0 ? ['friend', 'treasure', 'dog'] : k === 1 ? ['treasure', 'friend', 'dog', 'treasure'] : ['treasure', 'dog', 'friend', 'treasure', 'dog'];
  return {
    i, district, time: TIMES[k], name: t(`${DISTRICTS[district].name}, ${['morning', 'sunset', 'late at night'][k]}`, `${DISTRICTS[district].name}, ${['בבוקר', 'בשקיעה', 'בלילה'][k]}`),
    stops: [...stops, 'home'], dogs,
    trash: i < 2 ? 1 : 2 + (prog > 0.3 ? 1 : 0), kids: i === 0 ? 0 : 1 + (prog > 0.4 ? 1 : 0),
    scooters: i < 2 ? 0 : Math.min(5, 1 + Math.floor(district * 0.7)), gold: 3,
    pace: Math.max(1.4, 2.5 - prog * 0.95 - e),
    trashTime: Math.max(1.7, 3.7 - Math.pow(prog, 0.7) * 1.9 - e), kidTime: Math.max(1.8, 3.6 - Math.pow(prog, 0.7) * 1.7 - e),
    green: Math.max(0.1, 0.32 - Math.pow(prog, 0.6) * 0.18 - e * 0.3), needle: Math.min(2, 0.85 + prog * 0.65 + e),
  };
}

export interface Dot extends Pt { got: boolean; gold: boolean; leg: number }
export interface Thing extends Pt { gone: boolean; v: number }
export interface Kid extends Thing { vx: number; vy: number; turn: number; cry: number; happy: number }
export interface Stop extends Pt { kind: StopKind; id: number; done: boolean }
export interface Scooter { tram?: boolean; lane: Lane; p: number; dir: 1 | -1; speed: number; x: number; y: number; v: number }
export type MKind = 'trash' | 'kid';
/** `p`: how close Rosie is to doing it, 0..1. Trash: tap while `needle` is in the green. Kid: hold fills `needle`, let go in the green. */
export interface Moment { kind: MKind; target: Thing; p: number; dur: number; t: number; needle: number; a: number; b: number; holding: boolean; done: '' | 'good' | 'bad'; out: number }

export const FRIENDS = [
  { name: t('Shai', 'שי'), says: t('My two favourites! A treat for Rosie.', 'שני האהובים עליי! חטיף לרוזי.') },
  { name: t('Dina', 'דינה'), says: t('No rush. I saved you a minute.', 'לאט לאט. שמרתי לכם דקה.') },
  { name: t('Moshe', 'משה'), says: t('Rosie! Come, smell my fishing hat.', 'רוזי! בואי להריח את כובע הדייגים שלי.') },
  { name: t('Layla', 'ליילה'), says: t("Who's a good girl?", 'מי כלבה טובה?') },
  { name: t('Avi', 'אבי'), says: t('Bentzi, you owe me a coffee.', 'בנצי, אתה חייב לי קפה.') },
  { name: t('Noor', 'נור'), says: t('A biscuit, fresh from the oven.', 'ביסקוויט טרי מהתנור.') },
] as const;
export const TREASURES = [t('an old coin', 'מטבע ישן'), t('a lost earring', 'עגיל אבוד'), t('a tennis ball', 'כדור טניס'), t('a door key', 'מפתח של דלת'), t('a brass button', 'כפתור נחושת'), t('a tiny boat', 'סירה קטנה'), t('a love letter', 'מכתב אהבה'), t('half a sandal', 'חצי סנדל'), t('a blue marble', 'גולה כחולה'), t('a silver spoon', 'כפית כסף')];

export interface Walk {
  def: WalkDef; seed: number; rnd: ReturnType<typeof mulberry32>;
  /** Walking from tile to tile: (tx, ty) is the tile being stepped to; `buf` remembers a quick tap for a moment. */
  b: { x: number; y: number; fx: number; fy: number; moving: boolean; tx: number; ty: number; bx: number; by: number; buf: number };
  r: { x: number; y: number; fx: number; speed: number };
  stops: Stop[]; leg: number; dots: Dot[]; trash: Thing[]; kids: Kid[]; scooters: Scooter[];
  moment: Moment | null; calm: number; stun: number; safe: number; dig: number;
  clock: number; clock0: number; paws: number; score: number; streak: number; biscuits: number; allBiscuits: number;
  meet: Stop | null; meetCool: number; status: 'play' | 'won' | 'lost'; why: string;
}
export type Ev =
  | { k: 'dot'; x: number; y: number; gold: boolean } | { k: 'moment'; kind: MKind }
  | { k: 'good'; kind: MKind; x: number; y: number; pts: number; streak: number } | { k: 'slip'; x: number; y: number }
  | { k: 'bad'; kind: MKind; x: number; y: number } | { k: 'dig' } | { k: 'treasure'; x: number; y: number; what: string }
  | { k: 'friend'; who: number; gift: 'paw' | 'time'; x: number; y: number } | { k: 'bump' } | { k: 'meet'; stop: Stop } | { k: 'leg' }
  | { k: 'won' } | { k: 'lost' };

export const SPEED = 5;
/** Length of a tram, in tiles. */
export const TRAM = 7;
export const LEASH = 1.9;
/** Rosie notices garbage or a kid inside this circle (drawn on the ground). */
export const AURA: Record<MKind, number> = { trash: 1.35, kid: 1.75 };
/** A beat at the start of a moment to see what is going on. */
export const BEAT = 0.35;
const BODY = 0.3;

export function newWalk(i: number, seed: number): Walk {
  const def = walkDef(i), rnd = mulberry32(seed * 131 + i * 7919 + 5);
  const A = DISTRICTS[def.district], start = A.start;
  const fromStart = distances(start);
  const spots: Pt[] = [];
  const open = (x: number, y: number) => [-1, 0, 1].every((a) => [-1, 0, 1].every((c) => !blocked(x + a, y + c)));
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) if (fromStart[idx(x, y)] > 4 && Math.hypot(x - A.x, y - A.y) < 75 && open(x, y)) spots.push({ x: x + 0.5, y: y + 0.5 });
  const pick = (ok: (p: Pt) => boolean): Pt => {
    let p = spots[0];
    for (let t = 0; t < 3000; t++) {
      p = spots[Math.floor(rnd() * spots.length)];
      if (ok(p)) break;
    }
    return { x: p.x, y: p.y };
  };

  const stops: Stop[] = [], dots: Dot[] = [], trash: Thing[] = [], kids: Kid[] = [], path: Pt[] = [];
  const gap = (p: Pt, list: Pt[], g: number) => list.every((z) => Math.hypot(z.x - p.x, z.y - p.y) > g);
  let at: Pt = start, nDog = 0;
  const who = FRIENDS.map((_, k) => ({ k, s: rnd() })).sort((a, b) => a.s - b.s);
  def.stops.forEach((kind, leg) => {
    const here = distances(at);
    const lo = 19 + Math.min(17, def.i) * 0.35;
    // the first stop of a far walk is on the way there; the rest are round and about the place itself
    const far = Math.hypot(A.x - start.x, A.y - start.y), way = leg === 0 && far > A.r + 8;
    const near = (p: Pt) => way ? Math.hypot(p.x - (A.x + start.x) / 2, p.y - (A.y + start.y) / 2) < 10 : Math.hypot(p.x - A.x, p.y - A.y) < A.r;
    const inReach = (q: number) => q > lo && (way || q < lo + 20 || (leg < 2 && q < 90));
    const to = kind === 'home' ? start : pick((p) => near(p) && inReach(here[idx(Math.floor(p.x), Math.floor(p.y))]) && gap(p, stops, 9));
    const line = route(at, to).map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
    stops.push({ ...to, kind, id: kind === 'dog' ? def.dogs[nDog++] : kind === 'friend' ? who[leg % who.length].k : Math.floor(rnd() * TREASURES.length), done: false });
    path.push(...line);
    line.forEach((p, k) => { if (k > 1 && k % 2 === 0 && k < line.length - 1) dots.push({ ...p, got: false, gold: false, leg }); });
    // things in the way, spread along the leg; some sit right on the trail, some beside it
    const n = def.trash + (line.length > 60 ? 1 : 0) + (kind === 'home' ? Math.min(1, def.kids) : def.kids);
    for (let j = 0; j < n; j++) {
      const isKid = j >= def.trash;
      const f = line[Math.min(line.length - 1, Math.max(4, Math.floor(line.length * ((j + 0.7 + rnd() * 0.3) / (n + 0.7)))))];
      if (!f) continue;
      const near: Pt[] = [];
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (!blocked(Math.floor(f.x + x), Math.floor(f.y + y))) near.push({ x: f.x + x, y: f.y + y });
      const p = near[Math.floor(rnd() * near.length)] ?? f;
      if (!gap(p, [...trash, ...kids], 3) || !gap(p, stops, 2.4) || Math.hypot(p.x - start.x, p.y - start.y) < 4) continue;
      if (isKid) kids.push({ ...p, gone: false, v: rnd(), vx: 0, vy: 0, turn: rnd() * 2, cry: 0, happy: 0 });
      else trash.push({ ...p, gone: false, v: rnd() });
    }
    at = to;
  });
  const normal = dots.length;
  for (let k = 0; k < def.gold; k++) {
    const golds = dots.slice(normal);
    dots.push({ ...pick((p) => path.some((z) => Math.hypot(z.x - p.x, z.y - p.y) < 6) && gap(p, path, 2.6) && gap(p, golds, 8)), got: false, gold: true, leg: -1 });
  }
  const scooters: Scooter[] = [], onWay = lanes.filter((l) => path.some((p) => Math.abs((l.axis === 'x' ? p.y : p.x) - l.pos) < 0.6));
  for (let k = 0; k < def.scooters && onWay.length; k++) {
    const l = onWay[k % onWay.length], on = path.filter((p) => Math.abs((l.axis === 'x' ? p.y : p.x) - l.pos) < 0.6), c = on[Math.floor(rnd() * on.length)], at0 = l.axis === 'x' ? c.x : c.y;
    const lane: Lane = { ...l, from: Math.max(l.from, at0 - 16), to: Math.min(l.to, at0 + 16) };
    scooters.push({ lane, p: lane.from + rnd() * (lane.to - lane.from), dir: rnd() < 0.5 ? 1 : -1, speed: 3.6 + rnd() * 1.6, x: -9, y: -9, v: rnd() });
  }
  // the light rail, one tram each way
  if (path.some((p) => p.x > DX + 40 && p.x < DX + 52)) RAILS.forEach((pos, k) => scooters.push({ tram: true, lane: { axis: 'y', pos, from: -8, to: H + 8 }, p: rnd() * H, dir: k ? -1 : 1, speed: 7, x: -9, y: -9, v: rnd() }));
  const clock = Math.round((path.length / SPEED) * def.pace + 8);
  return {
    def, seed, rnd, b: { x: start.x, y: start.y, fx: 0, fy: 1, moving: false, tx: start.x, ty: start.y, bx: 0, by: 0, buf: 0 }, r: { x: start.x + 0.7, y: start.y, fx: 1, speed: 0 },
    stops, leg: 0, dots, trash, kids, scooters, moment: null, calm: 1, stun: 0, safe: 0, dig: 0,
    clock, clock0: clock, paws: 3, score: 0, streak: 0, biscuits: 0, allBiscuits: normal,
    meet: null, meetCool: 0, status: 'play', why: '',
  };
}

export const stop = (w: Walk): Stop => w.stops[Math.min(w.leg, w.stops.length - 1)];
export function taskText(w: Walk): string {
  const s = stop(w);
  return s.kind === 'treasure' ? t('Follow the trail to a treasure', 'עוקבים אחרי השביל אל האוצר') : s.kind === 'friend' ? t(`Say hi to ${FRIENDS[s.id].name}`, `אומרים שלום ל${FRIENDS[s.id].name}`) : s.kind === 'dog' ? t(`Find ${DOGS[s.id].name} and play`, `מוצאים את ${DOGS[s.id].name} ומשחקים`) : DISTRICTS[w.def.district].home ? (previousWalk ? t('Take Rosie home', 'חוזרים עם רוזי הביתה') : t('Return to the meeting point', 'חוזרים לנקודת המפגש')) : t('Back to the car', 'חוזרים לאוטו');
}
export const starsFor = (w: Walk) => 1 + (w.paws >= 3 ? 1 : 0) + (w.biscuits >= w.allBiscuits * 0.8 ? 1 : 0);

/** Moves a body, sliding along whatever is in the way and rounding corners when it is nearly past them. */
function slide(p: Pt, dx: number, dy: number): void {
  const at = (x: number, y: number) => blocked(Math.floor(x), Math.floor(y));
  const hit = (x: number, y: number) => at(x - BODY, y - BODY) || at(x + BODY, y - BODY) || at(x - BODY, y + BODY) || at(x + BODY, y + BODY);
  if (dx) {
    if (!hit(p.x + dx, p.y)) p.x += dx;
    else if (Math.abs(dx) > Math.abs(dy)) {
      const c = Math.floor(p.y) + 0.5 - p.y, s = Math.sign(c) * Math.min(Math.abs(c), Math.abs(dx));
      if (!at(p.x + Math.sign(dx) * (BODY + 0.15), p.y) && !hit(p.x, p.y + s)) p.y += s;
    }
  }
  if (dy) {
    if (!hit(p.x, p.y + dy)) p.y += dy;
    else if (Math.abs(dy) > Math.abs(dx)) {
      const c = Math.floor(p.x) + 0.5 - p.x, s = Math.sign(c) * Math.min(Math.abs(c), Math.abs(dy));
      if (!at(p.x, p.y + Math.sign(dy) * (BODY + 0.15)) && !hit(p.x + s, p.y)) p.x += s;
    }
  }
}

/** One step at a time, like on the house map: finish the step, then look at the pad again. */
function stepBentzi(b: Walk['b'], dt: number, mx: number, my: number): void {
  // one way at a time; (ax, ay) is the other way the stick leans, for when the first is blocked
  const sx = Math.abs(mx) > 0.3 ? Math.sign(mx) : 0, sy = Math.abs(my) > 0.3 ? Math.sign(my) : 0, horiz = Math.abs(mx) >= Math.abs(my);
  let dx = horiz ? sx : 0, dy = horiz ? 0 : sy;
  const ax = horiz ? 0 : sx, ay = horiz ? sy : 0;
  if (dx || dy) { b.bx = dx; b.by = dy; b.buf = 0.16; }
  else if ((b.buf -= dt) > 0 && (b.bx !== b.fx || b.by !== b.fy)) { dx = b.bx; dy = b.by; }
  const rx = b.tx - b.x, ry = b.ty - b.y, shut = (x: number, y: number) => blocked(Math.floor(x), Math.floor(y));
  if (b.moving && (dx || dy) && dx * b.fx + dy * b.fy === 0 && (!rx || !ry)) {
    // a turn just after or just before a crossing cuts the corner instead of waiting for the next one
    const left = Math.abs(rx) + Math.abs(ry), back = left > 0.6 ? 1 : left < 0.4 ? 0 : -1, cx = b.tx - b.fx * back, cy = b.ty - b.fy * back;
    if (back >= 0 && !shut(cx + dx, cy + dy)) {
      b.tx = cx + dx;
      b.ty = cy + dy;
      b.fx = dx;
      b.fy = dy;
    }
  } else if (b.moving && (dx || dy) && dx === -b.fx && dy === -b.fy) { // turn back mid-step
    b.tx += dx;
    b.ty += dy;
    b.fx = dx;
    b.fy = dy;
  }
  let go = SPEED * dt;
  while (go > 0) {
    const ex = b.tx - b.x, ey = b.ty - b.y, l = Math.abs(ex) + Math.abs(ey);
    if (l > go) {
      b.x += Math.sign(ex) * Math.min(go, Math.abs(ex));
      b.y += Math.sign(ey) * Math.min(go, Math.abs(ey));
      b.moving = true;
      return;
    }
    b.x = b.tx;
    b.y = b.ty;
    go -= l;
    if (!dx && !dy) break;
    if (shut(b.x + dx, b.y + dy) && (ax || ay) && !shut(b.x + ax, b.y + ay)) { dx = ax; dy = ay; }
    b.fx = dx;
    b.fy = dy;
    if (shut(b.x + dx, b.y + dy)) break;
    b.tx = b.x + dx;
    b.ty = b.y + dy;
  }
  b.moving = false;
}

function nextLeg(w: Walk, ev: Ev[]): void {
  stop(w).done = true;
  w.leg++;
  w.calm = Math.max(w.calm, 1);
  ev.push({ k: 'leg' });
}

// ---------------------------------------------------------------- moments

function newGreen(w: Walk, m: Moment): void {
  const g = w.def.green;
  m.a = m.kind === 'trash' ? 0.12 + w.rnd() * (0.76 - g) : 0.93 - g;
  m.b = m.a + g;
}
function good(w: Walk, m: Moment, ev: Ev[]): void {
  w.streak++;
  const pts = Math.round((30 + 20 * (1 - m.p)) * Math.min(5, w.streak));
  w.score += pts;
  m.done = 'good';
  m.out = 0.8;
  ev.push({ k: 'good', kind: m.kind, x: w.r.x, y: w.r.y, pts, streak: w.streak });
}
/** Finger down. Trash: the tap. Kid: start holding. */
export function press(w: Walk): Ev[] {
  const ev: Ev[] = [], m = w.moment;
  if (!m || m.done || m.t < BEAT) return ev;
  if (m.kind === 'kid') m.holding = true;
  else if (m.needle >= m.a && m.needle <= m.b) good(w, m, ev);
  else {
    m.p += 0.34;
    newGreen(w, m);
    ev.push({ k: 'slip', x: w.r.x, y: w.r.y });
  }
  return ev;
}
/** Finger up. Kid: let go in the green. */
export function release(w: Walk): Ev[] {
  const ev: Ev[] = [], m = w.moment;
  if (!m || m.done || m.kind !== 'kid' || !m.holding) return ev;
  m.holding = false;
  if (m.needle >= m.a && m.needle <= m.b) good(w, m, ev);
  else {
    if (m.needle > 0.15) {
      m.p += 0.28;
      ev.push({ k: 'slip', x: w.r.x, y: w.r.y });
    }
    m.needle = 0;
  }
  return ev;
}
function stepMoment(w: Walk, m: Moment, dt: number, ev: Ev[]): void {
  const r = w.r;
  m.t += dt;
  r.speed = 0;
  if (m.done) {
    m.out -= dt;
    if (m.out <= 0) {
      if (m.done === 'good' && m.kind === 'kid') (m.target as Kid).happy = 3;
      w.moment = null;
      w.calm = 1.4;
      m.target.gone = true;
      if (w.status !== 'play') ev.push({ k: 'lost' });
    }
    return;
  }
  if (m.t < BEAT) return;
  m.p += dt / m.dur;
  const dx = m.target.x - r.x, dy = m.target.y - r.y, l = Math.hypot(dx, dy), end = m.kind === 'kid' ? 1 : 0.45;
  if (Math.abs(dx) > 0.1) r.fx = Math.sign(dx);
  if (l > end) {
    const go = Math.min(l - end, (l / (m.dur * Math.max(0.1, 1 - m.p))) * dt);
    r.x += (dx / l) * go;
    r.y += (dy / l) * go;
    r.speed = 1;
  }
  if (m.kind === 'trash') {
    const q = ((m.t - BEAT) * w.def.needle) % 2;
    m.needle = q < 1 ? q : 2 - q;
  } else if (m.holding) {
    m.needle += dt * w.def.needle * 0.95;
    if (m.needle >= 1) { // held too long: she wriggles free
      m.holding = false;
      m.needle = 0;
      m.p += 0.3;
      ev.push({ k: 'slip', x: r.x, y: r.y });
    }
  }
  if (m.p >= 1) {
    m.p = 1;
    m.done = 'bad';
    m.out = 1.2;
    w.streak = 0;
    w.paws--;
    ev.push({ k: 'bad', kind: m.kind, x: m.target.x, y: m.target.y });
    if (m.kind === 'kid') (m.target as Kid).cry = 4;
    if (w.paws <= 0) {
      w.status = 'lost';
      w.why = m.kind === 'trash' ? t('Rosie ate too much garbage', 'רוזי אכלה יותר מדי זבל') : t('Rosie barked at too many kids', 'רוזי נבחה על יותר מדי ילדים');
    }
  }
}

/** The play-date with `w.meet` is over. */
export function playDone(w: Walk, result: 'won' | 'lost' | 'skip'): Ev[] {
  const ev: Ev[] = [];
  if (!w.meet) return ev;
  w.meet = null;
  w.meetCool = 4;
  w.calm = 1.5;
  w.safe = 2;
  if (result === 'won') {
    w.score += 250;
    nextLeg(w, ev);
  } else if (result === 'lost' && --w.paws <= 0) {
    w.status = 'lost';
    w.why = t('Rosie is worn out', 'רוזי כבר עייפה');
    ev.push({ k: 'lost' });
  }
  return ev;
}

// ---------------------------------------------------------------- the walk

export function stepWalk(w: Walk, dt: number, mx: number, my: number): Ev[] {
  const ev: Ev[] = [];
  if (w.moment) {
    stepMoment(w, w.moment, dt, ev);
    return ev;
  }
  if (w.status !== 'play' || w.meet) return ev;
  const { b, r, rnd } = w, s = stop(w);
  for (const k of ['calm', 'stun', 'safe', 'meetCool'] as const) w[k] = Math.max(0, w[k] - dt);
  for (const z of w.kids) {
    z.cry = Math.max(0, z.cry - dt);
    z.happy = Math.max(0, z.happy - dt);
  }

  if (w.dig > 0) { // Rosie digs; nothing else happens
    w.dig -= dt;
    r.speed = 0;
    b.moving = false;
    if (w.dig <= 0) {
      w.dig = 0;
      w.score += 100;
      ev.push({ k: 'treasure', x: s.x, y: s.y, what: TREASURES[s.id] });
      nextLeg(w, ev);
    }
    return ev;
  }

  w.clock -= dt;
  if (w.clock <= 0) {
    w.clock = 0;
    w.status = 'lost';
    w.why = t('Out of time', 'נגמר הזמן');
    ev.push({ k: 'lost' });
    return ev;
  }

  // Bentzi, and Rosie a little ahead of him
  if (w.stun <= 0) stepBentzi(b, dt, mx, my);
  else b.moving = false;
  const gx = b.x + b.fx * 0.9 - b.fy * 0.4, gy = b.y + b.fy * 0.9 + b.fx * 0.4;
  let dx = gx - r.x, dy = gy - r.y, l = Math.hypot(dx, dy);
  const px = r.x, py = r.y;
  if (l > 0.12) slide(r, (dx / l) * Math.min(l, 7 * dt), (dy / l) * Math.min(l, 7 * dt));
  dx = r.x - b.x;
  dy = r.y - b.y;
  l = Math.hypot(dx, dy);
  if (l > LEASH) {
    r.x -= (dx / l) * (l - LEASH);
    r.y -= (dy / l) * (l - LEASH);
  }
  if (Math.abs(r.x - px) > 0.2 * dt) r.fx = Math.sign(r.x - px);
  r.speed = Math.hypot(r.x - px, r.y - py) / Math.max(dt, 1e-4);

  // biscuits: only this leg's trail is out
  for (const z of w.dots)
    if (!z.got && (z.gold || z.leg === w.leg) && Math.min(Math.hypot(z.x - b.x, z.y - b.y), Math.hypot(z.x - r.x, z.y - r.y)) < 0.8) {
      z.got = true;
      w.score += z.gold ? 60 : 10;
      if (!z.gold) w.biscuits++;
      ev.push({ k: 'dot', x: z.x, y: z.y, gold: z.gold });
    }

  // arriving
  const dB = Math.hypot(s.x - b.x, s.y - b.y), dR = Math.hypot(s.x - r.x, s.y - r.y);
  if (s.kind === 'home' ? dB < 1.1 : Math.min(dB, dR) < 1.15) {
    if (s.kind === 'treasure') {
      w.dig = 1.1;
      ev.push({ k: 'dig' });
      return ev;
    }
    if (s.kind === 'home') {
      w.status = 'won';
      w.score += Math.round(w.clock) * 3 + w.paws * 50;
      ev.push({ k: 'won' });
      return ev;
    }
    if (s.kind === 'friend') {
      const gift = w.paws < 3 ? 'paw' : 'time';
      if (gift === 'paw') w.paws++;
      else w.clock += 12;
      w.score += 50;
      ev.push({ k: 'friend', who: s.id, gift, x: s.x, y: s.y });
      nextLeg(w, ev);
    } else if (w.meetCool <= 0) {
      w.meet = s;
      ev.push({ k: 'meet', stop: s });
      return ev;
    }
  }

  // something catches Rosie's eye
  if (w.calm <= 0 && w.stun <= 0) {
    for (const kind of ['trash', 'kid'] as const) {
      const z = (kind === 'trash' ? w.trash : w.kids).find((q) => !q.gone && Math.hypot(q.x - r.x, q.y - r.y) < AURA[kind]);
      if (!z) continue;
      const mo: Moment = { kind, target: z, p: 0, dur: kind === 'trash' ? w.def.trashTime : w.def.kidTime, t: 0, needle: 0, a: 0, b: 0, holding: false, done: '', out: 0 };
      newGreen(w, mo);
      w.moment = mo;
      b.moving = false;
      ev.push({ k: 'moment', kind });
      return ev;
    }
  }

  // kids potter about a small patch
  for (const z of w.kids) {
    if (z.cry > 0 || z.happy > 0) continue;
    z.turn -= dt;
    if (z.turn <= 0) {
      z.turn = 0.8 + rnd() * 1.6;
      const a = rnd() * Math.PI * 2, go = rnd() < 0.6 ? 0.9 : 0;
      z.vx = Math.cos(a) * go;
      z.vy = Math.sin(a) * go;
    }
    const nx = z.x + z.vx * dt, ny = z.y + z.vy * dt;
    if (!blocked(Math.floor(nx), Math.floor(ny))) { z.x = nx; z.y = ny; }
    else z.turn = 0;
  }

  // scooters
  for (const c of w.scooters) {
    c.p += c.dir * c.speed * dt;
    if (c.tram && (c.p > c.lane.to || c.p < c.lane.from)) c.p = c.dir > 0 ? c.lane.from : c.lane.to;
    if (c.p > c.lane.to) { c.p = c.lane.to; c.dir = -1; }
    if (c.p < c.lane.from) { c.p = c.lane.from; c.dir = 1; }
    c.x = c.lane.axis === 'x' ? c.p : c.lane.pos + (c.tram ? 0 : c.dir * 0.4);
    c.y = c.lane.axis === 'y' ? c.p : c.lane.pos + c.dir * 0.4;
    const hit = c.tram ? Math.abs(c.x - b.x) < 0.85 && Math.abs(c.y - b.y) < TRAM / 2 + 0.2 : Math.hypot(c.x - b.x, c.y - b.y) < 0.55;
    if (c.tram && hit) { // knocked clear of the rails
      b.x = b.tx = DX + (c.x < DX + 46 ? 44.5 : 47.5);
      b.y = b.ty = Math.floor(b.y) + 0.5;
    }
    if (w.safe <= 0 && hit) {
      w.stun = 0.9;
      w.safe = 3;
      w.clock = Math.max(0.5, w.clock - 5);
      ev.push({ k: 'bump' });
    }
  }
  return ev;
}
