/**
 * Levels for Shay's Bike Errands. Each level is one destination Shay bikes to from the house. The house's
 * location is deliberately not shown anywhere: levels start at "Home" and use only public landmarks
 * between Jaffa and the destination. Pure data and terrain maths, no DOM.
 */

import { t } from '../../shared/kidsMode';

export type Theme = 'work' | 'pilates' | 'pool' | 'ceramics' | 'beach' | 'museum' | 'market';
export type Landmark =
  | 'glass' | 'railpark' | 'gardenpool' | 'bauhaus' | 'clocktower' | 'amir' | 'suzanne' | 'oldjaffa' | 'park' | 'templer' | 'ribbons' | 'minaret' | 'stadium' | 'lightrail' | 'palms' | 'arches' | 'towers' | 'sea' | 'port' | 'trees' | 'shops';

export interface LevelDef {
  id: string;
  theme: Theme;
  title: string;
  dest: string;
  /** one line about the route */
  route: string;
  realM: number; // real bike-route distance in metres
  roughness: number; // 0..1, how big the hills are
  seed: number;
  sky: [string, string];
  /** far-away landmarks, parallax layer: [kind, position as a fraction of the level] */
  landmarks: [Landmark, number][];
  /** Ben stands by the road here and Rosie sits beside him (fractions of the level) */
  ben: number;
  rosie: number;
  par: number; // seconds for a gold medal
  starCount: number;
}

/** Game metres per real metre is 1:10 (a 6 km ride is a 631 m level). Distances are rounded real bike-route distances. */
export const REAL_PER_GAME = 10;

export const LEVELS: LevelDef[] = [
  { id: 'market', theme: 'market', title: t('Supermarket run', 'קניות בסופר'), dest: t('The supermarket on the boulevard', 'הסופר בשדרה'), route: t('Shops, ficus trees and the light rail', 'חנויות, עצי פיקוס והרכבת הקלה'), realM: 2000, roughness: 0.3, seed: 23, par: 22,
    sky: ['#a8dcf5', '#fff3d8'], landmarks: [['shops', 0.15], ['lightrail', 0.5], ['shops', 0.8]], ben: 0.45, rosie: 0.2, starCount: 8 },
  { id: 'pool', theme: 'pool', title: t('Swimming pool', 'בריכת השחייה'), dest: t('The neighbourhood pool', 'הבריכה השכונתית'), route: t('Shops, palms, then the stadium quarter', 'חנויות, דקלים ואז השכונה של האצטדיון'), realM: 2200, roughness: 0.4, seed: 53, par: 25,
    sky: ['#7cc4ee', '#e9f7ff'], landmarks: [['shops', 0.2], ['palms', 0.55], ['stadium', 0.85]], ben: 0.5, rosie: 0.8, starCount: 9 },
  { id: 'ceramics', theme: 'ceramics', title: t('Ceramics class', 'חוג קרמיקה'), dest: t('The ceramics studio', 'הסטודיו לקרמיקה'), route: t('Past the flea market quarter', 'דרך האזור של שוק הפשפשים'), realM: 2300, roughness: 0.45, seed: 41, par: 26,
    sky: ['#e8c3e0', '#ffe9cf'], landmarks: [['arches', 0.2], ['clocktower', 0.5], ['trees', 0.85]], ben: 0.35, rosie: 0.7, starCount: 9 },
  { id: 'port', theme: 'beach', title: t('Jaffa Port', 'נמל יפו'), dest: t('Jaffa Port', 'נמל יפו'), route: t('Clock tower, old Jaffa, down to the quay', 'מגדל השעון, יפו העתיקה, ולמטה אל הרציף'), realM: 2700, roughness: 0.5, seed: 61, par: 29,
    sky: ['#ffc79a', '#ffeccb'], landmarks: [['clocktower', 0.15], ['oldjaffa', 0.55], ['port', 0.9]], ben: 0.6, rosie: 0.3, starCount: 10 },
  { id: 'dance', theme: 'museum', title: t('Dance at Suzanne Dellal', 'מופע מחול בסוזן דלל'), dest: t('Suzanne Dellal Centre', 'מרכז סוזן דלל'), route: t('Into Neve Tzedek', 'אל תוך נווה צדק'), realM: 2700, roughness: 0.5, seed: 83, par: 29,
    sky: ['#f2b6c6', '#ffe9d6'], landmarks: [['arches', 0.2], ['suzanne', 0.6], ['palms', 0.9]], ben: 0.4, rosie: 0.75, starCount: 10 },
  { id: 'beach', theme: 'beach', title: t('The beach', 'לים!'), dest: t('Charles Clore beach', 'חוף צ׳רלס קלור'), route: t('The old port, then the promenade', 'הנמל הישן, ואז הטיילת'), realM: 2800, roughness: 0.6, seed: 67, par: 30,
    sky: ['#ffb98c', '#ffe6b8'], landmarks: [['clocktower', 0.1], ['oldjaffa', 0.35], ['park', 0.7], ['palms', 0.9]], ben: 0.62, rosie: 0.4, starCount: 10 },
  { id: 'college', theme: 'work', title: t('Holon Institute of Technology', 'המכון הטכנולוגי חולון'), dest: t('Holon Institute of Technology', 'המכון הטכנולוגי חולון'), route: t('South along the light rail to Holon', 'דרומה לאורך הרכבת הקלה, עד חולון'), realM: 5500, roughness: 0.55, seed: 97, par: 56,
    sky: ['#9fd3f0', '#fbeed2'], landmarks: [['lightrail', 0.2], ['ribbons', 0.7], ['towers', 0.95]], ben: 0.5, rosie: 0.25, starCount: 14 },
  { id: 'citypark', theme: 'work', title: t('Sarona Park', 'פארק שרונה'), dest: t('Sarona Park', 'פארק שרונה'), route: t('North through the city, the Kirya towers ahead', 'צפונה דרך העיר, עם מגדלי הקריה באופק'), realM: 5600, roughness: 0.65, seed: 71, par: 58,
    sky: ['#9bb7f0', '#f6e3f2'], landmarks: [['palms', 0.15], ['templer', 0.55], ['towers', 0.9]], ben: 0.4, rosie: 0.7, starCount: 14 },
  { id: 'museum', theme: 'museum', title: t('Tel Aviv Museum of Art', 'מוזיאון תל אביב לאמנות'), dest: t('Tel Aviv Museum of Art', 'מוזיאון תל אביב לאמנות'), route: t('North through the city, towers ahead', 'צפונה דרך העיר, עם המגדלים באופק'), realM: 6300, roughness: 0.7, seed: 79, par: 66,
    sky: ['#9bb7f0', '#f6e3f2'], landmarks: [['palms', 0.15], ['amir', 0.6], ['towers', 0.9]], ben: 0.4, rosie: 0.85, starCount: 15 },
  { id: 'parkclass', theme: 'pilates', title: t('Pilates in the park', 'פילאטיס בפארק'), dest: t('The pilates studio by the park', 'סטודיו הפילאטיס ליד הפארק'), route: t('Through Jaffa and up to the old rail line park', 'דרך יפו ועד פארק המסילה'), realM: 3000, roughness: 0.45, seed: 37, par: 32,
    sky: ['#f6c6b8', '#fff0d6'], landmarks: [['arches', 0.15], ['railpark', 0.55], ['palms', 0.9]], ben: 0.5, rosie: 0.3, starCount: 11 },
  { id: 'garden', theme: 'museum', title: t('The community centre', 'המרכז הקהילתי'), dest: t('The community centre in the garden', 'המרכז הקהילתי שבגן'), route: t('North to the shady old garden in the middle of the city', 'צפונה, לגן הוותיק והמוצל בלב העיר'), realM: 4900, roughness: 0.6, seed: 47, par: 52,
    sky: ['#c9b6f0', '#ffe9f4'], landmarks: [['palms', 0.15], ['gardenpool', 0.55], ['towers', 0.9]], ben: 0.45, rosie: 0.8, starCount: 13 },
  { id: 'night', theme: 'museum', title: t('Movie night', 'ערב סרט'), dest: t('The cinema', 'בית הקולנוע'), route: t('North at dusk, white Bauhaus streets', 'צפונה עם השקיעה, בין בתי הבאוהאוס הלבנים'), realM: 5000, roughness: 0.6, seed: 89, par: 53,
    sky: ['#3d3a7a', '#f2a6a0'], landmarks: [['palms', 0.12], ['bauhaus', 0.55], ['towers', 0.92]], ben: 0.55, rosie: 0.3, starCount: 13 },
  { id: 'office', theme: 'work', title: t('Work', 'לעבודה'), dest: t('The office by the towers', 'המשרד ליד המגדלים'), route: t('Out east through the city to the Diamond Exchange towers', 'מזרחה דרך העיר, אל מגדלי הבורסה'), realM: 7500, roughness: 0.7, seed: 73, par: 79,
    sky: ['#8fc7f0', '#eaf6ff'], landmarks: [['lightrail', 0.15], ['glass', 0.6], ['towers', 0.9]], ben: 0.4, rosie: 0.75, starCount: 17 },
];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Level extends LevelDef {
  length: number;
  start: number;
  /** ground height (y down, metres) */
  h: (x: number) => number;
  slope: (x: number) => number;
  stars: { x: number; y: number }[];
  checkpoints: number[];
  /** the ground has bumps/hills; kerb jumps are drawn as ramps */
  nodesX: number[];
  nodesY: number[];
}

export function buildLevel(def: LevelDef): Level {
  const r = rng(def.seed);
  const start = 0;
  const length = Math.round(def.realM / REAL_PER_GAME);
  const end = length;
  const nodesX: number[] = [];
  const nodesY: number[] = [];
  let x = -40;
  let y = 0;
  let k = 0;
  const kickers: { x: number; y: number }[] = [];
  const amp = 0.8 + def.roughness * 2.6; // metres of height change per node
  while (x < end + 60) {
    nodesX.push(x);
    const flat = x < 12 || x > end - 18;
    if (!flat) {
      // random walk that is pulled back towards 0, so levels stay on one band
      y = y * 0.55 + (r() * 2 - 1) * amp;
      if (k % 7 === 5) y -= amp * 0.9; // an occasional proper hill
      y = Math.max(-6, Math.min(3, y));
    } else y = y * 0.5;
    nodesY.push(y);
    x += 7 + r() * 5;
    if (!flat && k % 4 === 3 && x < end - 40) {
      // a kicker: short steep take-off ramp, a flat lip, then a long drop to land on
      const base = y;
      nodesX.push(x); nodesY.push(base);
      nodesX.push(x + 6); nodesY.push(base - 1.5 - r() * 0.5);
      nodesX.push(x + 8.5); nodesY.push(base - 1.6 - r() * 0.5);
      nodesX.push(x + 15); nodesY.push(base + 1.0);
      kickers.push({ x: x + 8.5, y: base - 2.0 });
      x += 21; y = base + 1.0;
    }
    k++;
  }
  const h = (px: number) => {
    if (px <= nodesX[0]) return nodesY[0];
    const last = nodesX.length - 1;
    if (px >= nodesX[last]) return nodesY[last];
    let lo = 0, hi = last;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (nodesX[mid] <= px) lo = mid; else hi = mid; }
    const t = (px - nodesX[lo]) / (nodesX[hi] - nodesX[lo]);
    const s = (1 - Math.cos(Math.PI * t)) / 2;
    return nodesY[lo] + (nodesY[hi] - nodesY[lo]) * s;
  };
  const slope = (px: number) => (h(px + 0.06) - h(px - 0.06)) / 0.12;
  const stars: { x: number; y: number }[] = [];
  for (let i = 0; i < def.starCount; i++) {
    const sx = 18 + ((end - 40) * (i + 0.5)) / def.starCount;
    stars.push({ x: sx, y: h(sx) - 0.85 });
  }
  // rainbows in the air above every kicker: you need speed and a jump to grab them
  for (const kk of kickers) {
    for (let j = 0; j < 4; j++) stars.push({ x: kk.x + 2.0 + j * 2.2, y: h(kk.x) - 1.5 - Math.sin((j / 3) * Math.PI) * 1.4 });
  }
  const checkpoints = [Math.round(end / 3), Math.round((2 * end) / 3)];
  return { ...def, length, start, h, slope, stars, checkpoints, nodesX, nodesY };
}
