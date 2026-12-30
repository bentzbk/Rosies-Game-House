/**
 * Battlefields for Slugs, built from things in the house. Pure geometry (no DOM), so the rules can be
 * tested in Node: every piece lists the solid shapes slugs stand on, and scenery.ts paints the same piece.
 * One slug is about 40 units long, so a towel is a cliff and the toilet is a mountain.
 */
import { t } from '../../shared/kidsMode';

export const W = 1600;
export const H = 900;

export type Shape =
  | { s: 'rect'; x: number; y: number; w: number; h: number; r?: number; cut?: boolean }
  | { s: 'ell'; x: number; y: number; rx: number; ry: number; cut?: boolean }
  | { s: 'poly'; p: [number, number][]; cut?: boolean };

export type KitchenItem =
  | 'airFryer' | 'frenchPress' | 'kettle' | 'clayPot' | 'pot' | 'steelBowls' | 'rackPlates' | 'glasses' | 'canisters'
  | 'spices' | 'cereal' | 'mugs' | 'tomatoes' | 'oliveOil' | 'honey' | 'moka' | 'crock' | 'colander' | 'tea';

export type Piece =
  // `item` pieces reuse the drawings from Cabinet Breaker: x is the left edge, y the surface it stands on, k the scale
  | { k: 'item'; item: KitchenItem; x: number; y: number; z: number }
  | { k: 'toilet' | 'towels' | 'vanity' | 'rail' | 'caddy' | 'duck' | 'bucket' | 'rolls' | 'glassShelf' | 'cup' | 'cactus'; x: number; y: number }
  | { k: 'counter' | 'plank' | 'stove'; x: number; y: number; w: number }
  | { k: 'faucet' | 'sofa' | 'coffeeTable' | 'bookcase' | 'lamp' | 'plant' | 'books' | 'pouf' | 'frames'; x: number; y: number }
  | { k: 'mound'; x: number; y: number; w: number; p: [number, number][] }
  | { k: 'spool' | 'pallet' | 'can' | 'ac' | 'branch' | 'flowerpot'; x: number; y: number };

export type MapId = 'bathroom' | 'kitchen' | 'living-room' | 'yard';
export type Liquid = 'suds' | 'dishwater' | 'lava' | 'pond';
export interface BattleMap { id: MapId; name: string; line: string; liquid: Liquid; level: number; pieces: Piece[] }

const rect = (x: number, y: number, w: number, h: number, r = 0): Shape => ({ s: 'rect', x, y, w, h, r });
const cutRect = (x: number, y: number, w: number, h: number, r = 0): Shape => ({ s: 'rect', x, y, w, h, r, cut: true });
const ell = (x: number, y: number, rx: number, ry: number): Shape => ({ s: 'ell', x, y, rx, ry });
const poly = (...p: [number, number][]): Shape => ({ s: 'poly', p });

/** Item silhouettes in the Cabinet Breaker slot (about 37 x 26 units, standing on y = 26). */
const ITEM: Record<KitchenItem, Shape[]> = {
  airFryer: [rect(1.6, 0.8, 33.8, 25.2, 6)],
  frenchPress: [rect(7.4, 3, 20, 23), rect(10, 0, 14.5, 3.2, 1), rect(27, 8, 6.5, 14, 5)],
  kettle: [ell(15.8, 23, 12, 8.6), rect(3.4, 23, 25.6, 3)],
  clayPot: [ell(18.5, 15.6, 17, 8), ell(18.5, 8.8, 12, 4), rect(3, 22, 31, 4)],
  pot: [rect(5.2, 8.6, 27.4, 17.4, 3), ell(18.6, 8.4, 15, 3.6)],
  steelBowls: [poly([0.6, 9], [36.4, 9], [33.5, 19], [27, 25.6], [10, 25.6], [3.5, 19]), ell(18.5, 5.4, 16, 5.6)],
  rackPlates: [ell(7, 14, 5.8, 11.4), ell(14.6, 14, 5.8, 11.4), ell(22.2, 14, 5.8, 11.4), ell(29.8, 14, 5.8, 11.4), rect(1.5, 19, 34, 7)],
  glasses: [rect(2.8, 5.2, 9.6, 20.8), rect(13.8, 1.2, 9.4, 24.8), rect(25, 5.2, 9.6, 20.8)],
  canisters: [rect(1.6, 3.4, 16, 22.6, 2), rect(18.8, 7.2, 13.6, 18.8, 2)],
  spices: [rect(2, 10.2, 10, 15.8, 2), rect(13.2, 7.4, 10, 18.6, 2), rect(24.4, 10.2, 9.8, 15.8, 2)],
  cereal: [rect(0.8, -0.2, 22, 26.2, 1), ell(30, 20.5, 5.6, 3.6)],
  mugs: [rect(1.9, 10, 12, 16, 2), rect(19, 12, 12, 14, 2)],
  tomatoes: [rect(1.4, 2.4, 16.8, 23.6, 2), rect(19.2, 2.4, 16.8, 23.6, 2)],
  oliveOil: [rect(7.6, 10, 12, 16), rect(11.4, -1.6, 4.2, 12), rect(24, 22, 12, 4, 2)],
  honey: [rect(6.2, 7, 18.8, 19, 4), rect(7.2, 3.6, 16.8, 4)],
  moka: [poly([9, 6], [22, 6], [20, 16], [24, 26], [8.4, 26], [12, 16]), rect(10, 2.4, 11, 4)],
  crock: [rect(9, 11, 19, 15, 2)],
  colander: [poly([1, 7.6], [36, 7.6], [34, 16], [28, 23.6], [10, 23.6], [4, 16]), rect(1.5, 23.4, 34, 2.4)],
  tea: [rect(4, 4, 28.4, 11.4, 1), rect(2.6, 15, 31, 11, 1)],
};

const shift = (list: Shape[], x: number, y: number, k = 1): Shape[] =>
  list.map((s) =>
    s.s === 'poly' ? { ...s, p: s.p.map(([a, b]) => [x + a * k, y + b * k] as [number, number]) }
      : s.s === 'ell' ? { ...s, x: x + s.x * k, y: y + s.y * k, rx: s.rx * k, ry: s.ry * k }
        : { ...s, x: x + s.x * k, y: y + s.y * k, w: s.w * k, h: s.h * k, r: (s.r ?? 0) * k });

/** Solid shapes of a piece, in world units. */
export function shapesOf(p: Piece): Shape[] {
  switch (p.k) {
    case 'item': return shift(ITEM[p.item], p.x, p.y - 26 * p.z, p.z);
    // ---- bathroom
    case 'toilet':
      return shift([
        rect(0, 0, 96, 190, 14), rect(-8, -18, 112, 24, 10), rect(34, -30, 28, 14, 6),
        rect(84, 158, 196, 24, 12), poly([84, 180], [272, 180], [250, 250], [200, 292], [186, 420], [20, 420], [20, 180]),
      ], p.x, p.y);
    case 'towels':
      return shift([rect(8, 0, 196, 52, 22), rect(0, 50, 214, 54, 24), rect(10, 102, 200, 52, 22), rect(-4, 152, 222, 56, 24)], p.x, p.y);
    case 'vanity': // the wooden counter with the bowl basin
      return shift([
        rect(0, 0, 460, 36, 4), rect(34, 34, 26, 400), rect(400, 34, 26, 400), rect(34, 190, 392, 20, 3),
        poly([118, -78], [342, -78], [318, -28], [280, 2], [180, 2], [142, -28]),
        { s: 'poly', p: [[142, -80], [318, -80], [296, -36], [268, -18], [192, -18], [164, -36]], cut: true },
      ], p.x, p.y);
    case 'cup': return shift([rect(0, 0, 54, 74, 8), rect(12, -46, 10, 50, 4), rect(32, -58, 10, 60, 4)], p.x, p.y - 74);
    case 'cactus': return shift([poly([0, 40], [66, 40], [56, 90], [10, 90]), ell(33, 22, 24, 26)], p.x, p.y - 90);
    case 'rail':
      return shift([rect(0, 0, 290, 14, 7), ell(4, 7, 13, 13), ell(286, 7, 13, 13), rect(78, 2, 136, 172, 4)], p.x, p.y);
    case 'caddy':
      return shift([
        rect(0, 0, 250, 12, 3), rect(0, 200, 250, 12, 3), rect(-6, -40, 10, 256, 3), rect(246, -40, 10, 256, 3),
        rect(22, -118, 58, 118, 10), rect(94, -92, 52, 92, 10), rect(162, -104, 50, 104, 10), rect(38, -136, 26, 20, 3), rect(106, -110, 28, 20, 3), rect(174, -122, 26, 20, 3),
        rect(26, 94, 66, 106, 12), rect(46, 76, 24, 20, 3), ell(170, 184, 44, 17),
      ], p.x, p.y);
    case 'duck':
      return shift([ell(74, 84, 72, 44), ell(112, 34, 34, 33), poly([140, 28], [172, 36], [142, 50]), poly([2, 80], [-8, 40], [40, 62])], p.x, p.y);
    case 'bucket':
      return shift([poly([0, 0], [150, 0], [130, 170], [20, 170]), rect(-6, -10, 162, 20, 8), rect(96, -190, 12, 196, 4), rect(58, -200, 88, 16, 4)], p.x, p.y);
    case 'rolls': return shift([ell(40, 112, 41, 41), ell(122, 112, 41, 41), ell(81, 41, 41, 41), rect(38, 130, 86, 23)], p.x, p.y);
    case 'glassShelf':
      return shift([rect(0, 0, 230, 12, 4), rect(26, -66, 44, 66, 8), rect(38, -84, 20, 20, 3), rect(136, -50, 66, 50, 10)], p.x, p.y);
    // ---- kitchen
    case 'counter': return [rect(p.x, p.y, p.w, 30, 3), rect(p.x + 12, p.y + 28, p.w - 24, H - p.y)];
    case 'plank': return [rect(p.x, p.y, p.w, 20, 4), poly([p.x + 40, p.y + 18], [p.x + 74, p.y + 18], [p.x + 40, p.y + 62]), poly([p.x + p.w - 40, p.y + 18], [p.x + p.w - 74, p.y + 18], [p.x + p.w - 40, p.y + 62])];
    case 'stove': return [rect(p.x, p.y, p.w, H - p.y, 8), rect(p.x + 26, p.y - 12, 130, 14, 4), rect(p.x + p.w - 156, p.y - 12, 130, 14, 4)];
    case 'faucet':
      return shift([rect(0, -190, 22, 190, 4), ell(-58, -190, 80, 76), { ...ell(-58, -190, 58, 54), cut: true }, cutRect(-140, -190, 140, 90), rect(-138, -192, 22, 46, 4), rect(-14, -14, 50, 14, 4)], p.x, p.y);
    // ---- living room
    case 'sofa':
      return shift([rect(30, 0, 420, 200, 34), rect(0, 90, 84, 230, 28), rect(396, 90, 84, 230, 28), rect(70, 130, 340, 74, 22), rect(40, 200, 400, 110, 8), rect(40, 306, 26, 40), rect(414, 306, 26, 40)], p.x, p.y);
    case 'coffeeTable':
      return shift([rect(0, 0, 340, 22, 5), rect(26, 20, 16, 260), rect(298, 20, 16, 260), rect(26, 120, 288, 14, 3)], p.x, p.y);
    case 'books': return shift([rect(0, 0, 118, 24, 3), rect(10, 24, 112, 22, 3), rect(-4, 46, 124, 26, 3)], p.x, p.y - 72);
    case 'bookcase':
      return shift([
        rect(0, 0, 300, 22, 3), rect(0, 0, 20, 620), rect(280, 0, 20, 620), rect(0, 150, 300, 16), rect(0, 300, 300, 16), rect(0, 450, 300, 16),
        rect(24, 56, 92, 96), rect(124, 78, 40, 74), rect(190, 196, 86, 106), rect(30, 236, 70, 66), rect(26, 350, 126, 102), rect(214, 394, 60, 58), rect(150, 500, 124, 120),
      ], p.x, p.y);
    case 'lamp': return shift([poly([20, 0], [120, 0], [150, 100], [-10, 100]), rect(63, 98, 14, 420), rect(20, 512, 100, 24, 10)], p.x, p.y);
    case 'plant': return shift([poly([0, 0], [120, 0], [100, 130], [20, 130]), rect(-6, -12, 132, 24, 6), rect(54, -120, 14, 110, 4), ell(60, -130, 46, 34), ell(20, -96, 30, 20), ell(102, -92, 30, 20)], p.x, p.y);
    case 'pouf': return shift([rect(0, 0, 170, 110, 44)], p.x, p.y);
    case 'frames': return shift([rect(0, 0, 290, 14, 3), rect(24, -106, 84, 106, 4), rect(128, -76, 104, 76, 4)], p.x, p.y);
    // ---- yard
    case 'mound': return [{ s: 'poly', p: [[p.x, H], ...p.p.map(([a, b]) => [p.x + a, p.y + b] as [number, number]), [p.x + p.w, H]] }];
    case 'spool': return shift([rect(0, 0, 300, 30, 6), rect(70, 28, 160, 170), rect(0, 196, 300, 30, 6)], p.x, p.y);
    case 'pallet': return shift([rect(0, 0, 260, 24, 3), rect(0, 44, 260, 24, 3), rect(0, 88, 260, 24, 3), rect(10, 0, 26, 170), rect(117, 0, 26, 170), rect(224, 0, 26, 170)], p.x, p.y);
    case 'can': return shift([rect(0, 24, 110, 100, 12), poly([106, 84], [176, 20], [190, 34], [106, 112]), ell(186, 24, 18, 16), rect(14, -4, 82, 12, 6), rect(12, -2, 12, 32, 4), rect(86, -2, 12, 32, 4)], p.x, p.y);
    case 'ac': return shift([rect(0, 0, 200, 120, 10), rect(24, 118, 16, 26), rect(160, 118, 16, 26), rect(10, 142, 180, 12, 3)], p.x, p.y);
    case 'branch': return shift([poly([0, 6], [140, 26], [300, 16], [440, 40], [470, 70], [300, 48], [150, 62], [0, 60]), poly([-40, -60], [0, -20], [0, 90], [-40, 130]), poly([210, 40], [218, 40], [218, 120], [210, 120]), { s: 'poly', p: [[158, 118], [270, 118], [254, 162], [228, 180], [200, 180], [174, 162]] }], p.x, p.y);
    case 'flowerpot': return shift([poly([0, 20], [90, 20], [76, 110], [14, 110]), rect(-6, 0, 102, 26, 5), ell(45, -18, 42, 28)], p.x, p.y);
  }
}

export const MAPS: BattleMap[] = [
  {
    id: 'bathroom', name: t('Bathroom', 'אמבטיה'), liquid: 'suds', level: 836,
    line: t('Somebody left the shower on again.', 'מישהו שוב השאיר את המקלחת פתוחה.'),
    pieces: [
      { k: 'toilet', x: 90, y: 450 }, { k: 'towels', x: 410, y: 654 }, { k: 'rail', x: 380, y: 330 },
      { k: 'rolls', x: 640, y: 716 }, { k: 'vanity', x: 800, y: 490 }, { k: 'cup', x: 824, y: 490 }, { k: 'cactus', x: 1174, y: 490 },
      { k: 'glassShelf', x: 760, y: 250 }, { k: 'caddy', x: 1300, y: 330 }, { k: 'duck', x: 1250, y: 762 }, { k: 'bucket', x: 1424, y: 690 },
    ],
  },
  {
    id: 'kitchen', name: t('Kitchen', 'מטבח'), liquid: 'dishwater', level: 830,
    line: t('The dishes can wait.', 'הכלים יכולים לחכות.'),
    pieces: [
      { k: 'counter', x: 40, y: 640, w: 560 }, { k: 'counter', x: 850, y: 640, w: 330 }, { k: 'stove', x: 1190, y: 630, w: 360 },
      { k: 'item', item: 'airFryer', x: 70, y: 640, z: 5.4 }, { k: 'item', item: 'frenchPress', x: 300, y: 640, z: 5.2 }, { k: 'item', item: 'mugs', x: 440, y: 640, z: 4 },
      { k: 'faucet', x: 868, y: 640 }, { k: 'item', item: 'steelBowls', x: 960, y: 640, z: 5.2 },
      { k: 'item', item: 'clayPot', x: 1200, y: 618, z: 4.4 }, { k: 'item', item: 'kettle', x: 1396, y: 618, z: 4.6 },
      { k: 'plank', x: 210, y: 330, w: 420 }, { k: 'item', item: 'canisters', x: 230, y: 330, z: 4.6 }, { k: 'item', item: 'rackPlates', x: 430, y: 330, z: 4.6 },
      { k: 'plank', x: 1000, y: 300, w: 400 }, { k: 'item', item: 'cereal', x: 1030, y: 300, z: 4.8 }, { k: 'item', item: 'oliveOil', x: 1200, y: 300, z: 5 },
    ],
  },
  {
    id: 'living-room', name: t('Living Room', 'סלון'), liquid: 'lava', level: 850,
    line: t('The floor is lava. It always was.', 'הרצפה היא לבה. תמיד הייתה.'),
    pieces: [
      { k: 'sofa', x: 70, y: 540 }, { k: 'frames', x: 200, y: 330 }, { k: 'plant', x: 580, y: 742 },
      { k: 'coffeeTable', x: 720, y: 610 }, { k: 'books', x: 760, y: 610 }, { k: 'item', item: 'mugs', x: 910, y: 610, z: 4 },
      { k: 'bookcase', x: 1120, y: 262 }, { k: 'item', item: 'moka', x: 1200, y: 262, z: 4.4 }, { k: 'lamp', x: 1436, y: 360 }, { k: 'item', item: 'colander', x: 640, y: 300, z: 4.6 }, { k: 'plank', x: 610, y: 300, w: 260 },
    ],
  },
  {
    id: 'yard', name: t('Yard', 'חצר'), liquid: 'pond', level: 832,
    line: t('Mind the turtles. They have not had lunch.', 'זהירות מהצבים. הם עוד לא אכלו צהריים.'),
    pieces: [
      { k: 'mound', x: 0, y: 640, w: 560, p: [[0, 30], [90, 0], [210, 20], [300, 84], [420, 96], [520, 150]] },
      { k: 'mound', x: 1060, y: 660, w: 540, p: [[30, 150], [120, 70], [250, 50], [360, 0], [470, 14], [540, -20]] },
      { k: 'flowerpot', x: 60, y: 536 }, { k: 'can', x: 330, y: 604 }, { k: 'spool', x: 660, y: 660 }, { k: 'flowerpot', x: 780, y: 552 },
      { k: 'pallet', x: 1150, y: 566 }, { k: 'branch', x: 40, y: 300 }, { k: 'ac', x: 1290, y: 250 }, { k: 'plank', x: 620, y: 400, w: 260 }, { k: 'flowerpot', x: 1440, y: 552 },
    ],
  },
];
export const mapById = (id: MapId) => MAPS.find((m) => m.id === id)!;

function paintShape(mask: Uint8Array, s: Shape) {
  const v = s.cut ? 0 : 1;
  let x0: number, y0: number, x1: number, y1: number;
  if (s.s === 'rect') { x0 = s.x; y0 = s.y; x1 = s.x + s.w; y1 = s.y + s.h; }
  else if (s.s === 'ell') { x0 = s.x - s.rx; y0 = s.y - s.ry; x1 = s.x + s.rx; y1 = s.y + s.ry; }
  else {
    x0 = Math.min(...s.p.map((q) => q[0])); x1 = Math.max(...s.p.map((q) => q[0]));
    y0 = Math.min(...s.p.map((q) => q[1])); y1 = Math.max(...s.p.map((q) => q[1]));
  }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    let inside: boolean;
    if (s.s === 'rect') {
      const r = Math.min(s.r ?? 0, s.w / 2, s.h / 2);
      const dx = Math.max(s.x + r - px, px - (s.x + s.w - r), 0), dy = Math.max(s.y + r - py, py - (s.y + s.h - r), 0);
      inside = r > 0 ? dx * dx + dy * dy <= r * r : true;
    } else if (s.s === 'ell') { const u = (px - s.x) / s.rx, v = (py - s.y) / s.ry; inside = u * u + v * v <= 1; }
    else {
      inside = false;
      for (let i = 0, j = s.p.length - 1; i < s.p.length; j = i++) {
        const [xi, yi] = s.p[i], [xj, yj] = s.p[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
    }
    if (inside) mask[y * W + x] = v;
  }
}

export function buildMask(map: BattleMap): Uint8Array {
  const mask = new Uint8Array(W * H);
  for (const p of map.pieces) for (const s of shapesOf(p)) paintShape(mask, s);
  return mask;
}
