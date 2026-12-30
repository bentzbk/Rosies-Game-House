/** Rosie Dash levels. Ground is a sampled heightfield built from simple pieces. Units are metres, y is up. */
import { t } from '../../shared/kidsMode';

export type Theme = 'oldjaffa' | 'flea' | 'ajami' | 'port' | 'boulevard';

export interface Spring { x: number; kind: 'up' | 'right' }
export interface Cat { x: number; range: number; ox: number }
export interface Loop { x: number; r: number }
export interface Bone { x: number; y: number }
export interface Level {
  id: string; title: string; theme: Theme; blurb: string;
  length: number; step: number; ground: number[]; gaps: [number, number][];
  springs: Spring[]; cats: Cat[]; loops: Loop[]; bones: Bone[]; checkpoints: number[]; par: number;
}
export interface LevelDef { id: string; title: string; theme: Theme; blurb: string; seed: number; ops: Op[]; par: number }
type Op =
  | ['flat', number] | ['rise', number, number] | ['fall', number, number] | ['gap', number]
  | ['loop', number] | ['spring', 'up' | 'right'] | ['cat'] | ['bones', number] | ['arc', number, number] | ['check'];

const STEP = 0.25;
export function buildLevel(d: LevelDef): Level {
  const pts: number[] = [];
  let x = 0, y = 0;
  const gaps: [number, number][] = [], springs: Spring[] = [], cats: Cat[] = [], loops: Loop[] = [], bones: Bone[] = [], checkpoints: number[] = [];
  const put = (len: number, dy: number) => {
    const n = Math.round(len / STEP), y0 = y;
    for (let i = 0; i < n; i++) { const u = (i + 1) / n; pts.push(y0 + dy * (0.5 - Math.cos(u * Math.PI) / 2)); }
    x += n * STEP; y += dy;
  };
  const gy = (px: number) => { const i = Math.min(pts.length - 1, Math.max(0, Math.floor(px / STEP))); return pts[i] ?? 0; };
  for (let i = 0; i < 12; i++) pts.push(0);
  x = 3;
  for (const op of d.ops) {
    switch (op[0]) {
      case 'flat': put(op[1], 0); break;
      case 'rise': put(op[1], op[2]); break;
      case 'fall': put(op[1], -op[2]); break;
      case 'gap': { const n = Math.round(op[1] / STEP); gaps.push([x, x + n * STEP]); for (let i = 0; i < n; i++) pts.push(y); x += n * STEP; break; }
      case 'loop': {
        const r = op[1]; put(2 * r + 4, 0);
        const cx = x - r - 2; loops.push({ x: cx, r });
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bones.push({ x: cx + Math.sin(a) * (r - 0.6), y: y + r - Math.cos(a) * (r - 0.6) }); }
        break;
      }
      case 'spring': { put(3, 0); springs.push({ x: x - 1.5, kind: op[1] }); put(2, 0); break; }
      case 'cat': { put(8, 0); cats.push({ x: x - 4, range: 2.2, ox: x - 4 }); break; }
      case 'bones': { const n = op[1]; for (let i = 0; i < n; i++) bones.push({ x: x + i * 1.2, y: gy(x + i * 1.2) + 1.1 }); break; }
      case 'arc': { const n = op[1]; for (let i = 0; i < n; i++) { const u = i / (n - 1); bones.push({ x: x + u * op[2], y: gy(x) + 1.2 + Math.sin(u * Math.PI) * 3.2 }); } break; }
      case 'check': checkpoints.push(x); break;
    }
  }
  put(14, 0);
  const length = x - 6;
  return { id: d.id, title: d.title, theme: d.theme, blurb: d.blurb, length, step: STEP, ground: pts, gaps, springs, cats, loops, bones, checkpoints, par: d.par };
}

const R = (o: Op[], n: number, ...ops: Op[]) => { for (let i = 0; i < n; i++) o.push(...ops); return o; };
const mk = (f: (o: Op[]) => void) => { const o: Op[] = []; f(o); return o; };

export const LEVELS: LevelDef[] = [
  { id: 'oldjaffa', title: t('Old Jaffa and the Clock Tower', 'יפו העתיקה ומגדל השעון'), theme: 'oldjaffa', seed: 1, par: 35,
    blurb: t('Sandstone lanes, the Ottoman clock tower and the hill down to the sea.', 'סמטאות אבן, מגדל השעון העות׳מאני והירידה מהגבעה אל הים.'),
    ops: mk((o) => {
      o.push(['flat', 20], ['bones', 6], ['flat', 8], ['spring', 'right'], ['flat', 14], ['rise', 12, 3], ['flat', 6], ['bones', 5], ['fall', 14, 3], ['flat', 12],
        ['check'], ['cat'], ['flat', 10], ['loop', 4], ['flat', 12], ['bones', 6], ['gap', 3.5], ['flat', 10], ['cat'], ['flat', 10], ['rise', 8, 2], ['fall', 20, 5], ['flat', 14],
        ['spring', 'up'], ['arc', 8, 10], ['flat', 22], ['gap', 4], ['flat', 14]);
    }) },
  { id: 'flea', title: t('Flea Market', 'שוק הפשפשים'), theme: 'flea', seed: 2, par: 40,
    blurb: t('Stalls, awnings and graffiti. Cats everywhere. Watch the street art.', 'דוכנים, סוככים וגרפיטי. חתולים בכל פינה. שימו לב לציורי הקיר.'),
    ops: mk((o) => {
      o.push(['flat', 16], ['cat'], ['flat', 8], ['bones', 8], ['rise', 10, 2.5], ['flat', 6], ['fall', 10, 2.5], ['spring', 'right'], ['flat', 12], ['loop', 4.5], ['flat', 10], ['check'],
        ['cat'], ['flat', 6], ['cat'], ['flat', 8], ['gap', 4], ['flat', 8], ['bones', 6], ['rise', 14, 4], ['flat', 6], ['spring', 'up'], ['arc', 8, 9], ['fall', 16, 4], ['flat', 10], ['cat'], ['flat', 10],
        ['loop', 4], ['flat', 12], ['gap', 4.5], ['flat', 14]);
    }) },
  { id: 'ajami', title: t('Ajami', 'עג׳מי'), theme: 'ajami', seed: 3, par: 40,
    blurb: t('Arched stone alleys above the beach, with the sea breeze at your back.', 'סמטאות עם קשתות אבן מעל החוף, ורוח ים בגב.'),
    ops: mk((o) => {
      o.push(['flat', 14], ['fall', 16, 3], ['flat', 8], ['spring', 'right'], ['flat', 16], ['loop', 5], ['flat', 10], ['bones', 6], ['cat'], ['flat', 8], ['rise', 12, 3], ['fall', 12, 3], ['check'],
        ['flat', 10], ['gap', 4], ['flat', 6], ['cat'], ['flat', 8], ['spring', 'up'], ['arc', 8, 10], ['flat', 22], ['fall', 20, 5], ['flat', 14], ['loop', 4], ['flat', 12], ['cat'], ['flat', 10], ['gap', 4.5], ['flat', 14]);
    }) },
  { id: 'port', title: t('Jaffa Port', 'נמל יפו'), theme: 'port', seed: 4, par: 40,
    blurb: t('Fishing boats, the old harbour wall and gulls. Jump the gaps between the quays.', 'סירות דיג, חומת הנמל הישנה ושחפים. קופצים מעל הרווחים בין הרציפים.'),
    ops: mk((o) => {
      o.push(['flat', 18], ['bones', 6], ['gap', 3], ['flat', 10], ['cat'], ['flat', 8], ['spring', 'right'], ['flat', 14], ['gap', 4], ['flat', 10], ['gap', 4], ['flat', 12], ['check'],
        ['loop', 4.5], ['flat', 12], ['cat'], ['flat', 8], ['rise', 10, 2], ['flat', 4], ['gap', 4.5], ['flat', 6], ['spring', 'up'], ['arc', 8, 10], ['flat', 22], ['cat'], ['flat', 8],
        ['gap', 4], ['flat', 6], ['gap', 4.5], ['flat', 16]);
    }) },
  { id: 'boulevard', title: t('Jerusalem Boulevard', 'שדרות ירושלים'), theme: 'boulevard', seed: 5, par: 50,
    blurb: t('Palms, benches and the red light rail. The long final run, all of it fast.', 'דקלים, ספסלים והרכבת הקלה האדומה. ריצת הסיום: ארוכה, ומהירה כל הדרך.'),
    ops: mk((o) => {
      o.push(['flat', 16], ['spring', 'right'], ['flat', 12], ['loop', 5], ['flat', 8], ['bones', 8], ['cat'], ['flat', 8], ['rise', 14, 3.5], ['fall', 14, 3.5], ['flat', 8], ['check'],
        ['gap', 4], ['flat', 12], ['cat'], ['flat', 6], ['cat'], ['flat', 8], ['loop', 4.5], ['flat', 10], ['spring', 'up'], ['arc', 8, 10], ['flat', 22], ['gap', 4.5], ['flat', 12], ['fall', 18, 4], ['flat', 10],
        ['spring', 'right'], ['flat', 14], ['loop', 5], ['flat', 8], ['cat'], ['flat', 8], ['gap', 4.5], ['flat', 12], ['gap', 4], ['flat', 16]);
    }) },
];
void R;