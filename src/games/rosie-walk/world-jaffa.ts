/** Public Yafo landmarks and hand-drawn game terrain, not a navigable real-world map.
 * Street layout after OpenStreetMap (© OpenStreetMap contributors, ODbL).
 */
import { t } from '../../shared/kidsMode';
export const W = 220;
export const H = 212;
/** Tile offset used by the terrain designer. */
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
/** Fictional walk meetup inside the public park; no private home location is represented. */
export const HOME: Pt = at(115.5, 86.5);
export interface District extends Pt { name: string; r: number; start: Pt; home: boolean }
const near = (name: string, x: number, y: number, r: number): District => ({ name, ...at(x, y), r, start: HOME, home: true });
/** Other districts: Bentzi parks the car there, and the walk starts and ends at it. */
const far = (name: string, x: number, y: number, r: number, sx: number, sy: number): District => ({ name, ...at(x, y), r, start: at(sx, sy), home: false });
export const DISTRICTS: District[] = [
  near(t('Around the park', 'סביב הפארק'), 110, 86, 24),
  near(t('Nuzha Park', 'פארק נוזהה'), 115, 88, 17),
  near(t('The Boulevard', 'השדרה'), 48, 66, 19),
  near(t('Nahal Sorek Garden', 'גן נחל שורק'), 105, 122, 18),
  near(t('Davidoff Park', 'פארק דוידוף'), 82, 149, 24),
  near(t('The Little Lanes', 'הסמטאות הקטנות'), 22, 74, 24),
  far(t('Ajami', 'עג׳מי'), -26, 66, 24, -13.5, 88.5),
  far(t('Bloomfield Stadium', 'אצטדיון בלומפילד'), 100, -11, 25, 88.5, -8.5),
  far(t('Flea Market', 'שוק הפשפשים'), 14, -24, 24, 31.5, -11.5),
  far(t('Beach and Old Port', 'החוף והנמל הישן'), -51, 40, 40, -44.5, 66.5),
];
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

  // ---- lawns and gardens
  fill(109, 84, 15, 15, G.GRASS); // Nuzha Park
  fill(104, 118, 7, 15, G.GRASS); // Nahal Sorek Garden
  fill(50, 144, 79, 17, G.GRASS); // Davidoff Park, with its corner up to the east
  fill(108, 135, 21, 10, G.GRASS);
  fill(51, 114, 26, 5, G.GRASS); // school lawn
  fill(64, 114, 13, 21, G.GRASS);
  fill(51, 54, 7, 5, G.GRASS);
  fill(35, 18, 6, 19, G.GRASS);
  fill(2, 49, 12, 8, G.GRASS);
  fill(4, 97, 20, 10, G.GRASS);
  fill(4, 82, 6, 8, G.SAND); // dog park
  fill(3, 107, 4, 26, G.GRASS);
  fill(138, -49, 11, 210, G.GRASS, false);
  // the west: sea, sand, the promenade, the old port, and the cobbles of the flea market
  fill(-69, -49, 9, 210, G.SEA, true, 1);
  fill(-60, -6, 8, 166, G.SAND, false);
  for (let y = -6; y < 160; y++) if (Math.sin(y * 0.45) > 0.1) fill(-60, y, Math.sin(y * 0.45) > 0.7 ? 2 : 1, 1, G.SEA, true, 1);
  fill(-52, -6, 5, 166, G.PAVE);
  fill(-50, -6, 2, 166, G.BIKE);
  fill(-60, -49, 42, 43, G.COBBLE, false);
  fill(-60, -49, 5, 43, G.DOCK);
  for (const y of [-40, -26, -13]) fill(-66, y, 7, 3, G.DOCK);
  fill(-9, -34, 39, 20, G.COBBLE, false);
  fill(90, -35, 37, 22, G.PAVE, false); // round the stadium
  fill(-42, 118, 22, 16, G.GRASS); // Givat Aliya hill
  fill(106, -8, 18, 14, G.GRASS);

  // ---- streets: pavements first, then the roads inside them
  type S = [axis: 'x' | 'y', c: number, from: number, to: number];
  const streets: S[] = [
    ['x', 13, 1, 148], ['x', 51, 49, 92], ['x', 69, 59, 92], ['x', 81, 59, 120], ['x', 92, 12, 94], ['x', 139, 49, 94], ['x', 69, 92, 108],
    ['x', 28, 49, 66], ['x', 40, 49, 74], ['x', 38, 88, 116], ['x', 115, 92, 128], ['x', 126, 111, 123], ['x', 130, 83, 92], ['x', 123, 92, 100],
    ['x', 132, 1, 32], ['x', 98, 126, 148], ['x', 50, 10, 33],
    ['y', 78, 69, 92], ['y', 59, 51, 81], ['y', 92, 54, 139], ['y', 88, 13, 54], ['y', 75, 92, 113], ['y', 83, 116, 130], ['y', 114, 38, 81],
    ['y', 108, 58, 81], ['y', 126, 94, 115], ['y', 121, 115, 126], ['y', 99, 123, 134], ['y', 64, 28, 51], ['y', 72, 28, 40],
    ['y', 12, 50, 94], ['y', 32, 48, 160], ['y', 19, 13, 41], ['y', 142, 13, 160], ['y', 4, 13, 50],
    ['x', 41, 4, 32], ['y', 32, 41, 50], ['x', 157, 32, 43],
    // further out
    ['x', -37, -18, 128], ['x', -12, -46, 128], ['x', 13, -46, 1], ['x', 41, -46, 4], ['x', 92, -46, 12], ['x', 132, -46, 1], ['x', 157, -46, 32],
    ['y', -14, -37, 157], ['y', -46, -12, 157], ['y', 88, -48, 13], ['y', 64, -37, 13], ['y', 30, -37, 13], ['y', 128, -37, 13], ['y', 110, -12, 13],
    ['x', 112, -46, -14], ['x', 66, -46, -14],
  ];
  const heine = 131;
  for (const g of [G.PAVE, G.ROAD]) {
    const m = g === G.PAVE ? 2 : 1;
    for (const [a, c, f, t] of streets) {
      if (a === 'x') fill(f - (m - 1), c - m, t - f + 1 + 2 * (m - 1), m * 2 + 1, g);
      else fill(c - m, f - (m - 1), m * 2 + 1, t - f + 1 + 2 * (m - 1), g);
    }
    fill(heine - m, -49, 6 + m * 2, 210, g); // the big road on the east
    fill(41 + (m === 1 ? 2 : 0), -49, m === 1 ? 6 : 10, 210, g); // the boulevard
  }
  for (const [a, c, f, t] of streets) { // crossroads stay open road
    for (const [b, d, g, u] of streets) if (a === 'x' && b === 'y' && d >= f && d <= t && c >= g && c <= u) fill(d - 1, c - 1, 3, 3, G.ROAD);
  }
  fill(45, -49, 2, 210, G.RAIL);
  fill(134, -49, 1, 210, G.GRASS);
  // crossings over the rails and the big road
  for (const y of [-37, -12, 13, 51, 69, 92, 139]) { fill(43, y - 1, 2, 3, G.PAVE); fill(47, y - 1, 2, 3, G.PAVE); }
  // the little pedestrian lanes in the west
  for (const y of [57, 63, 69, 75, 81, 87]) fill(14, y, 17, 2, G.COBBLE);
  fill(22, 57, 2, 34, G.COBBLE);
  for (const y of [-2, 4, 20, 27, 34, 48, 55, 61, 73, 79, 85, 99, 105]) fill(-43, y, 28, 2, G.COBBLE); // Ajami
  for (const x of [-36, -28, -21]) fill(x, -9, 2, 120, G.COBBLE, true);
  for (const [a, c, f2, t2] of streets) if (a === 'x' && f2 < -14) fill(f2, c - 1, t2 - f2, 3, G.ROAD);
  for (const y of [-44, -31, -18]) fill(-55, y, 42, 2, G.COBBLE); // the old port and the flea market
  for (const x of [-47, -38, -29, -21]) fill(x, -48, 2, 40, G.COBBLE);
  for (const y of [-29, -22]) fill(-12, y, 42, 3, G.COBBLE);
  for (const x of [-3, 8, 19]) fill(x, -35, 3, 22, G.COBBLE);

  // ---- roundabouts
  for (const [x, y] of [[92, 54], [26, 41], [12, 94]] as const) {
    for (let j = -5; j <= 5; j++)
      for (let i = -5; i <= 5; i++) {
        const d = Math.hypot(i, j);
        if (d < 5.4) fill(x + i, y + j, 1, 1, d > 4.3 ? G.PAVE : d > 1.6 ? G.ROAD : G.GRASS);
      }
    put('tree', x, y);
  }

  // ---- paths in the parks
  fill(-34, 124, 14, 2, G.DIRT); fill(-32, 118, 2, 16, G.DIRT); fill(106, -1, 18, 2, G.DIRT); fill(114, -8, 2, 14, G.DIRT);
  put('slide', 119, 2, 2, 2);
  const path = (x: number, y: number, w: number, h: number) => fill(x, y, w, h, G.DIRT);
  path(115, 83, 2, 16); path(109, 91, 15, 2); fill(119, 85, 4, 4, G.SAND); put('slide', 120, 86, 2, 2);
  path(107, 118, 2, 15); path(104, 125, 7, 2);
  path(50, 150, 79, 3); path(62, 141, 3, 20); path(86, 141, 3, 20); path(110, 135, 3, 26); path(50, 158, 79, 2);
  fill(71, 154, 8, 3, G.POND, true, 1); fill(95, 145, 6, 4, G.SAND); put('slide', 97, 146, 2, 2); put('fountain', 100, 154, 3, 3);
  path(69, 112, 3, 25); path(51, 116, 26, 2);
  path(4, 101, 20, 2); path(6, 49, 2, 8); path(4, 107, 2, 26);

  // ---- public buildings
  building({ x: 21, y: 17, w: 14, h: 8, big: true }); // the hospital
  building({ x: 22, y: 27, w: 11, h: 7, big: true });
  building({ x: 101, y: 46, w: 8, h: 6, big: true }); // the culture centre
  building({ x: 53, y: 121, w: 9, h: 5, big: true }); // the school
  building({ x: 53, y: 129, w: 9, h: 5, big: true });

  building({ x: 96, y: -33, w: 25, h: 18, stadium: true });
  building({ x: 10, y: -19, w: 3, h: 4, tower: true }); // the clock tower
  for (const d of DISTRICTS) if (!d.home) place('car', Math.floor(d.start.x) + 2, Math.floor(d.start.y), 2, 1);
  for (const [x, y] of [[-65, -35], [-64, -21], [-66, 10], [-64, 52], [-66, 96], [-65, 130]]) put('boat', x, y, 3, 2, false);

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

  // street signs: [he, en, axis, centre, places along it]. The little pedestrian lanes have their sign at the east end.
  const names: [string, string, 'x' | 'y', number, number[]][] = [
    ['ד"ר ארליך', 'Dr. Ehrlich', 'x', 13, [9, 30]], ['נס לגויים', 'Nes LaGoyim', 'x', 13, [56, 84, 112]],
    ['שדרות ירושלים', 'Jerusalem Blvd', 'y', 43, [10, 36, 56, 73, 97, 122, 146]], ['שדרות ירושלים', 'Jerusalem Blvd', 'y', 52, [24, 47, 64, 87, 110, 136]],
    ['וכטנגוב', 'Vakhtangov', 'x', 51, [54, 78]], ['וכטנגוב', 'Vakhtangov', 'y', 59, [64, 76]], ['איסקוב', 'Isakov', 'x', 92, [54, 70, 85]],
    ['בת עין', 'Bat Ayin', 'x', 92, [20, 37]], ['באר שבע', "Be'er Sheva", 'y', 92, [64, 88, 106, 128]], ['עזה', 'Aza', 'y', 88, [20, 34, 47]],
    ["סג'רה", 'Sejera', 'y', 75, [97, 108]], ['נחל שורק', 'Nahal Sorek', 'x', 115, [98, 119]], ['נחל הבשור', 'Nahal HaBesor', 'x', 139, [56, 72, 86]],
    ['נחל עוז', 'Nahal Oz', 'y', 83, [120]], ['אשדוד', 'Ashdod', 'y', 108, [63]], ['אשדוד', 'Ashdod', 'x', 69, [99]], ['הגיחון', 'HaGihon', 'y', 121, [118]],
    ['אנדריוס', 'Andrews', 'x', 28, [54]], ['רוזנבלט', 'Rosenblatt', 'x', 40, [54, 66]], ['היינריך היינה', 'Heinrich Heine', 'y', 131, [28, 60, 90, 120, 148]],
    ['ילדי טהרן', 'Yaldei Teheran', 'y', 78, [75, 87]],
    ['יפת', 'Yefet', 'y', -14, [-24, 2, 30, 60, 84, 112, 140]], ['קדם', 'Kedem', 'y', -46, [10, 50, 80, 120, 148]], ["דרך שלמה", 'Derekh Shlomo', 'x', -37, [0, 36, 58, 100]],
    ['חבר הלאומים', 'Hever HaLeumim', 'x', -12, [-30, 20, 72, 118]], ['הדולפין', 'HaDolphin', 'x', 41, [-30]], ['עזה', 'Aza', 'y', 88, [-28, -6]],
    ['צהלון הרופא', 'Tsahalon HaRofe', 'y', 12, [66, 80]], ['ציהתל"י', 'Tsihatli', 'y', 32, [72, 88, 110]],
    ['הרב מויטבסק', 'HaRav MiVitebsk', 'x', 59, [25]], ['חידושי הרי"ם', 'Hidushei HaRim', 'x', 71, [25]], ['הרב מקוצק', 'HaRav MiKotzk', 'x', 83, [25]],
  ];
  for (const [he, en, axis, c, ats] of names)
    for (const at0 of ats)
      for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
        const x = DX + (axis === 'x' ? at0 + d : c - 2), y = DY + (axis === 'x' ? c - 2 : at0 + d), g = ground[idx(x, y)];
        if (solid[idx(x, y)] || (g !== G.PAVE && g !== G.COBBLE)) continue;
        signs.push({ x: x + 0.5, y: y + 0.7, he, en, park: false });
        break;
      }
  for (const [he, en, x, y] of [['פארק נוזהה', 'Nuzha Park', 113, 85], ['גן נחל שורק', 'Nahal Sorek Garden', 105, 119], ['פארק דוידוף', 'Davidoff Park', 60, 147], ['פארק דוידוף', 'Davidoff Park', 89, 147], ['גן כלבים', 'Dog Park', 6, 84], ["כיכר דג'אני", 'Dajani Square', 26, 38], ['אצטדיון בלומפילד', 'Bloomfield Stadium', 108, -14], ['שוק הפשפשים', 'Flea Market', 5, -21], ['כיכר השעון', 'Clock Square', 14, -21], ['נמל יפו', 'Jaffa Port', -53, -30], ['חוף גבעת עלייה', "Giv'at Aliya Beach", -48, 60], ['חוף הים', 'The Beach', -48, 20]] as const)
    signs.push({ x: x + DX + 0.5, y: y + DY + 0.7, he, en, park: true });

  // no lamp in front of a sign
  for (let p = props.length - 1; p >= 0; p--) if (props[p].kind === 'lamp' && signs.some((q) => Math.abs(q.x - props[p].x - 0.5) < 2 && Math.abs(q.y - props[p].y) < 2.5)) props.splice(p, 1);
  for (const [a, c, f, t] of streets) if (t - f > 22) lanes.push({ axis: a, pos: c + 0.5 + (a === 'x' ? DY : DX), from: f + (a === 'x' ? DX : DY), to: t + (a === 'x' ? DX : DY) });
  lanes.push({ axis: 'y', pos: DX + 44, from: 2, to: H - 2 }, { axis: 'y', pos: DX + 48, from: 2, to: H - 2 }, { axis: 'y', pos: DX - 49, from: DY - 4, to: H - 3 });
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
