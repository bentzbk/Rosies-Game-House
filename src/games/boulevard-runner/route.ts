/** Fictional transit route. Distances use game units. */
export const ROUTE_SCALE = 0.7;
const m = (real: number) => real * ROUTE_SCALE;


const START = 40;
export const ROUTE_STATIONS: { en: string; he: string; at: number }[] = (() => {
  const names = [
    { en: 'South Gate', he: '' },
    { en: 'Maple Stop', he: '' },
    { en: 'Market Stop', he: '' },
    { en: 'Arena Stop', he: '' },
    { en: 'North Gate', he: '' },
  ];
  const gaps = [0, 390, 435, 485, 480];
  let at = START;
  return names.map((n, i) => { at += m(gaps[i]); return { ...n, at }; });
})();

const NORTH_STATION = ROUTE_STATIONS[4].at;
const MID_STATION = ROUTE_STATIONS[2].at;

export const NORTH_END = NORTH_STATION + m(235);

export const TRACKS_END = NORTH_END - 25;

export const PARK_START = NORTH_END + m(300);

export const LAP = PARK_START + 270;


export const PLATFORM_LEN = 44;

export type Segment = 'south' | 'mall' | 'mandate' | 'kaufman' | 'park';

export function segmentAtU(u: number): Segment {
  if (u < MID_STATION - 10) return 'south';
  if (u < NORTH_STATION + 20) return 'mall';
  if (u < NORTH_END) return 'mandate';
  if (u < PARK_START) return 'kaufman';
  return 'park';
}

export function lapOf(d: number): number {
  return Math.floor(Math.max(0, d) / LAP);
}

export function lapU(d: number): number {
  const x = Math.max(0, d) % LAP;
  return x;
}
export function segmentAt(d: number): Segment {
  return segmentAtU(lapU(d));
}

export function hasTracks(d: number): boolean {
  return lapU(d) < TRACKS_END;
}


export function station(k: number): { en: string; he: string; at: number } {
  const lap = Math.floor(k / ROUTE_STATIONS.length);
  const s = ROUTE_STATIONS[((k % ROUTE_STATIONS.length) + ROUTE_STATIONS.length) % ROUTE_STATIONS.length];
  return { en: s.en, he: s.he, at: lap * LAP + s.at };
}

export function platformStart(k: number): number {
  return station(k).at - PLATFORM_LEN / 2;
}

export function stationsIn(d0: number, d1: number): number[] {
  const out: number[] = [];
  const lap0 = Math.max(0, lapOf(d0) - 1), lap1 = lapOf(d1) + 1;
  for (let lap = lap0; lap <= lap1; lap++) {
    for (let j = 0; j < ROUTE_STATIONS.length; j++) {
      const k = lap * ROUTE_STATIONS.length + j;
      const a = platformStart(k);
      if (a + PLATFORM_LEN >= d0 && a <= d1) out.push(k);
    }
  }
  return out;
}

export function numberToU(no: number): number {
  return NORTH_END - ((NORTH_END - MID_STATION) * no) / 100;
}


export type LandmarkKind =
  | 'davidoff' | 'tower139' | 'hospital' | 'mosque' | 'cityhall' | 'alhambra' | 'ruthdaniel' | 'stadium'
  | 'junction' | 'siksik' | 'policehq' | 'postoffice' | 'sheqem' | 'gesher' | 'carriage'
  | 'clocktower' | 'mahmoudiya' | 'market' | 'kishle' | 'beitgidi' | 'hassanbek' | 'skyline';
export interface Landmark { kind: LandmarkKind; u: number; side: -1 | 1; facade?: boolean }
export const LANDMARKS: Landmark[] = [
  { kind: 'davidoff', u: ROUTE_STATIONS[0].at + 30, side: 1, facade: true },
  { kind: 'tower139', u: numberToU(139), side: 1, facade: true },
  { kind: 'hospital', u: numberToU(100) + 8, side: -1, facade: true },
  { kind: 'mosque', u: numberToU(82), side: -1 },
  { kind: 'ruthdaniel', u: numberToU(47), side: 1, facade: true },
  { kind: 'cityhall', u: numberToU(45), side: 1, facade: true },
  { kind: 'alhambra', u: numberToU(39), side: 1, facade: true },
  { kind: 'stadium', u: ROUTE_STATIONS[3].at + m(240), side: 1 },
  { kind: 'junction', u: NORTH_STATION + 14, side: -1, facade: true },
  { kind: 'junction', u: NORTH_STATION + 14, side: 1, facade: true },
  { kind: 'siksik', u: NORTH_STATION + 30, side: -1 },
  { kind: 'policehq', u: NORTH_STATION + 20, side: 1 },
  { kind: 'postoffice', u: numberToU(12), side: -1, facade: true },
  { kind: 'sheqem', u: numberToU(8), side: -1, facade: true },
  { kind: 'carriage', u: numberToU(11), side: 1, facade: true },
  { kind: 'gesher', u: numberToU(5), side: 1, facade: true },
  { kind: 'clocktower', u: PARK_START - 30, side: -1 },
  { kind: 'mahmoudiya', u: PARK_START - 52, side: -1 },
  { kind: 'market', u: NORTH_END + 25, side: -1 },
  { kind: 'kishle', u: NORTH_END + 70, side: 1 },
  { kind: 'beitgidi', u: PARK_START + 18, side: -1 },
  { kind: 'hassanbek', u: PARK_START + 120, side: 1 },
  { kind: 'skyline', u: PARK_START + 60, side: 1 },
];


export const SHAI_U = ROUTE_STATIONS[1].at - 8;


export interface Fan { id: number; d: number; x: number; variant: number }
const FAN_FROM = ROUTE_STATIONS[3].at - 70, FAN_TO = NORTH_STATION - 40;
export function fansNear(d0: number, d1: number): Fan[] {
  const out: Fan[] = [];
  const lap0 = Math.max(0, lapOf(d0)), lap1 = lapOf(d1);
  for (let lap = lap0; lap <= lap1; lap++) {
    for (let g = 0, u = FAN_FROM; u < FAN_TO; g++, u += 26) {
      const side = g % 2 ? 1 : -1;
      for (let j = 0; j < 3; j++) {
        const d = lap * LAP + u + j * 0.9;
        if (d < d0 || d > d1) continue;
        out.push({ id: lap * 10000 + g * 10 + j, d, x: side * (0.98 + (j % 2) * 0.12), variant: (g * 3 + j) % 6 });
      }
    }
  }
  return out;
}


export function pieces(z0: number, z1: number): { a: number; b: number; seg: Segment }[] {
  const out: { a: number; b: number; seg: Segment }[] = [];
  const bounds = [0, MID_STATION - 10, NORTH_STATION + 20, NORTH_END, PARK_START];
  let z = Math.max(0, z0);
  if (z0 < 0) out.push({ a: z0, b: 0, seg: 'south' });
  while (z < z1) {
    const lap = lapOf(z), u = z - lap * LAP;
    let next = (lap + 1) * LAP;
    for (const b of bounds) if (b > u + 1e-6) { next = lap * LAP + b; break; }
    const b = Math.min(z1, next);
    out.push({ a: z, b, seg: segmentAtU(u) });
    z = b;
  }
  return out;
}