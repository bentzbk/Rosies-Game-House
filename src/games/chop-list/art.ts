/** Chop List drawings: every grocery, the kitchen and Rosie, all made with canvas paths. Pictures are drawn in a box of about 84 x 84 around (0, 0). */
import type { Kind } from './list';

type C = CanvasRenderingContext2D;
export const INK = '#2b1d14';
export const FONT = '"Fredoka", "Rubik", system-ui, sans-serif';

const path = (d: string) => new Path2D(d);
function shape(c: C, d: string, fill: string, lw = 3.2) {
  const p = path(d);
  c.fillStyle = fill; c.fill(p);
  if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p); }
}
function line(c: C, d: string, color = INK, lw = 3) { c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(path(d)); }
function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string, lw = 3.2, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill; c.fill();
  if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); }
}
function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 3.2) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  c.fillStyle = fill; c.fill();
  if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); }
}
const shine = (c: C, x: number, y: number, rx = 7, ry = 4, rot = -0.6) => oval(c, x, y, rx, ry, 'rgba(255,255,255,.55)', 0, rot);
const leaf = (c: C, x: number, y: number, s: number, rot: number, fill = '#4f9d3a') => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); shape(c, 'M0 0 Q10 -14 26 -6 Q16 8 0 0Z', fill, 2.6 / s); c.restore(); };

function round(c: C, fill: string, shade: string, r = 36) { oval(c, 0, 4, r, r * 0.95, fill); c.save(); c.beginPath(); c.ellipse(0, 4, r - 1.6, r * 0.95 - 1.6, 0, 0, Math.PI * 2); c.clip(); oval(c, 6, 30, r, r * 0.55, shade, 0); c.restore(); shine(c, -14, -10); }
function bottle(c: C, body: string, cap: string, label: string, neck = 8) {
  shape(c, `M${-neck} -28 L${-neck} -20 Q-22 -12 -22 4 L-22 36 Q-22 42 -15 42 L15 42 Q22 42 22 36 L22 4 Q22 -12 ${neck} -20 L${neck} -28Z`, body);
  box(c, -neck - 2, -42, neck * 2 + 4, 14, 3, cap);
  box(c, -22, 6, 44, 20, 0, label, 2.4);
  line(c, 'M-15 -4 L-15 0', 'rgba(255,255,255,.7)', 4);
}
function sack(c: C, fill: string, band: string) {
  shape(c, 'M-28 -34 L28 -34 L32 38 Q0 44 -32 38Z', fill);
  shape(c, 'M-28 -34 L-22 -42 L22 -42 L28 -34Z', band, 2.8);
  shape(c, 'M-30 -8 L30 -8 L31 18 L-31 18Z', band, 2.4);
}
function carton(c: C, fill: string, band: string) {
  shape(c, 'M-24 -18 L-24 40 L24 40 L24 -18Z', fill);
  shape(c, 'M-24 -18 L-14 -38 L14 -38 L24 -18Z', band);
  box(c, -15, -44, 30, 8, 2, fill, 2.8);
  shape(c, 'M-24 8 Q-10 -2 0 8 T24 8 L24 28 L-24 28Z', band, 0);
}
function cans(c: C, body: string, label: string) {
  shape(c, 'M-28 -24 L-28 28 A28 9 0 0 0 28 28 L28 -24Z', '#c9d1d6');
  shape(c, 'M-28 -12 A28 9 0 0 0 28 -12 L28 18 A28 9 0 0 1 -28 18Z', label, 2.6);
  oval(c, 0, -24, 28, 9, body);
  oval(c, 0, -24, 20, 5.5, '#eef2f4', 1.6);
}
function rolls(c: C) {
  shape(c, 'M-30 -18 L-30 26 A30 11 0 0 0 30 26 L30 -18Z', '#fffdf8');
  oval(c, 0, -18, 30, 11, '#fffdf8'); oval(c, 0, -18, 10, 4, '#b99568', 2.4);
  line(c, 'M8 -7 L8 36', '#d9d2c4', 2); shape(c, 'M30 2 L40 6 L40 34 L30 27Z', '#fffdf8', 2.8);
}

export const DRAW: Record<Kind, (c: C) => void> = {
  tomato: (c) => { round(c, '#e8452f', '#c32f22'); shape(c, 'M0 -26 L-14 -34 L-6 -22 L-18 -18 L-3 -17 L0 -8 L5 -17 L18 -18 L7 -23 L14 -34Z', '#4f9d3a', 2.6); },
  apple: (c) => { shape(c, 'M0 -18 Q-14 -28 -28 -18 Q-42 0 -28 26 Q-16 44 0 36 Q16 44 28 26 Q42 0 28 -18 Q14 -28 0 -18Z', '#d9352f'); shine(c, -20, -4); line(c, 'M0 -18 Q0 -32 7 -40', INK, 4); leaf(c, 4, -30, 1, -0.2); },
  orange: (c) => { round(c, '#f6931e', '#dc7710'); for (const [x, y] of [[-4, 14], [12, 2], [18, 18], [4, -8], [-18, 16], [2, 28]]) oval(c, x, y, 1.6, 1.6, '#c96a08', 0); leaf(c, 0, -28, 0.9, -0.3); },
  lemon: (c) => { shape(c, 'M-42 4 Q-34 -2 -30 -10 Q-10 -36 18 -22 Q30 -14 34 -4 Q42 0 42 6 Q34 12 30 18 Q10 40 -18 28 Q-30 22 -34 12Z', '#ffd92e'); shine(c, -10, -12, 9, 5); },
  onion: (c) => { shape(c, 'M0 -40 Q4 -26 20 -18 Q40 -6 34 16 Q26 38 0 38 Q-26 38 -34 16 Q-40 -6 -20 -18 Q-4 -26 0 -40Z', '#c98a4b'); line(c, 'M-4 -24 Q-22 0 -10 34 M4 -24 Q22 0 10 34', '#9d6430', 2.4); line(c, 'M-6 39 L-9 43 M0 39 L0 44 M6 39 L9 43', INK, 2.4); },
  garlic: (c) => { shape(c, 'M0 -42 Q3 -22 16 -16 Q38 -4 34 18 Q28 38 0 36 Q-28 38 -34 18 Q-38 -4 -16 -16 Q-3 -22 0 -42Z', '#f7efe2'); line(c, 'M-3 -18 Q-18 6 -10 34 M3 -18 Q18 6 10 34', '#c9a9bd', 2.6); },
  potato: (c) => { shape(c, 'M-36 8 Q-40 -20 -14 -28 Q14 -36 32 -16 Q46 4 28 24 Q6 40 -16 32 Q-34 26 -36 8Z', '#c99a5e'); for (const [x, y] of [[-14, -8], [10, -14], [18, 8], [-6, 16]]) line(c, `M${x - 3} ${y} Q${x} ${y + 3} ${x + 3} ${y}`, '#8a6231', 2.6); shine(c, -20, -12); },
  carrot: (c) => { c.save(); c.rotate(0.5); leaf(c, 0, -26, 0.9, -1.9); leaf(c, 0, -26, 1, -1.35); leaf(c, 0, -26, 0.9, -0.8); shape(c, 'M-16 -22 Q0 -32 16 -22 Q14 12 0 44 Q-14 12 -16 -22Z', '#f27a21'); line(c, 'M-13 -8 L-3 -7 M13 4 L4 4 M-8 14 L0 15', '#bf5510', 2.6); c.restore(); },
  cucumber: (c) => { c.save(); c.rotate(-0.6); box(c, -42, -14, 84, 28, 14, '#4c9440'); line(c, 'M-28 -4 L-8 -5 M4 -4 L26 -5 M-18 5 L2 5 M14 5 L30 4', '#a4d081', 2.6); oval(c, -41, 0, 3, 4, '#2f6b2a', 0); c.restore(); },
  pepper: (c) => { shape(c, 'M0 -20 Q-14 -28 -28 -18 Q-40 -4 -30 20 Q-22 40 -10 36 Q0 32 10 36 Q24 40 30 20 Q40 -4 28 -18 Q14 -28 0 -20Z', '#f0b41c'); line(c, 'M-9 -18 Q-14 10 -8 30 M9 -18 Q14 10 8 30', '#c98a0a', 2.6); shape(c, 'M-10 -20 Q-4 -26 -2 -40 L6 -40 Q4 -26 10 -20 Q0 -14 -10 -20Z', '#4f9d3a', 2.8); shine(c, -22, -4, 4, 8, 0.2); },
  eggplant: (c) => { shape(c, 'M-2 -24 Q20 -22 28 2 Q38 40 4 42 Q-32 42 -28 8 Q-22 -20 -2 -24Z', '#5b2f73'); shape(c, 'M-20 -14 Q-16 -30 0 -30 Q18 -30 20 -14 Q10 -20 4 -10 Q-2 -20 -8 -10 Q-12 -18 -20 -14Z', '#4f9d3a', 2.8); line(c, 'M0 -30 L4 -42', INK, 6); shine(c, -14, 8, 4, 10, 0.2); },
  banana: (c) => { shape(c, 'M-34 -30 Q-28 10 8 18 Q26 20 36 6 L42 12 Q36 38 6 38 Q-38 34 -44 -26Z', '#ffd84a'); line(c, 'M-37 -20 Q-28 24 14 28', '#d8a718', 2.6); shape(c, 'M-34 -30 L-36 -40 L-45 -38 L-44 -26Z', '#7a5a22', 2.6); },
  avocado: (c) => { shape(c, 'M0 -42 Q14 -40 18 -18 Q34 0 32 14 Q28 42 0 42 Q-28 42 -32 14 Q-34 0 -18 -18 Q-14 -40 0 -42Z', '#3f6b2c'); shape(c, 'M0 -33 Q8 -30 11 -13 Q25 2 24 14 Q20 33 0 33 Q-20 33 -24 14 Q-25 2 -11 -13 Q-8 -30 0 -33Z', '#d5e08a', 0); oval(c, 0, 14, 13, 13, '#8a5a2b', 2.8); shine(c, -5, 9, 4, 2.6); },
  lettuce: (c) => { shape(c, 'M0 -38 Q14 -46 20 -30 Q38 -32 34 -12 Q46 2 32 14 Q36 34 16 32 Q4 46 -8 34 Q-28 40 -28 20 Q-46 10 -34 -8 Q-40 -28 -20 -26 Q-16 -44 0 -38Z', '#7cc04b'); shape(c, 'M0 -20 Q20 -18 20 4 Q18 24 0 24 Q-20 22 -20 2 Q-18 -18 0 -20Z', '#b4dd7a', 2.4); line(c, 'M0 -14 L0 20 M0 0 L-11 -8 M0 6 L11 -2', '#5f9d35', 2.4); },
  herbs: (c) => { line(c, 'M-10 42 L-3 4 M0 42 L0 0 M10 42 L3 4', '#4f9d3a', 4); for (const [x, y, r] of [[-22, -8, 14], [22, -8, 14], [0, -26, 16], [-12, -22, 13], [13, -22, 13], [0, -6, 14]]) oval(c, x, y, r, r * 0.9, '#4faa45', 2.8); line(c, 'M-22 -8 L-16 -4 M22 -8 L16 -4 M0 -30 L0 -18', '#2f7030', 2.4); box(c, -13, 14, 26, 9, 3, '#e8452f', 2.6); },
  broccoli: (c) => { shape(c, 'M-10 42 L-8 14 L-20 2 L20 2 L8 14 L10 42 Q0 46 -10 42Z', '#b5d778'); for (const [x, y, r] of [[-24, -6, 15], [24, -6, 15], [-12, -24, 16], [12, -24, 16], [0, -8, 16]]) oval(c, x, y, r, r * 0.92, '#3f9142', 3); for (const [x, y] of [[-20, -10], [-8, -26], [10, -28], [22, -10], [2, -12]]) oval(c, x, y, 2.4, 2.4, '#78bd62', 0); },
  mushroom: (c) => { shape(c, 'M-12 2 L-14 36 Q0 44 14 36 L12 2Z', '#f1e3cb'); shape(c, 'M-40 6 Q-38 -36 0 -36 Q38 -36 40 6 Q0 16 -40 6Z', '#c69c6d'); shine(c, -18, -16, 9, 5); },
  grapes: (c) => { for (const [x, y] of [[-20, -12], [0, -14], [20, -12], [-11, 4], [11, 4], [0, 20], [-1, 4], [0, 34]]) oval(c, x, y, 11, 11, '#7b4bb0', 2.8); for (const [x, y] of [[-23, -16], [-3, -18], [17, -16], [-14, 0], [8, 0], [-3, 16]]) oval(c, x, y, 2.6, 2.6, '#c9a8ec', 0); line(c, 'M0 -24 L2 -40', INK, 4); leaf(c, 2, -30, 1, -0.3); },
  strawberry: (c) => { shape(c, 'M0 -22 Q34 -28 34 0 Q28 30 0 42 Q-28 30 -34 0 Q-34 -28 0 -22Z', '#e73b46'); for (const [x, y] of [[-16, -4], [0, -6], [16, -4], [-9, 12], [9, 12], [0, 26]]) oval(c, x, y, 1.8, 2.8, '#ffe07a', 0); shape(c, 'M0 -22 L-22 -24 L-12 -32 L-14 -42 L0 -34 L14 -42 L12 -32 L22 -24Z', '#4f9d3a', 2.8); },
  melon: (c) => { shape(c, 'M-42 -18 A44 44 0 0 0 42 -18Z', '#3f8f43'); shape(c, 'M-34 -18 A36 36 0 0 0 34 -18Z', '#d9efb5', 0); shape(c, 'M-30 -18 A31 31 0 0 0 30 -18Z', '#f0505a', 0); for (const [x, y] of [[-14, -8], [0, -10], [14, -8], [-7, 2], [7, 2]]) oval(c, x, y, 2, 3.2, INK, 0); line(c, 'M-42 -18 L42 -18', INK, 3.2); },
  corn: (c) => { shape(c, 'M0 -42 Q18 -34 17 0 Q16 30 0 38 Q-16 30 -17 0 Q-18 -34 0 -42Z', '#ffd23f'); for (let y = -28; y < 24; y += 9) line(c, `M-13 ${y} Q0 ${y + 5} 13 ${y}`, '#d99b12', 2.2); line(c, 'M-5 -36 L-6 28 M5 -36 L6 28', '#d99b12', 2.2); shape(c, 'M0 42 Q-34 34 -28 -14 Q-12 6 0 42Z', '#6bb04a'); shape(c, 'M0 42 Q34 34 28 -14 Q12 6 0 42Z', '#5a9e3d'); },
  milk: (c) => carton(c, '#fbfdff', '#4a90d9'),
  tub: (c) => { shape(c, 'M-32 -16 L32 -16 L25 34 Q0 40 -25 34Z', '#fffdf8'); box(c, -37, -26, 74, 12, 5, '#58b5a8'); shape(c, 'M-29 0 L29 0 L26 20 L-26 20Z', '#ffd7de', 2.2); oval(c, 0, 10, 6, 6, '#e8576b', 0); },
  cheese: (c) => { shape(c, 'M-40 2 L28 -28 Q42 -20 40 2Z', '#ffe08a'); shape(c, 'M-40 2 L40 2 L40 32 L-40 32Z', '#ffc93c'); for (const [x, y, r] of [[-20, 17, 6], [6, 12, 4.4], [22, 22, 6.4], [-4, 26, 3.4]]) oval(c, x, y, r, r, '#e09f1c', 2); },
  butter: (c) => { shape(c, 'M-40 -4 L-22 -20 L40 -20 L24 -4Z', '#fff0a8'); shape(c, 'M-40 -4 L24 -4 L24 24 L-40 24Z', '#ffe27a'); shape(c, 'M24 -4 L40 -20 L40 8 L24 24Z', '#eec44d'); shape(c, 'M-40 6 L-6 6 L-6 24 L-40 24Z', '#e9f1f4', 2.6); },
  eggs: (c) => { for (const x of [-26, 0, 26]) oval(c, x, -8, 14, 19, x ? '#f6d9b8' : '#fffaf0'); shape(c, 'M-44 0 Q-35 10 -26 0 Q-13 10 0 0 Q13 10 26 0 Q35 10 44 0 L38 32 L-38 32Z', '#a9b0a2'); line(c, 'M-13 10 L-12 26 M13 10 L12 26', '#7f867a', 2.6); },
  icecream: (c) => { shape(c, 'M-20 2 L0 44 L20 2Z', '#dfa55c'); line(c, 'M-12 6 L6 30 M12 6 L-6 30', '#a86f2b', 2.2); oval(c, -11, -8, 17, 16, '#ff9fb8'); oval(c, 12, -8, 17, 16, '#fff3d6'); oval(c, 0, -26, 17, 16, '#7a4a2c'); shine(c, -5, -32, 5, 3); },
  bread: (c) => { shape(c, 'M-34 -6 Q-46 -30 -18 -32 L18 -32 Q46 -30 34 -6 L34 34 L-34 34Z', '#c9813c'); shape(c, 'M-27 -7 Q-36 -25 -16 -25 L16 -25 Q36 -25 27 -7 L27 27 L-27 27Z', '#f7dcae', 2); },
  pita: (c) => { oval(c, 8, 10, 32, 28, '#e0b77a'); oval(c, -6, -4, 34, 29, '#f3d3a0'); for (const [x, y] of [[-18, -10], [4, -14], [-6, 6], [14, 2]]) oval(c, x, y, 5, 3.4, '#cf9a54', 0); },
  cookie: (c) => { oval(c, 0, 0, 36, 35, '#d99a52'); for (const [x, y] of [[-14, -14], [8, -18], [18, 2], [-4, 2], [-20, 8], [6, 18]]) oval(c, x, y, 5, 4.4, '#5b3520', 0); },
  chicken: (c) => { line(c, 'M14 16 L34 36', INK, 15); line(c, 'M14 16 L34 36', '#fff6e6', 9); oval(c, 32, 40, 6, 5, '#fff6e6', 2.8); oval(c, 40, 32, 5, 6, '#fff6e6', 2.8); shape(c, 'M22 20 Q8 30 -14 22 Q-40 10 -36 -14 Q-30 -40 -4 -36 Q22 -32 28 -8 Q30 10 22 20Z', '#d98836'); shine(c, -18, -14, 8, 5); },
  meat: (c) => { shape(c, 'M-34 14 Q-46 -14 -20 -28 Q6 -40 28 -22 Q48 -4 34 18 Q22 36 0 28 Q-22 36 -34 14Z', '#f6d9cf'); shape(c, 'M-27 12 Q-36 -10 -16 -21 Q6 -31 23 -16 Q38 -2 27 13 Q18 27 0 20 Q-18 27 -27 12Z', '#c5443f', 2); oval(c, -6, -4, 9, 7, '#fff6ee', 2.4); line(c, 'M12 -10 Q18 0 12 10', '#e98f85', 3); },
  fish: (c) => { shape(c, 'M20 0 L42 -20 L38 0 L42 20Z', '#5b9fc0'); shape(c, 'M-42 2 Q-24 -26 4 -22 Q24 -16 28 0 Q22 18 2 24 Q-26 26 -42 2Z', '#86c5de'); shape(c, 'M-4 -22 Q6 -36 18 -30 L14 -17Z', '#5b9fc0', 2.6); line(c, 'M-18 -14 Q-10 2 -18 18 M0 -8 Q5 0 0 8 M12 -6 Q16 0 12 7', '#3f7f9e', 2.6); oval(c, -28, -2, 4, 4, '#fff', 2); oval(c, -28, -2, 1.6, 1.6, INK, 0); },
  sausage: (c) => { for (const [y, k] of [[-14, -0.25], [14, 0.1]]) { c.save(); c.translate(0, y); c.rotate(k); shape(c, 'M-34 -8 Q0 8 34 -8 Q44 2 34 12 Q0 26 -34 12 Q-44 2 -34 -8Z', '#b8472f'); line(c, 'M-22 2 Q-16 5 -14 10 M-2 5 Q3 8 4 13 M18 3 Q22 6 22 10', '#7e2a1b', 2.6); c.restore(); } },
  sack: (c) => { sack(c, '#f5ead2', '#c98b3f'); for (const [x, y] of [[-14, 2], [-4, 8], [8, 1], [16, 9], [0, -1]]) oval(c, x, y, 3.4, 1.8, '#fff8e6', 0, x); },
  pasta: (c) => { box(c, -28, -40, 56, 80, 4, '#2f6fb5'); box(c, -20, -8, 40, 38, 8, '#fff3cf', 2.6); for (const [x, y, r] of [[-9, 2, 0.4], [8, 4, -0.5], [-6, 18, -0.3], [9, 20, 0.5]]) { c.save(); c.translate(x, y); c.rotate(r); shape(c, 'M-8 -5 L-1 -2 L8 -5 L8 5 L1 2 L-8 5Z', '#ffc93c', 1.8); c.restore(); } line(c, 'M-16 -26 L16 -26', '#fff', 5); },
  can: (c) => { cans(c, '#dfe5e8', '#e2513d'); oval(c, 0, 6, 10, 8, '#fff3cf', 2); },
  jar: (c) => { shape(c, 'M-26 -22 Q-32 -16 -32 -6 L-32 32 Q-32 42 -22 42 L22 42 Q32 42 32 32 L32 -6 Q32 -16 26 -22Z', '#d9792b'); box(c, -27, -38, 54, 16, 4, '#e9c46a'); box(c, -32, 0, 64, 24, 0, '#fffaf0', 2.4); line(c, 'M-18 12 L18 12', '#d9792b', 4); line(c, 'M-22 -12 L-22 -6', 'rgba(255,255,255,.7)', 4); },
  oil: (c) => { bottle(c, '#e6c33a', '#4c7a34', '#fbf6dc', 6); leaf(c, -6, 19, 0.5, -0.4); },
  shaker: (c) => { shape(c, 'M-20 -16 L20 -16 L26 40 L-26 40Z', '#eef4f6'); shape(c, 'M-23 12 L23 12 L26 40 L-26 40Z', '#8a5a3a', 2.2); shape(c, 'M-20 -16 Q-20 -40 0 -40 Q20 -40 20 -16Z', '#aeb8be'); for (const [x, y] of [[-8, -28], [0, -32], [8, -28], [0, -24]]) oval(c, x, y, 2, 2, INK, 0); },
  cereal: (c) => { box(c, -30, -42, 60, 84, 4, '#f39b2d'); shape(c, 'M-20 12 L20 12 Q18 34 0 34 Q-18 34 -20 12Z', '#fff', 2.6); for (const [x, y] of [[-10, 9], [0, 6], [10, 9]]) oval(c, x, y, 5, 4, '#ffd23f', 2); line(c, 'M-18 -26 L18 -26 M-10 -14 L10 -14', '#fff', 5); },
  coffee: (c) => { sack(c, '#5a3a28', '#d8b48a'); c.save(); c.translate(0, 5); c.rotate(0.5); oval(c, 0, 0, 7, 10, '#5a3a28', 2.2); line(c, 'M0 -9 Q4 0 0 9', '#d8b48a', 2); c.restore(); },
  tea: (c) => { line(c, 'M4 -14 Q20 -40 32 -26', INK, 2.4); box(c, 25, -28, 15, 15, 2, '#7cc04b', 2.4); shape(c, 'M-22 -6 L-10 -20 L16 -20 L28 -6 L28 40 L-22 40Z', '#fbf3e0'); shape(c, 'M-14 14 L20 14 L20 32 L-14 32Z', '#9b6a3a', 0); line(c, 'M-22 -6 L28 -6', INK, 2.4); },
  chocolate: (c) => { c.save(); c.rotate(-0.25); box(c, -24, -40, 48, 80, 4, '#6b3f26'); for (const y of [-34, -18]) for (const x of [-18, 1.5]) box(c, x, y, 16.5, 13, 2, '#8a5636', 2); shape(c, 'M-26 -2 L-16 4 L-6 -2 L4 4 L14 -2 L26 4 L26 42 L-26 42Z', '#c23a5e'); line(c, 'M-12 24 L12 24', '#ffd7de', 5); c.restore(); },
  chips: (c) => { shape(c, 'M-30 -40 L30 -40 Q24 -20 30 0 T30 40 L-30 40 Q-24 20 -30 0 T-30 -40Z', '#e8452f'); line(c, 'M-28 -32 L28 -32 M-28 32 L28 32', '#fff', 2.6); oval(c, 0, 2, 20, 16, '#ffd23f', 2.6); shape(c, 'M-12 6 Q0 -14 12 4 Q0 14 -12 6Z', '#f7b32b', 2.2); },
  nuts: (c) => { for (const [x, y, r] of [[-18, 10, -0.5], [18, 12, 0.6], [0, -14, 0.1]]) { c.save(); c.translate(x, y); c.rotate(r); shape(c, 'M0 -26 Q20 -10 16 10 Q10 24 0 24 Q-10 24 -16 10 Q-20 -10 0 -26Z', '#b97a3f'); line(c, 'M-6 -10 Q-8 4 -5 14 M2 -14 Q2 2 2 16 M9 -6 Q10 4 8 12', '#8a5226', 2.2); c.restore(); } },
  water: (c) => bottle(c, '#bfe4f5', '#3f8fc9', '#5cb6e4'),
  juice: (c) => { line(c, 'M8 -34 L16 -46 L26 -44', '#e8452f', 4); carton(c, '#ffe6b0', '#f6931e'); oval(c, 0, 12, 9, 9, '#ffd23f', 2.4); },
  soda: (c) => { shape(c, 'M-20 -36 L20 -36 L25 -26 L25 32 L20 42 L-20 42 L-25 32 L-25 -26Z', '#7a4fc0'); box(c, -25, -8, 50, 28, 0, '#ffd23f', 2.4); for (const [x, y, r] of [[-12, 8, 4], [0, 0, 5], [11, 10, 4], [2, 13, 2.6]]) oval(c, x, y, r, r, '#fff', 2); box(c, -20, -41, 40, 6, 2, '#cfd6da', 2.6); },
  wine: (c) => bottle(c, '#4b1f33', '#8f2437', '#f3e4c0', 6),
  beer: (c) => { shape(c, 'M22 -10 Q44 -12 42 10 Q40 28 22 26 L22 18 Q32 18 33 8 Q32 -3 22 -2Z', '#e8f0f2', 2.8); box(c, -26, -20, 50, 62, 5, '#f2ad2b'); line(c, 'M-13 -4 L-13 30 M0 -4 L0 30 M12 -4 L12 30', '#d18a10', 3); shape(c, 'M-30 -14 Q-36 -30 -20 -30 Q-14 -44 0 -34 Q14 -44 20 -30 Q34 -28 28 -12 Q18 -4 10 -12 Q0 -2 -10 -12 Q-20 -4 -30 -14Z', '#fffdf5', 2.8); },
  roll: rolls,
  soap: (c) => { shape(c, 'M-24 -12 Q-24 -22 -12 -22 L12 -22 Q24 -22 24 -12 L24 36 Q24 42 18 42 L-18 42 Q-24 42 -24 36Z', '#58b86a'); box(c, -5, -32, 10, 10, 1, '#fff', 2.6); shape(c, 'M-10 -40 L18 -40 L18 -33 L-10 -31Z', '#fff', 2.6); oval(c, 0, 12, 14, 14, '#fff', 2.2); for (const [x, y, r] of [[-4, 10, 5], [5, 14, 4], [3, 5, 2.6]]) oval(c, x, y, r, r, '#bfe7f2', 1.6); },
  spray: (c) => { shape(c, 'M-18 -8 Q-8 -14 -8 -20 L8 -20 Q8 -14 18 -8 L20 42 L-20 42Z', '#59a7dc'); shape(c, 'M-26 -40 L10 -40 Q18 -36 16 -20 L-8 -20 L-8 -28 L-26 -30Z', '#f0b41c'); line(c, 'M-10 -20 L-18 -10', INK, 4); line(c, 'M-34 -40 L-40 -44 M-34 -35 L-42 -35 M-34 -30 L-40 -26', '#8cc7ea', 3); box(c, -13, 8, 26, 18, 3, '#fff', 2.2); },
  sponge: (c) => { shape(c, 'M-38 -8 L-24 -24 L42 -24 L30 -8Z', '#4f9d5a'); shape(c, 'M-38 -8 L30 -8 L30 24 L-38 24Z', '#ffd84a'); shape(c, 'M30 -8 L42 -24 L42 8 L30 24Z', '#e2b322'); for (const [x, y, r] of [[-26, 2, 3], [-10, 12, 4], [6, 2, 3], [18, 14, 3.4], [-24, 16, 2.4]]) oval(c, x, y, r, r, '#c9951a', 0); },
  trashbags: (c) => { shape(c, 'M-8 -22 Q-20 -36 -12 -42 Q0 -30 12 -42 Q20 -36 8 -22 Q40 -8 36 24 Q30 44 0 42 Q-30 44 -36 24 Q-40 -8 -8 -22Z', '#39424c'); line(c, 'M-10 -22 L10 -22', '#e8452f', 5); shine(c, -20, 2, 4, 11, 0.4); },
  battery: (c) => { for (const x of [-16, 16]) { box(c, x - 5, -40, 10, 8, 2, '#cfd6da', 2.6); box(c, x - 13, -33, 26, 74, 4, '#2f3338'); box(c, x - 13, -33, 26, 22, 4, '#e59a2c', 2.6); line(c, `M${x - 5} -22 L${x + 5} -22 M${x} -27 L${x} -17`, INK, 3); } },
  bulb: (c) => { shape(c, 'M-12 20 Q-12 10 -22 0 Q-34 -40 0 -42 Q34 -40 22 0 Q12 10 12 20Z', '#fff0a0'); line(c, 'M-6 18 L-8 -6 L0 2 L8 -6 L6 18', '#d99b12', 2.6); box(c, -12, 20, 24, 16, 3, '#aeb8be'); line(c, 'M-12 28 L12 28', INK, 2.2); shine(c, -13, -22, 5, 9, 0.4); },
  toothpaste: (c) => { c.save(); c.rotate(-0.5); shape(c, 'M-34 -18 L22 -11 L22 11 L-34 18Z', '#fff'); shape(c, 'M-34 -4 Q-10 -12 22 0 L22 11 L-34 18Z', '#4bb8c9', 0); box(c, -42, -19, 9, 38, 1, '#dfe7ea', 2.6); box(c, 22, -8, 16, 16, 3, '#e8452f'); line(c, 'M-34 -18 L22 -11 L22 11 L-34 18', INK, 3); c.restore(); },
  tissues: (c) => { shape(c, 'M-12 -8 Q-24 -34 -4 -28 Q4 -46 12 -28 Q28 -30 14 -8Z', '#fff'); shape(c, 'M-40 -8 L40 -8 L40 34 L-40 34Z', '#8fc3e8'); oval(c, 0, -8, 18, 5, '#5c93ba', 2.4); for (const [x, y] of [[-24, 12], [0, 20], [24, 12]]) oval(c, x, y, 5, 5, '#fff', 0); },
  foil: (c) => { c.save(); c.rotate(-0.25); shape(c, 'M-34 0 L34 0 L38 32 L-30 32Z', '#dfe7ea'); line(c, 'M-18 4 L-12 28 M0 4 L4 28 M18 4 L22 28', '#b1bdc3', 2.4); box(c, -40, -20, 80, 22, 11, '#c2ccd1'); oval(c, 36, -9, 6, 11, '#eef3f5', 2.8); oval(c, 36, -9, 2.4, 4.4, '#8a6a42', 0); c.restore(); },
  pet: (c) => { shape(c, 'M-28 -36 L28 -36 L34 40 L-34 40Z', '#4f7fc2'); box(c, -30, -43, 60, 9, 2, '#36588a', 2.8); c.save(); c.translate(0, 4); c.rotate(-0.5); shape(c, 'M-12 -5 Q-22 -16 -24 -5 Q-30 2 -22 6 Q-18 14 -12 5 L12 5 Q18 14 23 6 Q30 0 24 -6 Q20 -16 12 -5Z', '#fff8e8', 2.6); c.restore(); },
  candle: (c) => { for (const [x, h] of [[-16, 34], [14, 44]]) { box(c, x - 9, 40 - h, 18, h, 3, x < 0 ? '#f3e7cf' : '#d95b6a'); line(c, `M${x} ${40 - h} L${x} ${33 - h}`, INK, 2.6); shape(c, `M${x} ${12 - h} Q${x + 11} ${26 - h} ${x} ${33 - h} Q${x - 11} ${26 - h} ${x} ${12 - h}Z`, '#ffb52e', 2.4); } },
  medicine: (c) => { box(c, -34, -26, 68, 54, 6, '#fff'); box(c, -34, -26, 68, 14, 6, '#58b5a8', 2.6); line(c, 'M0 -4 L0 20 M-12 8 L12 8', '#3f9142', 8); },
  flower: (c) => { line(c, 'M0 0 L0 42', '#4f9d3a', 5); leaf(c, 0, 30, 0.9, -0.5); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; oval(c, Math.cos(a) * 17, -14 + Math.sin(a) * 17, 11, 11, '#f28ab2', 2.8); } oval(c, 0, -14, 10, 10, '#ffd23f', 2.8); },
  sock: (c) => { shape(c, 'M-16 -40 L16 -40 L14 0 Q16 10 32 16 Q44 24 36 36 Q28 42 6 38 Q-18 34 -18 12Z', '#7a96d8'); shape(c, 'M-17 -40 L17 -40 L16 -28 L-17 -28Z', '#fff', 2.8); line(c, 'M-16 -14 L15 -14 M-17 -4 L14 -4', '#f0c040', 4); },
  duck: (c) => { shape(c, 'M-34 10 Q-44 -8 -30 -6 Q-14 2 -4 -6 Q-14 -36 12 -38 Q34 -36 28 -12 Q42 8 28 26 Q10 40 -16 32 Q-32 26 -34 10Z', '#ffd84a'); shape(c, 'M29 -26 L44 -20 L29 -14Z', '#f27a21', 2.8); oval(c, 16, -24, 3.4, 3.4, INK, 0); line(c, 'M-12 8 Q2 20 16 8', '#d8a718', 3); },
  ticket: (c) => { c.save(); c.rotate(-0.3); shape(c, 'M-40 -20 L40 -20 L40 -6 Q32 0 40 6 L40 20 L-40 20 L-40 6 Q-32 0 -40 -6Z', '#f4b6c2'); line(c, 'M14 -16 L14 16', INK, 2); line(c, 'M-28 -8 L4 -8 M-28 0 L0 0 M-28 8 L4 8', '#9c4a60', 3); oval(c, 25, 0, 4, 4, '#9c4a60', 0); c.restore(); },
  parcel: (c) => { shape(c, 'M-30 -22 L-24 -36 L24 -36 L30 -22Z', '#e2bb82'); shape(c, 'M-30 -22 L30 -22 L30 38 L-30 38Z', '#d3a466'); line(c, 'M-12 -22 Q-12 -44 0 -44 Q12 -44 12 -22', INK, 3.4); shape(c, 'M0 22 Q-20 8 -12 -4 Q-4 -10 0 0 Q4 -10 12 -4 Q20 8 0 22Z', '#e8576b', 2.6); },
};

/** What splashes out. */
export const JUICE: Partial<Record<Kind, string>> = {
  tomato: '#e8452f', apple: '#f7efc0', orange: '#f6931e', lemon: '#ffe45c', onion: '#f3e6f0', garlic: '#f7efe2', potato: '#f4dfa9', carrot: '#f27a21', cucumber: '#cfe9a6', pepper: '#f0b41c',
  eggplant: '#e9dfc4', banana: '#fff0b0', avocado: '#d5e08a', lettuce: '#9bd464', herbs: '#4faa45', broccoli: '#5aa858', mushroom: '#f1e3cb', grapes: '#9a62cf', strawberry: '#e73b46', melon: '#f0505a', corn: '#ffd23f',
  milk: '#ffffff', tub: '#fff6f2', cheese: '#ffc93c', butter: '#ffe27a', eggs: '#ffcf3a', icecream: '#ffb6c8', bread: '#f7dcae', pita: '#f3d3a0', cookie: '#b97439', chicken: '#e9b06a', meat: '#c5443f', fish: '#86c5de', sausage: '#b8472f',
  sack: '#fff8e6', pasta: '#ffc93c', can: '#e2513d', jar: '#d9792b', oil: '#e6c33a', shaker: '#8a5a3a', cereal: '#ffd23f', coffee: '#5a3a28', tea: '#9b6a3a', chocolate: '#6b3f26', chips: '#f7b32b', nuts: '#b97a3f',
  water: '#bfe4f5', juice: '#f6931e', soda: '#6b2b22', wine: '#8f2437', beer: '#f2ad2b', soap: '#bfe7f2', spray: '#8cc7ea', sponge: '#ffd84a', pet: '#b97439', flower: '#f28ab2',
};

export function drawKind(c: C, kind: Kind, x: number, y: number, size: number, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(size / 92, size / 92);
  DRAW[kind](c);
  c.restore();
}

/** A drawing with a pale edge, like a sticker, so dark things stand out on the dark kitchen wall. `px` is the canvas side. */
export function sticker(kind: Kind, px: number, size: number): HTMLCanvasElement {
  const make = () => { const k = document.createElement('canvas'); k.width = k.height = px; return k; };
  const plain = make(), edge = make(), out = make();
  drawKind(plain.getContext('2d')!, kind, px / 2, px / 2, size);
  const e = edge.getContext('2d')!, o = out.getContext('2d')!, r = size * 0.034;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; e.drawImage(plain, Math.cos(a) * r, Math.sin(a) * r); }
  e.globalCompositeOperation = 'source-in'; e.fillStyle = '#fff8e6'; e.fillRect(0, 0, px, px);
  o.drawImage(edge, 0, 0); o.drawImage(plain, 0, 0);
  return out;
}

// ---------------------------------------------------------------- names

export const rtl = (s: string) => /[\u05d0-\u05ea]/.test(s);
export interface Tag { lines: string[]; font: number; w: number; h: number; rtl: boolean }
export const setFont = (c: C, px: number, weight = 600) => { c.font = `${weight} ${px}px ${FONT}`; };

/** Breaks a name into at most two lines that fit `max`; only a name too long even for that is cut short, with an ellipsis. */
export function layTag(c: C, text: string, max: number): Tag {
  const inner = max - 20, dir = rtl(text);
  let lines: string[] = [text], font = 22;
  for (; font >= 15; font--) {
    setFont(c, font);
    lines = wrap(c, text, inner);
    if (lines.length === 1 || (lines.length === 2 && font <= 19)) break;
  }
  font = Math.max(15, font);
  setFont(c, font);
  lines = wrap(c, text, inner);
  if (lines.length > 2) lines = [lines[0], clip(c, lines.slice(1).join(' '), inner)];
  const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 20;
  return { lines, font, w: Math.min(max, w), h: lines.length * font * 1.12 + 11, rtl: dir };
}
function wrap(c: C, text: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (let word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (c.measureText(next).width <= max) { cur = next; continue; }
    if (cur) out.push(cur);
    // one very long word, such as a web address
    while (c.measureText(word).width > max) { let n = word.length - 1; while (n > 1 && c.measureText(word.slice(0, n)).width > max) n--; out.push(word.slice(0, n)); word = word.slice(n); }
    cur = word;
  }
  if (cur) out.push(cur);
  return out;
}
function clip(c: C, s: string, max: number) { if (c.measureText(s).width <= max) return s; while (s && c.measureText(`${s}…`).width > max) s = s.slice(0, -1); return `${s.trimEnd()}…`; }

/** The paper label under a drawing. (x, y) is its top middle. */
export function drawTag(c: C, tag: Tag, x: number, y: number) {
  box(c, x - tag.w / 2, y, tag.w, tag.h, 9, '#fff8e6', 3);
  setFont(c, tag.font);
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = tag.rtl ? 'rtl' : 'ltr';
  tag.lines.forEach((l, i) => c.fillText(l, x, y + 6.5 + tag.font * 1.12 * (i + 0.5)));
}
/** Loose words over the scene, dark-edged so they read on anything. */
export function drawWords(c: C, text: string, x: number, y: number, px: number, fill: string, max: number) {
  setFont(c, px, 700);
  const w = c.measureText(text).width;
  if (w > max) { px = Math.max(13, (px * max) / w); setFont(c, px, 700); text = clip(c, text, max); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = rtl(text) ? 'rtl' : 'ltr'; c.lineJoin = 'round';
  c.strokeStyle = INK; c.lineWidth = px * 0.26; c.strokeText(text, x, y);
  c.fillStyle = fill; c.fillText(text, x, y);
}

// ---------------------------------------------------------------- the kitchen

/** Black marble tiles, white cabinets above, granite counter below. */
export function paintKitchen(c: C, w: number, h: number) {
  const counter = h - Math.min(96, h * 0.16), cab = Math.min(46, h * 0.07);
  c.fillStyle = '#25272c'; c.fillRect(0, 0, w, h);
  const tw = 74, th = 50;
  for (let r = 0, y = cab; y < counter; r++, y += th)
    for (let i = -1, x = r % 2 ? -tw / 2 : 0; x < w; i++, x += tw) {
      const k = ((r * 7 + i * 13) % 5 + 5) % 5;
      c.fillStyle = ['#2b2e34', '#30333a', '#2d3036', '#32363d', '#2a2d33'][k]; c.fillRect(x + 1, y + 1, tw - 2, th - 2);
      if (k === 3) line(c, `M${x + 12} ${y + 8} Q${x + 34} ${y + 18} ${x + 40} ${y + 40}`, 'rgba(255,255,255,.07)', 1.5);
    }
  const glow = c.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h * 0.4, Math.max(w, h) * 0.6);
  glow.addColorStop(0, 'rgba(255,214,140,.2)'); glow.addColorStop(1, 'rgba(255,214,140,0)');
  c.fillStyle = glow; c.fillRect(0, 0, w, counter);
  c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, cab);
  c.fillStyle = '#d8d2c6'; c.fillRect(0, cab - 5, w, 5);
  for (let x = 0; x < w; x += 118) { c.fillStyle = '#d8d2c6'; c.fillRect(x, 0, 2, cab); c.fillStyle = '#b8924a'; c.fillRect(x + 46, cab - 14, 26, 4); }
  c.fillStyle = '#4a4c52'; c.fillRect(0, counter, w, h - counter);
  c.fillStyle = '#6b6e75'; c.fillRect(0, counter, w, 6);
  for (let i = 0; i < w / 5; i++) { const x = (i * 97) % w, y = counter + 10 + ((i * 53) % Math.max(1, h - counter - 12)); c.fillStyle = i % 3 ? '#5b5e65' : '#34363b'; c.fillRect(x, y, 2.4, 2.4); }
}

/** The shopping bag everything flies out of, its back or its front. (x, y) is the middle of its bottom edge; `puff` 0..1 squashes it after a throw. */
export function drawBag(c: C, part: 'back' | 'front', x: number, y: number, s: number, puff: number) {
  c.save(); c.translate(x, y); c.scale(s * (1 + puff * 0.07), s * (1 - puff * 0.09));
  if (part === 'back') {
    oval(c, 0, 0, 74, 9, 'rgba(0,0,0,.35)', 0);
    line(c, 'M-34 -86 Q-32 -128 0 -128 Q32 -128 34 -86', '#8c6a3c', 8);
    oval(c, 0, -86, 62, 11, '#6b4d28');
    c.restore();
    return;
  }
  shape(c, 'M-62 -86 A62 11 0 0 0 62 -86 L56 -4 Q0 6 -56 -4Z', '#e9d3a5', 3.6);
  shape(c, 'M0 -18 Q-32 -38 -20 -56 Q-8 -64 0 -50 Q8 -64 20 -56 Q32 -38 0 -18Z', '#d9352f', 3);
  c.restore();
}

/** Rosie's head over the counter, watching. `look` -1..1 turns her eyes, `up` 0..1 lifts her, `happy` opens her mouth. */
export function drawRosie(c: C, x: number, y: number, s: number, look: number, up: number, happy: boolean) {
  c.save(); c.translate(x, y - up * 16 * s); c.scale(s, s);
  for (const d of [-1, 1]) { c.save(); c.scale(d, 1); shape(c, 'M20 -46 Q44 -58 46 -34 Q48 -14 36 -8 Q30 -22 20 -28Z', '#17171a', 3); c.restore(); }
  shape(c, 'M-34 0 Q-38 -56 0 -58 Q38 -56 34 0Z', '#17171a', 3);
  shape(c, 'M-4 -57 Q-8 -36 -20 -24 Q-24 0 0 2 Q24 0 20 -24 Q8 -36 4 -57Z', '#f4f2ee', 0);
  for (const [a, b] of [[-11, -14], [10, -16], [-6, -26], [13, -8]]) oval(c, a, b, 1.5, 1.5, '#9a9a9a', 0);
  for (const d of [-1, 1]) { oval(c, d * 17, -34, 6, 6.6, '#fff', 0); oval(c, d * 17 + look * 2.6, -35, 3.4, 4, '#3a2414', 0); }
  oval(c, 0, -20, 7.5, 5.4, INK, 0); oval(c, -2, -22, 2.2, 1.3, 'rgba(255,255,255,.6)', 0);
  if (happy) { shape(c, 'M-9 -9 Q0 -4 9 -9 Q8 6 0 7 Q-8 6 -9 -9Z', '#d9606e', 2.4); } else line(c, 'M0 -15 L0 -10 Q-5 -5 -10 -9 M0 -10 Q5 -5 10 -9', INK, 2.4);
  shape(c, 'M-34 0 L34 0 L32 9 L-32 9Z', '#d93a3a', 2.8);
  c.restore();
}
