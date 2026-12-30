/**
 * The pictures of Pool Crossing, all drawn in code: warm flat shapes with a dark brown line, in the yard's colours
 * (red-brown dirt, cream wall, teal hose, terracotta pots). Everyone is drawn standing at (0, 0), feet down.
 * Looks follow src/shared/characters.ts.
 */
import type { Kind } from './logic';

export type Ctx = CanvasRenderingContext2D;
export const INK = '#3a2618';
const TAU = Math.PI * 2;

/** What someone is up to. */
export type Mood = 'idle' | 'eager' | 'scared' | 'chew' | 'happy' | 'full' | 'soggy' | 'eaten' | 'run';
export interface Pose { t: number; mood: Mood; face?: 1 | -1 }

/** Room each one takes on the bank, in world units. */
export const WIDTH: Record<Kind, number> = { rosie: 88, rabbit: 58, plant: 54, pot: 82, bone: 48 };
export const HEIGHT: Record<Kind, number> = { rosie: 72, rabbit: 66, plant: 56, pot: 96, bone: 26 };

// ---------------------------------------------------------------- small tools

export function rnd(seed: number) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function el(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | null, rot = 0, line = 0) {
  c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); }
}
function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | null, line = 0) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); }
}
/** A closed shape through quadratic points: [x, y] starts, [cx, cy, x, y] curves, [x, y] later is a straight line. */
function shape(c: Ctx, pts: number[][], fill: string | null, line = 0, close = true) {
  c.beginPath();
  pts.forEach((p, i) => (i === 0 ? c.moveTo(p[0], p[1]) : p.length === 4 ? c.quadraticCurveTo(p[0], p[1], p[2], p[3]) : p.length === 6 ? c.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]) : c.lineTo(p[0], p[1])));
  if (close) c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = INK; c.lineWidth = line; c.lineJoin = 'round'; c.stroke(); }
}
/** A limb: a thick line with a dark edge. */
function limb(c: Ctx, pts: number[], w: number, color: string) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [lw, col] of [[w + 3.6, INK], [w, color]] as const) {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(pts[0], pts[1]);
    if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.stroke();
  }
}
const blink = (t: number, seed: number) => (t + seed * 1.7) % 3.7 < 0.13;
function eye(c: Ctx, x: number, y: number, r: number, look: number, shut: boolean, ring = '#fff', dot = '#1c1512') {
  if (shut) { c.strokeStyle = dot === '#1c1512' ? INK : dot; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath(); c.arc(x, y - r * 0.2, r * 0.8, 0.25, Math.PI - 0.25); c.stroke(); return; }
  el(c, x, y, r, r * 1.1, ring, 0, 1.2); el(c, x + look * r * 0.35, y + r * 0.1, r * 0.55, r * 0.62, dot); el(c, x + look * r * 0.35 - r * 0.2, y - r * 0.2, r * 0.2, r * 0.2, '#fff');
}
export function shadow(c: Ctx, w: number, a = 0.2) { el(c, 0, 0, w / 2, w * 0.11, `rgba(50,25,10,${a})`); }

// ---------------------------------------------------------------- Rosie

export function drawRosie(c: Ctx, p: Pose) {
  const { t, mood } = p, coat = '#f7f4ee', black = '#1d1b1e', run = mood === 'run', eager = mood === 'eager', chew = mood === 'chew', happy = mood === 'happy';
  c.save(); c.scale(p.face ?? 1, 1); c.translate(-4, 0);
  const breathe = Math.sin(t * 2.4) * 0.6, bob = run ? Math.abs(Math.sin(t * 16)) * 4 : eager ? Math.sin(t * 9) * 0.8 : breathe, lean = eager ? 4 : 0;
  c.translate(0, -(run ? bob : 0));
  const by = -34 + (chew ? 5 : 0);
  // far legs
  const step = (ph: number) => (run ? Math.sin(t * 22 + ph) * 9 : 0);
  limb(c, [-19, by + 6, -21 + step(2), -2], 4.4, '#dcd7ce'); limb(c, [17, by + 6, 19 + step(1) + lean, -2], 4.4, '#dcd7ce');
  // tail
  const wag = Math.sin(t * (eager || happy || chew ? 17 : 3.2)) * (eager || happy ? 0.45 : chew ? 0.28 : 0.12);
  c.save(); c.translate(-28, by - 6); c.rotate(wag); limb(c, [0, 0, -13, -4, -17, -22], 3.4, coat); c.restore();
  // body: lean, with a deep chest
  shape(c, [[-31, by - 2], [-32, by - 13, -18, by - 13], [2, by - 12 + breathe * 0.4, 17 + lean, by - 15], [28 + lean, by - 10, 25 + lean, by + 4], [20 + lean, by + 15, 10, by + 11], [-8, by + 5, -20, by + 10], [-31, by + 10, -31, by - 2]], coat, 2.4);
  c.save();
  shape(c, [[-31, by - 2], [-32, by - 13, -18, by - 13], [2, by - 12, 17 + lean, by - 15], [28 + lean, by - 10, 25 + lean, by + 4], [20 + lean, by + 15, 10, by + 11], [-8, by + 5, -20, by + 10], [-31, by + 10, -31, by - 2]], null); c.clip();
  el(c, -24, by - 6, 12, 10.5, black, 0.2);
  const r = rnd(7); for (let i = 0; i < 26; i++) el(c, -10 + r() * 34, by - 12 + r() * 22, 0.7 + r() * 0.8, 0.7 + r() * 0.6, 'rgba(120,118,122,.55)');
  c.restore();
  // near legs
  limb(c, [-24, by + 5, -27 + step(0), -1], 4.8, coat); limb(c, [12 + lean * 0.5, by + 7, 13 + step(3) + lean, -1], 4.8, coat);
  // harness
  c.strokeStyle = INK; c.lineWidth = 8.2; c.lineCap = 'butt'; c.beginPath(); c.moveTo(14 + lean, by - 14.5); c.quadraticCurveTo(9 + lean, by - 2, 14 + lean, by + 11.5); c.stroke();
  c.strokeStyle = '#1f9aa6'; c.lineWidth = 5; c.beginPath(); c.moveTo(14 + lean, by - 14); c.quadraticCurveTo(9 + lean, by - 2, 14 + lean, by + 11); c.stroke();
  // neck and head
  const hx = 27 + lean + (chew ? 5 : 0), hy = by - 25 + (chew ? 22 + Math.abs(Math.sin(t * 7)) * 2.4 : eager ? 3 : 0) + breathe * 0.5;
  limb(c, [19 + lean, by - 6, hx - 2, hy + 3], 11, coat);
  c.save(); c.translate(hx, hy); c.rotate(chew ? 0.35 : happy ? -0.18 + Math.sin(t * 8) * 0.06 : eager ? 0.08 : Math.sin(t * 1.1) * 0.03);
  el(c, 0, 0, 13.5, 12.5, black, 0, 2.4);
  // blaze and muzzle
  shape(c, [[-1, -12], [7, -9, 11, -3], [23, -1, 23.5, 5], [22, 11, 11, 10.5], [3, 10, 3, 3], [2, -5, -4, -11.6]], coat, 0);
  c.strokeStyle = INK; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(11.2, -5); c.quadraticCurveTo(23, -2, 23.8, 4); c.quadraticCurveTo(23, 11, 11, 11); c.stroke();
  el(c, 22, 1, 3.8, 3.1, '#1a1718');
  // mouth
  if (chew) { c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.moveTo(20, 7); c.quadraticCurveTo(14, 9, 9, 6.5); c.stroke(); }
  else {
    const open = eager || happy || run ? 1 : 0;
    if (open) { shape(c, [[20, 6.5], [15, 9, 8, 6.5], [9, 15, 15, 15.5], [20, 14, 20, 6.5]], '#7a2631', 1.6); const l = 3 + Math.sin(t * 11) * 1; shape(c, [[11, 9.5], [10.5, 17 + l, 14.5, 18 + l], [18.5, 17 + l, 17, 9]], '#ef8b9b', 1.4); }
    else { c.strokeStyle = INK; c.lineWidth = 1.7; c.beginPath(); c.moveTo(20.5, 6); c.quadraticCurveTo(15, 10, 9, 7); c.stroke(); }
  }
  eye(c, 5.2, -3.6, eager ? 4.2 : 3.4, 1, happy || chew || (!eager && blink(t, 1)), '#fff', happy || chew ? coat : '#1c1512');
  // ear
  c.save(); c.translate(-6, -8); c.rotate(0.35 + (eager ? -0.35 : 0) + (run ? Math.sin(t * 16) * 0.4 : Math.sin(t * 2.1) * 0.05));
  shape(c, [[-4, -2], [-12, 5, -8, 17], [-3, 21, 2, 14], [5, 6, 4, 0]], '#2b282c', 2.2); c.restore();
  c.restore();
  c.restore();
}

// ---------------------------------------------------------------- rabbits

const FUR = [
  { coat: '#fbfaf7', patch: '#fbfaf7', ear: '#f2b8c0', eye: '#c0283a', face: '#fbfaf7' },
  { coat: '#f7f6f2', patch: '#29262a', ear: '#8d6a72', eye: '#1c1512', face: '#f7f6f2' },
  { coat: '#f4f3ef', patch: '#8a8d95', ear: '#d9a9b2', eye: '#1c1512', face: '#f4f3ef' },
];
export function drawRabbit(c: Ctx, p: Pose, look = 0) {
  const { t, mood } = p, f = FUR[look % 3], scared = mood === 'scared', eager = mood === 'eager', full = mood === 'full', soggy = mood === 'soggy', happy = mood === 'happy', run = mood === 'run';
  c.save(); c.scale(p.face ?? 1, 1);
  const shake = scared ? Math.sin(t * 42) * 0.9 : 0, hop = run ? Math.abs(Math.sin(t * 13)) * 7 : 0, fat = full ? 1.28 : 1, breathe = Math.sin(t * 2.8 + look) * 0.5;
  c.translate(shake, -hop);
  // tail, feet
  el(c, -17 * fat, -9, 6, 6, '#fff', 0, 2);
  el(c, -9 * fat, -2.5, 8, 4, f.coat, 0, 2.2); el(c, 9 * fat, -2.5, 8, 4, f.coat, 0, 2.2);
  // body
  el(c, 0, -16, 16 * fat + breathe * 0.3, 15, f.patch === f.coat ? f.coat : f.patch, 0, 2.4);
  el(c, 2, -13.5, 10.5 * fat, 11.5, f.coat);
  // paws
  const py = eager ? -15 + Math.sin(t * 12) * 1.4 : full ? -14 : -13;
  el(c, -5.5, py, 3.6, 4.6, f.coat, 0.3, 1.8); el(c, 5.5, py, 3.6, 4.6, f.coat, -0.3, 1.8);
  // ears, behind the head
  const hy = -36 + (scared ? 2 : 0) + breathe * 0.4;
  const ear = (s: 1 | -1) => {
    const twitch = Math.sin(t * 1.3 + look * 2 + s) > 0.93 ? Math.sin(t * 30) * 0.12 : 0;
    c.save(); c.translate(6 * s, hy - 8); c.rotate(s * (scared ? 1.05 : soggy ? 1.25 : full ? 0.6 : happy ? 0.12 + Math.sin(t * 9) * 0.1 : 0.17) + twitch);
    shape(c, [[-4.6, 2], [-7.5, -14, -2, -23], [0, -26, 2, -23], [7.5, -14, 4.6, 2]], f.patch, 2.3); shape(c, [[-2, -1], [-3.6, -12, 0, -19], [3.6, -12, 2, -1]], f.ear); c.restore();
  };
  ear(-1); ear(1);
  // head
  el(c, 0, hy, 14, 12.5, f.patch, 0, 2.4);
  if (f.patch !== f.face) shape(c, [[-2.4, hy - 11.6], [-1.4, hy - 4, -8.5, hy + 3], [-9.5, hy + 11, 0, hy + 11.6], [9.5, hy + 11, 8.5, hy + 3], [1.4, hy - 4, 2.4, hy - 11.6]], f.face);
  el(c, -9, hy + 4, 2.6, 1.8, 'rgba(240,140,150,.55)'); el(c, 9, hy + 4, 2.6, 1.8, 'rgba(240,140,150,.55)');
  if (soggy) for (const s of [-1, 1]) { c.strokeStyle = INK; c.lineWidth = 1.7; c.beginPath(); for (let a = 0; a < 9; a += 0.4) c.lineTo(6 * s + Math.cos(a + t * 5 * s) * a * 0.42, hy - 1.5 + Math.sin(a + t * 5 * s) * a * 0.42); c.stroke(); }
  else { const shut = happy || full || (!scared && !eager && blink(t, look + 2)); for (const s of [-1, 1]) eye(c, 5.8 * s, hy - 1.5, scared ? 4.3 : 3.5, eager ? 0.9 : scared ? -0.8 : 0.2, shut, f.eye === '#c0283a' ? '#fbe3e5' : '#fff', shut ? '#1c1512' : f.eye); }
  // nose and mouth
  shape(c, [[-2, hy + 3], [2, hy + 3], [0, hy + 5.4]], '#e0707f', 1);
  if (scared) el(c, 0, hy + 8.2, 2.4, 2.6, '#7a2631', 0, 1.3);
  else if (eager) { shape(c, [[-4, hy + 6.4], [0, hy + 8, 4, hy + 6.4], [3.4, hy + 11, 0, hy + 11], [-3.4, hy + 11, -4, hy + 6.4]], '#7a2631', 1.4); box(c, -1.8, hy + 6.8, 3.6, 2.6, 0.8, '#fff'); el(c, 5.4, hy + 9.6 + ((t * 7) % 5), 1.1, 1.7, '#9fd8ea'); }
  else { c.strokeStyle = INK; c.lineWidth = 1.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-3.4, hy + 6.6); c.quadraticCurveTo(-1.6, hy + 9, 0, hy + 6); c.quadraticCurveTo(1.6, hy + 9, 3.4, hy + 6.6); c.stroke(); }
  if (soggy) { // licked from ears to tail
    c.lineWidth = 2; c.strokeStyle = INK; for (const [x, y, a] of [[-13, hy - 5, -2.4], [13, hy - 5, -0.7], [-16, -20, 2.9], [16, -20, 0.2], [0, hy - 12, -1.5]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); c.stroke(); }
    for (let i = 0; i < 4; i++) { const k = (t * 0.9 + i * 0.27) % 1; el(c, -15 + i * 10, -34 + k * 32, 1.7, 2.7, `rgba(150,215,235,${1 - k})`); }
  }
  if (full) el(c, 3, -12, 8, 7, 'rgba(150,200,110,.35)');
  c.restore();
}

// ---------------------------------------------------------------- plants

function leaf(c: Ctx, x: number, y: number, len: number, w: number, a: number, fill: string, line = 1.8) {
  c.save(); c.translate(x, y); c.rotate(a); shape(c, [[0, 0], [w, -len * 0.45, 0, -len], [-w, -len * 0.45, 0, 0]], fill, line);
  c.strokeStyle = 'rgba(40,60,20,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -2); c.lineTo(0, -len * 0.75); c.stroke(); c.restore();
}
function clayPot(c: Ctx, w: number, h: number, clay: string, rim: string) {
  shape(c, [[-w * 0.42, -h], [w * 0.42, -h], [w * 0.31, 0], [-w * 0.31, 0]], clay, 2.3); box(c, -w / 2, -h - 5, w, 8, 2.5, rim, 2.3);
  c.fillStyle = 'rgba(255,240,220,.28)'; c.fillRect(-w * 0.33, -h + 5, 3, h - 9);
}
function smile(c: Ctx, y: number, s: number, scared: boolean, t: number, seed: number) {
  if (scared) { for (const k of [-1, 1]) el(c, k * 5 * s, y, 1.7 * s, 2.3 * s, INK); el(c, 0, y + 5 * s, 1.8 * s, 2.1 * s, INK); return; }
  c.strokeStyle = INK; c.lineWidth = 1.6; c.lineCap = 'round';
  for (const k of [-1, 1]) if (blink(t, seed + 5)) { c.beginPath(); c.moveTo(k * 5 * s - 1.6, y); c.lineTo(k * 5 * s + 1.6, y); c.stroke(); } else el(c, k * 5 * s, y, 1.5 * s, 1.9 * s, INK);
  c.beginPath(); c.arc(0, y + 1.5 * s, 2.9 * s, 0.35, Math.PI - 0.35); c.stroke();
}
export function drawPlant(c: Ctx, p: Pose, look = 0) {
  const { t, mood } = p, scared = mood === 'scared', sway = Math.sin(t * (scared ? 26 : 1.8) + look) * (scared ? 0.05 : 0.04) + (mood === 'happy' ? Math.sin(t * 9) * 0.12 : 0);
  c.save();
  c.save(); c.translate(0, -23); c.rotate(sway);
  if (mood === 'eaten') { limb(c, [0, 0, 1, -7], 3, '#7fae4c'); limb(c, [-6, 0, -9, -4], 2.4, '#7fae4c'); limb(c, [6, 0, 8, -5], 2.4, '#7fae4c'); }
  else if (look % 3 === 0) { // lettuce
    for (const [a, l] of [[-1.15, 20], [1.15, 20], [-0.7, 26], [0.7, 26]]) leaf(c, 0, 1, l, 13, a, '#6ea043'); for (const [a, l] of [[-0.35, 28], [0.35, 28], [0, 25]]) leaf(c, 0, 1, l, 12, a, '#96c95a');
  } else if (look % 3 === 1) { // sunflower
    limb(c, [0, 2, 2, -10, 0, -20], 3, '#6ea043'); leaf(c, 0, -3, 17, 9, -1.1, '#7fb04c'); leaf(c, 0, -5, 17, 9, 1.15, '#7fb04c');
    for (let i = 0; i < 10; i++) { c.save(); c.translate(0, -23); c.rotate((i / 10) * TAU); shape(c, [[0, 0], [5.5, -8, 0, -14], [-5.5, -8, 0, 0]], '#f2b92e', 1.5); c.restore(); }
    el(c, 0, -23, 6.6, 6.6, '#7a4a24', 0, 1.8);
  } else { // strawberries
    for (const [a, l] of [[-1.2, 20], [1.2, 20], [-0.6, 25], [0.6, 25], [0, 27]]) leaf(c, 0, 1, l, 14, a, a ? '#5f9a48' : '#7fb556');
    for (const [x, y] of [[-12, -5], [11, -8], [1, -14]]) { shape(c, [[x, y + 9], [x - 8, y + 1, x - 4.5, y - 3], [x, y - 5, x + 4.5, y - 3], [x + 8, y + 1, x, y + 9]], '#dc3f3c', 1.7); el(c, x - 1.5, y, 0.7, 0.9, '#ffe9b0'); el(c, x + 1.8, y + 2.5, 0.7, 0.9, '#ffe9b0'); }
  }
  c.restore();
  clayPot(c, 33, 21, '#c8693f', '#d97f52');
  smile(c, -12, 0.9, scared || mood === 'eaten', t, look);
  c.restore();
}
export function drawPot(c: Ctx, p: Pose) {
  const { t, mood } = p, scared = mood === 'scared', sway = Math.sin(t * (scared ? 24 : 1.3)) * 0.022 + (mood === 'happy' ? Math.sin(t * 8) * 0.06 : 0);
  c.save();
  c.save(); c.translate(0, -30); c.rotate(sway);
  limb(c, [0, 4, -2, -12, 1, -26], 6, '#8a5c36');
  if (mood === 'eaten') { limb(c, [0, -18, 9, -28], 3.4, '#8a5c36'); limb(c, [0, -20, -10, -31], 3.4, '#8a5c36'); leaf(c, 9, -28, 10, 6, 0.8, '#7fb04c'); }
  else {
    const puff: [number, number, number][] = [[-18, -33, 14], [18, -33, 14], [-10, -47, 14], [11, -47, 14], [0, -36, 17]];
    for (const [x, y, r] of puff) el(c, x, y, r + 1.2, r + 0.6, INK); for (const [x, y, r] of puff) el(c, x, y, r - 1.1, r - 1.6, '#5f963f'); for (const [x, y, r] of puff) el(c, x - 3, y - 4, r * 0.55, r * 0.42, '#7fb556');
    for (const [x, y] of [[-20, -28], [-6, -48], [15, -43], [21, -27], [1, -30]]) { el(c, x, y, 5.2, 4.4, '#f6d13a', 0.5, 1.6); el(c, x - 1.4, y - 1.4, 1.5, 1.1, '#fff4b8'); }
  }
  c.restore();
  clayPot(c, 52, 29, '#2f7f97', '#3f9ab2'); c.strokeStyle = '#f4ecd8'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 8; i++) c.lineTo(-19 + i * 4.75, -22 + (i % 2) * 4); c.stroke();
  smile(c, -13, 1.05, scared || mood === 'eaten', t, 9);
  c.restore();
}
export function drawBone(c: Ctx) {
  c.save(); c.translate(0, -10); c.rotate(-0.16);
  const ends = (g: number, col: string) => { for (const [x, y] of [[-15, -4.6], [-15, 4.6], [15, -4.6], [15, 4.6]]) el(c, x, y, 5.6 + g, 5.6 + g, col); box(c, -15 - g * 0.4, -4.4 - g, 30 + g * 0.8, 8.8 + g * 2, 2, col); };
  ends(2.1, INK); ends(0, '#f4e6c8'); el(c, -14, -6, 2.6, 1.8, '#fffaf0'); box(c, -10, -3, 20, 1.8, 0.8, '#fffaf0');
  c.restore();
}

export function drawKind(c: Ctx, k: Kind, p: Pose, look = 0) {
  if (k === 'rosie') drawRosie(c, p); else if (k === 'rabbit') drawRabbit(c, p, look); else if (k === 'plant') drawPlant(c, p, look); else if (k === 'pot') drawPot(c, p); else drawBone(c);
}

// ---------------------------------------------------------------- Bentzi and the flamingo float

/** Bentzi from the waist up. `stroke` is the paddle's swing, -1 to 1, 0 at rest. */
export function drawBentzi(c: Ctx, t: number, stroke: number, mood: 'calm' | 'worried' | 'happy') {
  const skin = '#e8b48f', beard = '#5a3b26', hair = '#4a3222', shirt = '#232227';
  c.save(); c.translate(0, Math.sin(t * 2.2) * 0.6);
  const up = mood === 'happy' ? 1 : 0;
  shape(c, [[-17, 4], [-20, -18, -9, -22], [9, -22], [20, -18, 17, 4]], shirt, 2.4);
  // arms
  if (up) { limb(c, [-14, -14, -25, -22, -21, -40], 6.4, skin); limb(c, [14, -14, 25, -22, 21, -40], 6.4, skin); }
  else if (mood === 'worried') { limb(c, [-14, -13, -23, -14, -13, -31], 6.4, skin); limb(c, [14, -13, 23, -14, 13, -31], 6.4, skin); }
  else { limb(c, [-14, -13, -25, -10, -21 + stroke * 4, -5], 6.4, skin); limb(c, [13, -12, 9, 0, -13 + stroke * 4, -15], 6.4, skin); }
  limb(c, [-13, -17, -18, -12], 7.6, shirt); limb(c, [13, -17, 18, -12], 7.6, shirt);
  // head
  c.save(); c.translate(0, -34);
  el(c, -13.5, 1, 3, 4, skin, 0, 2); el(c, 13.5, 1, 3, 4, skin, 0, 2);
  el(c, 0, 0, 13.6, 14, skin, 0, 2.4);
  shape(c, [[-13.4, -1], [-14, 17, 0, 18.5], [14, 17, 13.4, -1], [9, 5, 4, 3.4], [0, 2.4, -4, 3.4], [-9, 5, -13.4, -1]], beard, 2.2);
  shape(c, [[-14, -2], [-15, -17, 0, -17], [15, -17, 14, -2], [10, -9, 0, -9.4], [-10, -9, -14, -2]], hair, 2.2);
  // sunglasses pushed up
  c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, -10); c.lineTo(13, -10); c.stroke(); box(c, -11, -14, 9.4, 6.6, 2.4, '#26303a', 1.8); box(c, 1.6, -14, 9.4, 6.6, 2.4, '#26303a', 1.8); el(c, -8, -12.2, 2, 0.9, 'rgba(255,255,255,.55)'); el(c, 4.8, -12.2, 2, 0.9, 'rgba(255,255,255,.55)');
  if (mood === 'worried') { for (const s of [-1, 1]) eye(c, 5 * s, -1.5, 3.6, 0, false); el(c, 0, 10, 3.2, 3.8, '#7a2631', 0, 1.6); }
  else { const shut = up > 0 || blink(t, 4); for (const s of [-1, 1]) if (shut) eye(c, 5 * s, -2, 3, 0, true); else el(c, 5 * s, -2, 1.8, 2.3, INK); shape(c, [[-5, 8], [0, 9.4, 5, 8], [4, 13.5, 0, 13.5], [-4, 13.5, -5, 8]], '#fff', 1.5); }
  el(c, 0, 2.4, 2.6, 2, '#dd9f7a');
  c.restore();
  c.restore();
}

/** The paddle in his hands, over the side of the float. Drawn from the same place as he is, after the front of the float. */
export function drawPaddle(c: Ctx, stroke: number) {
  c.save(); c.translate(-17 + stroke * 4, -10); c.rotate(0.42 + stroke * 0.42);
  limb(c, [0, -20, 0, 24], 3, '#d8ac72'); shape(c, [[-5, 20], [-9, 39, 0, 42], [9, 39, 5, 20]], '#f2b92e', 2.2); c.restore();
}

/** Half the float's length for its number of places. */
export const floatHalf = (seats: number) => (seats > 1 ? 96 : 78);
/** Where places are on the float, from its middle: the paddler first, then the passengers. */
export const seatsAt = (seats: number) => (seats > 1 ? { bentzi: -54, seats: [-6, 44] } : { bentzi: -40, seats: [22] });
/** The part of the float behind whoever sits in it. */
export function drawFloatBack(c: Ctx, seats: number, t: number) {
  const h = floatHalf(seats);
  el(c, 0, 14, h + 10, 15, 'rgba(255,255,255,.28)'); el(c, 0, 13, h + 3, 12, 'rgba(20,70,80,.28)');
  // tail feathers
  for (const [a, col] of [[-0.9, '#f7a3b5'], [-0.45, '#fbc0cb'], [-0.05, '#f7a3b5']] as const) { c.save(); c.translate(-h + 6, -2); c.rotate(a - 1.0 + Math.sin(t * 2) * 0.03); shape(c, [[0, 3], [9, -10, 0, -25], [-9, -10, 0, 3]], col, 2.1); c.restore(); }
  el(c, 0, 0, h, 15, '#e06a88', 0, 2.6); el(c, 0, 1, h - 13, 8, '#b84766');
}
/** The part in front of them, with the flamingo's neck. */
export function drawFloatFront(c: Ctx, seats: number, t: number) {
  const h = floatHalf(seats);
  shape(c, [[-h, 0], [-h, 18, 0, 19], [h, 18, h, 0], [h - 9, 8.5, 0, 9.5], [-h + 9, 8.5, -h, 0]], '#f58aa3', 2.6);
  c.strokeStyle = 'rgba(255,240,244,.75)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-h * 0.7, 10.5); c.quadraticCurveTo(-h * 0.35, 13.2, h * 0.05, 13.4); c.stroke();
  // neck and head
  c.save(); c.translate(h - 6, 3); c.rotate(Math.sin(t * 1.7) * 0.03);
  c.lineCap = 'round'; for (const [w, col] of [[14.4, INK], [9.8, '#f58aa3']] as const) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(20, -8, -4, -32, 7, -44); c.stroke(); }
  el(c, 8, -45, 9, 8, '#f58aa3', 0, 2.4);
  shape(c, [[13, -50], [24, -48, 23, -36], [18, -38, 12, -39]], '#fff6ea', 2); shape(c, [[21.8, -44], [24, -40, 23, -36], [20, -37, 18.5, -38.2]], '#2a2226', 1.4);
  el(c, 8.6, -47, 2.2, 2.6, '#fff', 0, 1.2); el(c, 9.2, -46.6, 1.1, 1.4, INK);
  c.restore();
}

// ---------------------------------------------------------------- turtles

/** One of the two sliders. Out of the water it stands on its feet; in it, only the top shows. */
export function drawTurtle(c: Ctx, t: number, swim: boolean, seed = 0) {
  const skin = '#5d7d33', stripe = '#e3cf4a', k = Math.sin(t * 1.4 + seed * 3), out = swim ? 0 : k * 0.8;
  c.save();
  if (swim) { el(c, 0, 1, 25, 7, 'rgba(255,255,255,.25)'); c.save(); c.beginPath(); c.rect(-60, -60, 120, 62); c.clip(); }
  if (!swim) { limb(c, [-10, -5, -13, -1], 4.4, skin); limb(c, [10, -5, 12, -1], 4.4, skin); }
  else { const pad = Math.sin(t * 5 + seed) * 4; limb(c, [12, 0, 19 + pad, 3], 4, skin); limb(c, [-12, 0, -18 - pad, 3], 4, skin); }
  // head
  limb(c, [12, -8, 20 + out, -14 + (swim ? 2 : 0)], 6.5, skin); el(c, 23 + out, -16 + (swim ? 2 : 0), 6.6, 5.6, skin, -0.15, 2);
  c.save(); c.translate(23 + out, -16 + (swim ? 2 : 0)); c.strokeStyle = stripe; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-6, 2.6); c.lineTo(4, 3); c.moveTo(-5.5, -2.6); c.lineTo(0, -2); c.stroke(); el(c, -2.2, 0.4, 2.8, 1.5, '#c8382b'); if (blink(t, seed + 8) || (!swim && k > 0.55)) { c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.moveTo(1, -1.6); c.lineTo(4, -1.4); c.stroke(); } else { el(c, 2.6, -1.8, 1.7, 1.8, '#fdf6d8'); el(c, 3, -1.7, 0.9, 1.2, INK); } c.restore();
  // shell
  shape(c, [[-19, -5], [-17, -24, 1, -24], [18, -23, 17, -5], [0, -1, -19, -5]], '#5b5a2e', 2.4);
  c.strokeStyle = '#3b3a1c'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-7, -21); c.lineTo(-4, -12); c.lineTo(-10, -4); c.moveTo(-4, -12); c.lineTo(6, -12); c.lineTo(9, -21); c.moveTo(6, -12); c.lineTo(11, -4); c.stroke();
  c.strokeStyle = '#8f8c45'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(-13, -14); c.quadraticCurveTo(-10, -20, -3, -21); c.stroke();
  if (swim) { c.restore(); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(1, 1, 22, 3.4, 0, 0.1, Math.PI - 0.1); c.stroke(); }
  c.restore();
}

// ---------------------------------------------------------------- bubbles, dust, stars

/** What someone is thinking of eating, or why Bentzi is worried. */
export function drawThought(c: Ctx, k: Kind, look: number, t: number, side: 1 | -1) {
  const s = 1 + Math.sin(t * 7) * 0.03; c.save(); c.scale(s, s);
  el(c, -side * 3, 13, 2.6, 2.4, '#fffaf0', 0, 1.8); el(c, side, 5, 4, 3.4, '#fffaf0', 0, 1.8);
  el(c, side * 12, -17, 24, 19, '#fffaf0', 0, 2.4);
  const z = k === 'pot' ? 0.32 : k === 'plant' ? 0.56 : 0.47; c.translate(side * 12, k === 'pot' ? -2 : -1.5); c.scale(z, z); drawKind(c, k, { t, mood: 'scared' }, look); c.restore();
}
export function drawArrow(c: Ctx, x0: number, y0: number, x1: number, y1: number, t: number) {
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 20;
  c.save(); c.lineCap = 'round';
  for (const [w, col] of [[7.5, '#fffaf0'], [4, '#d8362a']] as const) {
    c.strokeStyle = col; c.lineWidth = w; c.setLineDash([9, 8]); c.lineDashOffset = -t * 34; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, x1, y1); c.stroke(); c.setLineDash([]);
    const a = Math.atan2(y1 - my, x1 - mx); c.beginPath(); c.moveTo(x1 - Math.cos(a - 0.55) * 11, y1 - Math.sin(a - 0.55) * 11); c.lineTo(x1, y1); c.lineTo(x1 - Math.cos(a + 0.55) * 11, y1 - Math.sin(a + 0.55) * 11); c.stroke();
  }
  c.restore();
}
/** A comic cloud of dust, with an ear or a paw poking out. */
export function drawCloud(c: Ctx, t: number, size: number, who: 'chase' | 'munch', look: number) {
  c.save();
  if (who === 'chase') {
    const pop = (n: number) => Math.floor(t * 9 + n) % 3 === 0;
    for (let i = 0; i < 6; i++) if (pop(i)) { const a = (i / 6) * TAU + t; c.save(); c.translate(Math.cos(a) * size * 0.95, -24 + Math.sin(a) * size * 0.68); c.rotate(a + 1.57); if (i % 2) shape(c, [[-4, 2], [-7, -12, 0, -22], [7, -12, 4, 2]], FUR[look % 3].patch, 2.2); else { limb(c, [0, 2, 0, -17], 5.4, '#f7f4ee'); } c.restore(); }
  }
  const r = rnd(Math.floor(t * 9)), puffs: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; puffs.push([Math.cos(a) * size * (0.62 + r() * 0.16), -24 + Math.sin(a) * size * 0.42, size * (0.3 + r() * 0.1)]); }
  puffs.push([0, -24, size * 0.6]);
  const col = who === 'chase' ? '#ead9bf' : '#cfe3a8';
  for (const [x, y, q] of puffs) el(c, x, y, q + 2.2, q + 1.6, INK); for (const [x, y, q] of puffs) el(c, x, y, q, q - 0.6, col); for (const [x, y, q] of puffs.slice(0, 5)) el(c, x - q * 0.2, y - q * 0.3, q * 0.5, q * 0.35, 'rgba(255,255,255,.5)');
  if (who === 'chase') for (let i = 0; i < 3; i++) star(c, -size * 0.6 + i * size * 0.6, -24 - size * 0.75 + Math.sin(t * 8 + i) * 4, 7, '#f6d13a');
  c.restore();
}
export function star(c: Ctx, x: number, y: number, r: number, fill: string, line = 2) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, q = i % 2 ? r * 0.46 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = line; c.lineJoin = 'round'; c.stroke();
}

// ---------------------------------------------------------------- the yard

export const W = 390, H = 600;
/** The pool's rim in world units, and the stone in the middle. */
export const POOL = { x: 10, y: 172, w: 370, h: 256 };
export const STONE = { x: 303, y: 306 };

/** Everything that stands still, over whatever part of the yard is on the screen. */
export function paintYard(c: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const r = rnd(41);
  c.fillStyle = '#ad7750'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  // packed earth: soft patches, then gravel and dry leaves
  for (let i = 0; i < 90; i++) el(c, -260 + r() * 910, -160 + r() * 920, 26 + r() * 46, 9 + r() * 15, r() < 0.5 ? 'rgba(197,140,98,.32)' : 'rgba(134,84,52,.2)');
  for (let i = 0; i < 520; i++) el(c, -260 + r() * 910, 40 + r() * 720, 0.8 + r() * 1.5, 0.6 + r(), r() < 0.5 ? 'rgba(236,205,165,.6)' : 'rgba(96,58,36,.4)');
  // the far side is the green side: that's why everyone wants to go there
  for (let i = 0; i < 46; i++) el(c, x0 + 6 + ((x1 - x0 - 12) * (i + r())) / 46, 78 + r() * 62, 34 + r() * 26, 19 + r() * 12, ['#86a94c', '#7da047', '#8fb454'][i % 3]);
  for (let i = 0; i < 150; i++) { const gx = x0 + r() * (x1 - x0), gy = 56 + r() * 102; c.strokeStyle = r() < 0.5 ? '#6b8f3a' : '#a9cb6c'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(gx - 2.5, gy); c.lineTo(gx - 3.5, gy - 5); c.moveTo(gx, gy); c.lineTo(gx, gy - 7); c.moveTo(gx + 2.5, gy); c.lineTo(gx + 4, gy - 5); c.stroke(); }
  for (let i = 0; i < 16; i++) { const gx = x0 + r() * (x1 - x0), gy = 62 + r() * 90; for (let k = 0; k < 5; k++) el(c, gx + Math.cos(k * 1.257) * 2.6, gy + Math.sin(k * 1.257) * 2.6, 1.9, 1.9, i % 2 ? '#fffaf0' : '#f7b8c6'); el(c, gx, gy, 1.5, 1.5, '#f2b92e'); }
  // the yard wall along the back
  const wy = 46;
  c.fillStyle = '#eadcc0'; c.fillRect(x0, Math.min(y0, -400), x1 - x0, wy + 400 + 0); c.fillStyle = 'rgba(160,120,80,.16)'; c.fillRect(x0, wy - 14, x1 - x0, 14); c.fillStyle = INK; c.fillRect(x0, wy - 1, x1 - x0, 2.6);
  for (let i = 0; i < 26; i++) { const x = -250 + r() * 890, y = -120 + r() * 150; c.strokeStyle = 'rgba(170,135,95,.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5 + r() * 9, y + 2 - r() * 4); c.stroke(); }
  c.fillStyle = 'rgba(70,38,18,.2)'; c.fillRect(x0, wy + 1.6, x1 - x0, 8);
  // climbing plant and a pallet planter
  for (const [cx, n] of [[-30, 12], [420, 12], [150, 0]] as const) for (let i = 0; i < n; i++) leaf(c, cx + (r() - 0.5) * 90, wy - 2 - r() * 90, 13 + r() * 8, 9, (r() - 0.5) * 2.4, r() < 0.5 ? '#5d8a3a' : '#7aa84b', 1.6);
  for (const px of [18, 372]) { for (let i = 0; i < 7; i++) leaf(c, px + (r() - 0.5) * 46, wy - 6, 15 + r() * 10, 9, (r() - 0.5) * 1.5, r() < 0.5 ? '#6ea043' : '#8abf55', 1.6); box(c, px - 32, wy - 10, 64, 17, 2, '#c4a57a', 2.2); c.strokeStyle = 'rgba(90,60,35,.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(px - 31, wy - 2); c.lineTo(px + 31, wy - 2); c.stroke(); }
  // the teal hose, along the near edge
  c.lineCap = 'round'; for (const [w, col, d] of [[8, 'rgba(50,25,10,.25)', 3], [7, INK, 0], [4.2, '#1f9aa6', 0], [1.2, 'rgba(210,250,255,.6)', -1]] as const) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0 - 10, 588 + d); c.bezierCurveTo(40, 560 + d, 90, 612 + d, 170, 590 + d); c.bezierCurveTo(250, 566 + d, 300, 606 + d, x1 + 10, 580 + d); c.stroke(); }
  for (let i = 0; i < 46; i++) { const x = -240 + r() * 870, y = 60 + r() * 700; if (x > POOL.x - 14 && x < POOL.x + POOL.w + 14 && y > POOL.y - 12 && y < POOL.y + POOL.h + 14) continue; leaf(c, x, y, 8 + r() * 5, 4.4, r() * 6.3, ['#c98a3c', '#8fae4a', '#b5622f'][Math.floor(r() * 3)], 1.2); }
  // the pool: dug in, with a metal rim
  const { x, y, w, h } = POOL;
  box(c, x - 7, y - 4, w + 14, h + 16, 40, 'rgba(60,32,16,.32)');
  box(c, x, y, w, h, 36, '#c3c9c8', 2.6); box(c, x + 4, y + 3, w - 8, h - 9, 33, '#e3e8e6');
  box(c, x + 11, y + 10, w - 22, h - 21, 27, '#4b9f9c', 2.4);
  c.save(); box(c, x + 12, y + 11, w - 24, h - 23, 26, null); c.clip();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#3f8f8f'); g.addColorStop(0.25, '#5cb3ab'); g.addColorStop(1, '#86d0c0'); c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(20,60,66,.28)'; c.fillRect(x, y, w, 20);
  for (let i = 0; i < 16; i++) el(c, x + r() * w, y + 30 + r() * (h - 40), 8 + r() * 22, 3 + r() * 5, 'rgba(38,110,112,.16)');
  c.restore();
}
/** Moving light on the water. */
export function drawWater(c: Ctx, t: number) {
  const r = rnd(5); c.lineCap = 'round'; c.lineWidth = 2;
  for (let i = 0; i < 17; i++) {
    const k = (t * 0.16 + r()) % 1, x = POOL.x + 30 + r() * (POOL.w - 80) + Math.sin(t * 0.6 + i) * 6, y = POOL.y + 28 + r() * (POOL.h - 58), len = 9 + r() * 17;
    c.strokeStyle = `rgba(240,255,250,${0.5 * Math.sin(k * Math.PI)})`; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y - 3, x + len, y); c.stroke();
  }
}
export function drawStone(c: Ctx, t: number, free: boolean) {
  const { x, y } = STONE; c.save(); c.translate(x, y);
  c.strokeStyle = `rgba(255,255,255,${0.35 + Math.sin(t * 2) * 0.12})`; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 13, 55 + Math.sin(t * 2) * 1.5, 19, 0, 0, TAU); c.stroke();
  shape(c, [[-49, 6], [-51, 22, -26, 24], [0, 28, 28, 24], [51, 21, 48, 4]], '#7b766c', 2.4);
  shape(c, [[-49, 4], [-46, -11, -18, -14], [14, -18, 36, -10], [52, -2, 47, 8], [36, 19, 2, 18], [-40, 18, -49, 4]], '#aaa498', 2.4);
  shape(c, [[-38, 1], [-34, -8, -12, -10], [12, -12, 24, -7], [2, -5, -14, -1], [-26, 5, -38, 1]], '#c3bdaf');
  if (free) { c.setLineDash([6, 6]); c.strokeStyle = 'rgba(255,250,235,.9)'; c.lineWidth = 2; c.beginPath(); c.ellipse(-2, 3, 30, 10, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
  c.restore();
}
