/** Fictional neighborhood for the migration build. */
import { t } from '../../shared/kidsMode';
export const W = 220;
export const H = 212;
/** Map origin in game tiles. */
export const DX = 70;
export const DY = 50;

export const G = { GRASS: 0, PAVE: 1, ROAD: 2, SAND: 3, COBBLE: 4, SEA: 5, DIRT: 6, DOCK: 7, YARD: 8, BIKE: 9, HEDGE: 10, POND: 11, RAIL: 12 } as const;

export type PropKind = 'tree' | 'palm' | 'bench' | 'stall' | 'umbrella' | 'lamp' | 'boat' | 'fountain' | 'slide' | 'bush' | 'crate' | 'pot' | 'car';
export interface Prop { kind: PropKind; x: number; y: number; w: number; h: number; v: number }
export interface Building { x: number; y: number; w: number; h: number; v: number; home?: boolean; shop?: boolean; big?: boolean; stadium?: boolean; tower?: boolean }
export interface Pt { x: number; y: number }
/** A straight line that scooters ride along. */
export interface Lane { axis: 'x' | 'y'; pos: number; from: number; to: number }

/** The parts of the neighbourhood a walk can head for: the middle of each and how far it spreads. */
const at = (x: number, y: number): Pt => ({ x: x + DX, y: y + DY });
export interface District extends Pt { name: string; r: number; start: Pt; home: boolean }
const near = (name: string, x: number, y: number, r: number): District => ({ name, ...at(x, y), r, start: at(74.5, 64.5), home: true });
/** Too far to walk from home: Bentzi parks the car there, and the walk starts and ends at it. */
const far = (name: string, x: number, y: number, r: number, sx: number, sy: number): District => ({ name, ...at(x, y), r, start: at(sx, sy), home: false });
export const DISTRICTS: District[] = [
  near(t('Oak Street', 'רחוב האלון'), 75, 60, 24), near(t('North Park', 'הפארק הצפוני'), 110, 28, 28),
  near(t('The Boulevard', 'השדרה'), 45, 71, 26), near(t('Canal Garden', 'גן התעלה'), 114, 115, 30),
  near(t('South Park', 'הפארק הדרומי'), 82, 140, 24), near(t('The Little Lanes', 'הסמטאות הקטנות'), 20, 85, 27),
  far(t('West Town', 'העיר המערבית'), -25, 50, 27, -19.5, 74.5), far(t('The Arena', 'האצטדיון'), 102, -9, 26, 84.5, -5.5),
  far(t('The Market', 'השוק'), 17, -25, 24, 34.5, -12.5), far(t('The Beach', 'חוף הים'), -46, 28, 38, -43.5, 57.5),
];
/** Start tile. */
export const HOME: Pt = at(74.5, 64.5);
/** The light rail runs up and down the middle of the boulevard, on two tracks. */
export const RAILS = [DX + 45.5, DX + 46.5];

export function mulberry32(a: number) {
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { state: () => a >>> 0 });
}

export const ground = new Uint8Array(W * H).fill(G.YARD);
export const solid = new Uint8Array(W * H);
const reserved = new Uint8Array(W * H);
export const props: Prop[] = [];
export const buildings: Building[] = [];
export const lanes: Lane[] = [];
/** A street sign on the pavement: never in the way. */
export interface Sign extends Pt { he: string; en: string; park: boolean }
export const signs: Sign[] = [];
export const idx = (x: number, y: number) => y * W + x;

(function build() {
  const rnd = mulberry32(2026);
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const inside = (x: number, y: number) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
  const fill = (px: number, py: number, w: number, h: number, g: number, res = true, blk = 0) => {
    const x = px + DX, y = py + DY;
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        if (!inside(i, j)) continue;
        const k = idx(i, j);
        ground[k] = g;
        solid[k] = blk;
        if (res) reserved[k] = 1;
      }
  };
  const free = (x: number, y: number, w: number, h: number, m: number) => {
    for (let j = y - m; j < y + h + m; j++)
      for (let i = x - m; i < x + w + m; i++) {
        if (!inside(i, j)) return false;
        const k = idx(i, j);
        if (solid[k] || (reserved[k] && i >= x && i < x + w && j >= y && j < y + h)) return false;
      }
    return true;
  };
  const prop = (kind: PropKind, x: number, y: number, w = 1, h = 1, blk = true, m = 0): boolean => {
    if (!free(x, y, w, h, m)) return false;
    place(kind, x, y, w, h, blk);
    return true;
  };
  const put = (kind: PropKind, x: number, y: number, w = 1, h = 1, blk = true) => place(kind, x + DX, y + DY, w, h, blk);
  const place = (kind: PropKind, x: number, y: number, w = 1, h = 1, blk = true) => {
    props.push({ kind, x, y, w, h, v: rnd() });
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { reserved[idx(i, j)] = 1; if (blk) solid[idx(i, j)] = 1; }
  };
  const building = (b: Omit<Building, 'v'>) => house({ ...b, x: b.x + DX, y: b.y + DY });
  const house = (b: Omit<Building, 'v'>) => {
    buildings.push({ ...b, v: rnd() });
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) { solid[idx(i, j)] = 1; reserved[idx(i, j)] = 1; }
  };

  // Fictional grid. The supplied coordinates are game tiles and do not map to a real neighborhood.
  type S = [axis: 'x' | 'y', c: number, from: number, to: number];
  const horizontal = [-32, -13, 7, 24, 43, 64, 86, 108, 128, 149];
  const vertical = [-40, -21, -3, 19, 45, 73, 101, 126];
  const streets: S[] = [
    ...horizontal.map((y): S => ['x', y, -51, 145]),
    ...vertical.map((x): S => ['y', x, -49, 159]),
  ];
  fill(-69, -49, 9, 210, G.SEA, true, 1);
  fill(-60, -49, 9, 210, G.SAND, false);
  fill(-51, -49, 4, 210, G.PAVE);
  fill(-47, -49, 2, 210, G.BIKE);
  for (const [x,y] of [[109, 27], [113, 112], [81, 139], [5, 40], [-15, -28]]) {
    fill(x - 6, y - 4, 12, 9, G.GRASS);
    fill(x - 3, y, 7, 1, G.DIRT);
  }
  for (const g of [G.PAVE, G.ROAD]) {
    const m = g === G.PAVE ? 2 : 1;
    for (const [a,c,f,t] of streets) {
      if (a === 'x') fill(f,c-m,t-f+1,2*m+1,g);
      else fill(c-m,f,2*m+1,t-f+1,g);
    }
  }
  fill(45,-49,2,210,G.RAIL);
  for (const y of horizontal) fill(44,y-1,4,3,G.PAVE);
  building({ x: 76, y: 56, w: 6, h: 5, home: true });
  building({ x: 105, y: -29, w: 15, h: 12, stadium: true });
  building({ x: 12, y: -23, w: 3, h: 4, tower: true });
  for (const d of DISTRICTS) if (!d.home) place('car', Math.floor(d.start.x) + 2, Math.floor(d.start.y), 2, 1);

  // ---- rows of houses wherever there is room
  for (let y = 2; y < H - 5; y++)
    for (let x = 2; x < W - 4; x++) {
      const lx = x - DX, ly = y - DY;
      if ((lx > 137 && (ly > 97 || ly < 10)) || lx < -47 && ly > -8) continue;
      const old = ly < -13 && lx < 31, w = ri(4, old ? 5 : 7), h = ri(3, old ? 4 : 5), shop = (lx > 38 && lx < 57) || (lx > -22 && lx < -8) || old;
      for (const [a, b] of [[w, h], [5, 4], [4, 3], [3, 3]]) {
        if (!free(x, y, a, b, 1) || (ground[idx(x, y)] !== G.YARD && ground[idx(x, y)] !== G.COBBLE)) continue;
        if (rnd() < (old && lx > -10 ? 0.45 : 0.9)) house({ x, y, w: a, h: b, shop });
        break;
      }
    }

  // ---- trees, benches, pots
  for (let y = 3; y < H - 3; y += 4) for (const x of [41, 50]) if (ground[idx(x + DX, y)] === G.PAVE && ground[idx((x === 41 ? 40 : 51) + DX, y)] !== G.PAVE) place('tree', x + DX, y);
  const unres = (x: number, y: number, g: number) => inside(x, y) && ground[idx(x, y)] === g && !solid[idx(x, y)];
  const scatter = (kind: PropKind, g: number, n: number, m: number, w = 1) => {
    for (let t = 0, c = 0; t < n * 20 && c < n; t++) {
      const x = ri(2, W - 4), y = ri(2, H - 3);
      let ok = true;
      for (let j = -m; j <= m; j++) for (let i = -m; i < w + m; i++) if (!unres(x + i, y + j, g)) ok = false;
      if (ok) { place(kind, x, y, w, 1); c++; }
    }
  };
  scatter('tree', G.GRASS, 230, 1);
  scatter('umbrella', G.SAND, 40, 1);
  scatter('stall', G.COBBLE, 60, 1, 2);
  scatter('crate', G.COBBLE, 30, 1);
  for (let y = 4; y < H; y += 6) if (ground[idx(DX - 52, y)] === G.PAVE) place('palm', DX - 52, y);
  scatter('bench', G.GRASS, 26, 1, 2);
  scatter('bush', G.GRASS, 40, 1);
  scatter('tree', G.YARD, 90, 1);
  for (let t = 0; t < 1300; t++) prop('pot', ri(2, W - 3), ri(2, H - 3), 1, 1, true, 0);
  for (let t = 0; t < 40; t++) { const x = DX + ri(51, 60), y = ri(2, H - 3); if (ground[idx(x, y)] === G.YARD) prop('crate', x, y); }

  // ---- the edge of the world
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!inside(x, y)) { ground[idx(x, y)] = G.HEDGE; solid[idx(x, y)] = 1; }
  // nothing may block a street
  for (let p = props.length - 1; p >= 0; p--) {
    const q = props[p], g = ground[idx(q.x, q.y)];
    if (q.kind === 'pot' && (g === G.PAVE || g === G.ROAD)) { solid[idx(q.x, q.y)] = 0; props.splice(p, 1); }
  }

  // anything a walker could never reach becomes hedge, so nothing can spawn there
  const seen = new Uint8Array(W * H);
  const q = [idx(Math.floor(HOME.x), Math.floor(HOME.y))];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++)
    for (const n of [q[h] - 1, q[h] + 1, q[h] - W, q[h] + W])
      if (n >= 0 && n < W * H && !seen[n] && !solid[n]) { seen[n] = 1; q.push(n); }
  for (let k = 0; k < W * H; k++) if (!solid[k] && !seen[k]) { solid[k] = 1; ground[k] = G.HEDGE; }

  const lamps: Pt[] = [];
  for (let t = 0; t < 14000; t++) { // street lamps, never solid
    const x = ri(1, W - 2), y = ri(1, H - 2), g = ground[idx(x, y)];
    if (!solid[idx(x, y)] && (g === G.PAVE || g === G.COBBLE || g === G.DIRT) && !lamps.some((p) => Math.abs(p.x - x) < 7 && Math.hypot(p.x - x, p.y - y) < 7)) {
      lamps.push({ x, y });
      props.push({ kind: 'lamp', x, y, w: 1, h: 1, v: rnd() });
    }
  }

  streets.forEach(([axis, c, f, end], index) => {
    for (let k = f + 8; k < end - 5; k += 10) {
      const x = DX + (axis === 'x' ? k : c - 2), y = DY + (axis === 'x' ? c - 2 : k);
      if (!solid[idx(x,y)] && ground[idx(x,y)] === G.PAVE)
        signs.push({x:x+.5,y:y+.7,he:t('', `${axis === 'x' ? 'רחוב' : 'שדרה'} ${index+1}`),en:`${axis === 'x' ? 'Street' : 'Avenue'} ${index+1}`,park:false});
    }
  });
  // no lamp in front of a sign
  for (let p = props.length - 1; p >= 0; p--) if (props[p].kind === 'lamp' && signs.some((q) => Math.abs(q.x - props[p].x - 0.5) < 2 && Math.abs(q.y - props[p].y) < 2.5)) props.splice(p, 1);
  for (const [a, c, f, t] of streets) if (t - f > 22) lanes.push({ axis: a, pos: c + 0.5 + (a === 'x' ? DY : DX), from: f + (a === 'x' ? DX : DY), to: t + (a === 'x' ? DX : DY) });
  lanes.push({ axis: 'y', pos: DX + 44, from: 2, to: H - 2 }, { axis: 'y', pos: DX + 48, from: 2, to: H - 2 });
})();

export const blocked = (x: number, y: number): boolean => x < 0 || y < 0 || x >= W || y >= H || solid[idx(x, y)] === 1;

const queue = new Int32Array(W * H);
const STEP = [1, -1, W, -W];
/** Distance in steps from a tile to everywhere (4-way), -1 where unreachable. */
export function distances(from: Pt): Int32Array {
  const out = new Int32Array(W * H).fill(-1);
  const s = idx(Math.floor(from.x), Math.floor(from.y));
  out[s] = 0;
  queue[0] = s;
  // the outermost ring of the world is all hedge, so k +- 1 and k +- W never leave the grid
  for (let h = 0, end = 1; h < end; h++) {
    const k = queue[h], d = out[k] + 1;
    for (let j = 0; j < 4; j++) {
      const n = k + STEP[j];
      if (!solid[n] && out[n] < 0) { out[n] = d; queue[end++] = n; }
    }
  }
  return out;
}
/** A yard or a lawn costs more than a street, so trails keep to streets and paths. */
const cost = (k: number) => (ground[k] === G.YARD ? 3 : ground[k] === G.GRASS || ground[k] === G.RAIL ? 2 : 1);

/** Like distances, but along streets where it can (smaller is nearer). */
export function walkCost(to: Pt): Int32Array {
  const out = new Int32Array(W * H).fill(1 << 28), bucket: number[][] = [[]];
  const s = idx(Math.floor(to.x), Math.floor(to.y));
  out[s] = 0;
  bucket[0].push(s);
  for (let d = 0; d < bucket.length; d++)
    for (const k of bucket[d] ?? []) {
      if (out[k] !== d) continue;
      const nd = d + cost(k);
      for (let j = 0; j < 4; j++) {
        const n = k + STEP[j];
        if (!solid[n] && nd < out[n]) { out[n] = nd; (bucket[nd] ??= []).push(n); }
      }
    }
  return out;
}
/** Tiles from `a` to `b` (both ends included), or [] when there is no way. Prefers keeping its direction. */
export function route(a: Pt, b: Pt): Pt[] {
  const c = walkCost(b);
  let x = Math.floor(a.x), y = Math.floor(a.y), pd = 0;
  if (c[idx(x, y)] >= 1 << 28) return [];
  const out = [{ x, y }];
  while (c[idx(x, y)] > 0) {
    const k = idx(x, y);
    let best = pd, bv = c[k + pd] && pd ? c[k + pd] + cost(k + pd) : 1 << 29;
    if (pd && c[k + pd] === 0) bv = 0;
    if (pd && solid[k + pd]) bv = 1 << 29;
    for (const s of STEP) if (!solid[k + s] && c[k + s] < 1 << 28) { const v = c[k + s] === 0 ? 0 : c[k + s] + cost(k + s); if (v < bv) { bv = v; best = s; } }
    pd = best;
    const n = k + best;
    x = n % W;
    y = Math.floor(n / W);
    out.push({ x, y });
    if (out.length > 2000) return [];
  }
  return out;
}
