/**
 * Paints the battlefields. The walls behind are the house as the other games draw it, seen from a slug's height:
 * the Squeegee bathroom, the Cabinet Breaker kitchen and the Garden Defense yard, scaled up. In front stand the
 * pieces from maps.ts, in the same ink-and-wash colours; explosions cut holes straight through them.
 */
import { paintRoom } from '../squeegee/room';
import { makeBed } from '../squeegee/sim';
import { drawBackground as paintKitchen, drawItem } from '../cabinet-breaker/art';
import { BOARD_W, COL_W, ITEM_H } from '../cabinet-breaker/levels';
import { makeLayout, paintBackground as paintYard } from '../garden-defense/art';
import { H, W, type BattleMap, type Piece } from './maps';

export type Ctx = CanvasRenderingContext2D;
export const INK = '#2b1d16';
export const PAD = 420; // wall painted beyond the field on each side
export const PAD_TOP = 300;
export const TS = 1.5; // terrain canvas pixels per unit

export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return c;
}
function rnd(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

// ---------------------------------------------------------------- small drawing kit

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}
function pathOf(c: Ctx, p: [number, number][], close = true) {
  c.beginPath();
  p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}
/** Fills the current path, shades its right and lower side, and inks the outline. */
function ink(c: Ctx, fill: string, lw = 4, shade = 0.16) {
  c.fillStyle = fill;
  c.fill();
  if (shade) {
    c.save();
    c.clip();
    c.strokeStyle = `rgba(43,29,22,${shade})`;
    c.lineWidth = 26;
    c.translate(-9, -9);
    c.stroke();
    c.restore();
  }
  c.strokeStyle = INK;
  c.lineWidth = lw;
  c.lineJoin = 'round';
  c.stroke();
}
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 4, shade = 0.16) => { rr(c, x, y, w, h, r); ink(c, fill, lw, shade); };
const blob = (c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, lw = 4, shade = 0.16) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ink(c, fill, lw, shade); };
const shape = (c: Ctx, p: [number, number][], fill: string, lw = 4, shade = 0.16) => { pathOf(c, p); ink(c, fill, lw, shade); };
function line(c: Ctx, p: [number, number][], col = INK, lw = 3) {
  pathOf(c, p, false);
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.stroke();
}
/** Diagonal pen hatching inside a box, like the bathroom drawing. */
function hatch(c: Ctx, x: number, y: number, w: number, h: number, gap = 9, a = 0.2) {
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.strokeStyle = `rgba(43,29,22,${a})`; c.lineWidth = 1.6;
  c.beginPath();
  for (let q = -h; q < w; q += gap) { c.moveTo(x + q, y + h); c.lineTo(x + q + h, y); }
  c.stroke();
  c.restore();
}
const gloss = (c: Ctx, x: number, y: number, w: number, h: number, a = 0.5) => { c.fillStyle = `rgba(255,255,255,${a})`; rr(c, x, y, w, h, w / 2); c.fill(); };
function leafAt(c: Ctx, x: number, y: number, len: number, ang: number, w: number, col: string) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.5, -w, len, 0); c.quadraticCurveTo(len * 0.5, w, 0, 0);
  ink(c, col, 3, 0);
  line(c, [[4, 0], [len * 0.8, 0]], 'rgba(43,29,22,0.5)', 1.6);
  c.restore();
}

// ---------------------------------------------------------------- pieces

function wood(c: Ctx, x: number, y: number, w: number, h: number, col = '#c98f55', r = 4) {
  box(c, x, y, w, h, r, col, 4, 0.12);
  c.save(); rr(c, x, y, w, h, r); c.clip();
  c.strokeStyle = 'rgba(90,50,20,0.35)'; c.lineWidth = 1.8;
  const q = rnd(Math.round(x * 7 + y * 13 + w));
  const long = w >= h;
  for (let i = 0; i < Math.max(2, (long ? h : w) / 9); i++) {
    const o = q() * (long ? h : w);
    c.beginPath();
    if (long) { c.moveTo(x + q() * w * 0.4, y + o); c.quadraticCurveTo(x + w * 0.5, y + o + (q() - 0.5) * 8, x + w * (0.6 + q() * 0.4), y + o); }
    else { c.moveTo(x + o, y + q() * h * 0.4); c.quadraticCurveTo(x + o + (q() - 0.5) * 8, y + h * 0.5, x + o, y + h * (0.6 + q() * 0.4)); }
    c.stroke();
  }
  c.restore();
}

function bottle(c: Ctx, x: number, y: number, w: number, h: number, col: string, label: string, kind: number) {
  box(c, x + w * 0.27, y - h - 18, w * 0.45, 22, 3, kind === 2 ? '#3a3a40' : '#f4efe2');
  box(c, x, y - h, w, h, 11, col);
  box(c, x + w * 0.16, y - h * 0.66, w * 0.68, h * 0.4, 3, label, 2.4, 0);
  if (kind === 0) { blob(c, x + w * 0.5, y - h * 0.46, w * 0.16, w * 0.16, '#5a92d8', 2, 0); }
  if (kind === 1) { line(c, [[x + w * 0.3, y - h * 0.5], [x + w * 0.7, y - h * 0.5]], '#c0386a', 3); line(c, [[x + w * 0.3, y - h * 0.4], [x + w * 0.6, y - h * 0.4]], '#c0386a', 3); }
  if (kind === 2) leafAt(c, x + w * 0.32, y - h * 0.42, w * 0.38, -0.5, 6, '#7aa457');
  gloss(c, x + 6, y - h + 10, 5, h * 0.55);
}

function pot(c: Ctx, x: number, y: number, w: number, h: number, col = '#c06a3e') {
  shape(c, [[x + w * 0.06, y + h * 0.18], [x + w * 0.94, y + h * 0.18], [x + w * 0.82, y + h], [x + w * 0.18, y + h]], col);
  hatch(c, x + w * 0.6, y + h * 0.25, w * 0.22, h * 0.7, 7);
  box(c, x, y, w, h * 0.24, 5, col);
}

function paintPiece(c: Ctx, p: Piece) {
  const { x, y } = p;
  c.save();
  c.translate(x, y);
  switch (p.k) {
    case 'item': {
      c.translate(0, -26 * p.z);
      c.scale(p.z, p.z);
      drawItem(c, p.item as Parameters<typeof drawItem>[1], 0, 0, COL_W - 4, ITEM_H, 0, 0);
      break;
    }
    // ---------------- bathroom
    case 'toilet': {
      shape(c, [[84, 178], [272, 180], [250, 250], [200, 292], [186, 420], [20, 420], [20, 180]], '#f3f1ea');
      hatch(c, 150, 260, 60, 160, 9, 0.16);
      line(c, [[34, 372], [178, 372]], 'rgba(43,29,22,0.35)', 2.5);
      box(c, 0, 0, 96, 190, 14, '#f3f1ea');
      box(c, -8, -18, 112, 24, 10, '#fbfaf5');
      box(c, 34, -30, 28, 14, 6, '#aeb7ba');
      line(c, [[48, -30], [48, -18]], INK, 2.5);
      box(c, 84, 158, 196, 24, 12, '#c98f55');
      gloss(c, 12, 16, 8, 110, 0.9);
      gloss(c, 110, 163, 120, 5, 0.45);
      // Bentzi's reading material
      break;
    }
    case 'towels': {
      const cols = ['#d9806a', '#7fa7a4', '#f0e2c0', '#5f8fb0'];
      [[8, 0, 196, 52], [0, 50, 214, 54], [10, 102, 200, 52], [-4, 152, 222, 56]].forEach(([a, b, w, h], i) => {
        box(c, a, b, w, h, 24, cols[i]);
        line(c, [[a + 26, b + h * 0.5], [a + w - 8, b + h * 0.46]], 'rgba(43,29,22,0.45)', 2.4);
        for (let k = 0; k < 7; k++) line(c, [[a + 40 + k * 24, b + h * 0.18], [a + 40 + k * 24, b + h * 0.34]], 'rgba(255,255,255,0.65)', 3);
        c.beginPath(); c.arc(a + 24, b + h * 0.5, h * 0.24, 1.6, 4.9); c.strokeStyle = 'rgba(43,29,22,0.5)'; c.lineWidth = 2.4; c.stroke();
      });
      break;
    }
    case 'vanity': {
      wood(c, 34, 30, 26, 420, '#a8713f'); wood(c, 400, 30, 26, 420, '#a8713f');
      wood(c, 34, 190, 392, 20, '#b98049');
      c.beginPath(); c.moveTo(118, -78); c.quadraticCurveTo(126, 2, 188, 2); c.lineTo(272, 2); c.quadraticCurveTo(334, 2, 342, -78); c.lineTo(318, -78); c.quadraticCurveTo(306, -20, 268, -18); c.lineTo(192, -18); c.quadraticCurveTo(154, -20, 142, -78); c.closePath();
      ink(c, '#f7f5ee');
      wood(c, 0, 0, 460, 36, '#d6a566');
      break;
    }
    case 'cup': {
      c.translate(0, -74);
      for (const [a, b, col] of [[12, -46, '#5a92d8'], [32, -58, '#e8909c']] as const) { box(c, a, b, 10, 70, 4, col, 3); box(c, a - 2, b - 6, 14, 20, 3, '#fbfaf5', 2.4); for (let i = 0; i < 3; i++) line(c, [[a, b - 1 + i * 5], [a + 9, b - 1 + i * 5]], '#8fb8c8', 1.4); }
      box(c, 0, 0, 54, 74, 8, '#9cc8dc'); gloss(c, 8, 8, 6, 50, 0.7);
      break;
    }
    case 'cactus': {
      c.translate(0, -90);
      for (let i = 0; i < 9; i++) leafAt(c, 33, 44, 40, -Math.PI / 2 + (i - 4) * 0.36, 9, i % 2 ? '#7fae8a' : '#5f8f6a');
      pot(c, 0, 36, 66, 54, '#d9c7a0');
      break;
    }
    case 'rail': {
      box(c, 78, 2, 136, 172, 6, '#d9806a');
      for (const o of [120, 140]) { c.fillStyle = '#f0e2c0'; c.fillRect(80, o, 132, 9); }
      for (let i = 0; i < 14; i++) line(c, [[84 + i * 9.6, 172], [84 + i * 9.6, 182]], '#d9806a', 3);
      line(c, [[112, 14], [110, 108]], 'rgba(43,29,22,0.25)', 3); line(c, [[170, 14], [174, 112]], 'rgba(43,29,22,0.25)', 3);
      box(c, 0, 0, 290, 14, 7, '#aeb7ba'); gloss(c, 20, 3, 60, 4); 
      blob(c, 4, 7, 13, 13, '#8f999d'); blob(c, 286, 7, 13, 13, '#8f999d');
      break;
    }
    case 'caddy': {
      box(c, -6, -40, 10, 256, 3, '#6f787c', 3); box(c, 246, -40, 10, 256, 3, '#6f787c', 3);
      bottle(c, 22, 0, 58, 118, '#3d72b0', '#f1ead6', 0);
      bottle(c, 94, 0, 52, 92, '#e08aa8', '#f8ecec', 1);
      bottle(c, 162, 0, 50, 104, '#e8b53c', '#f8efd2', 2);
      bottle(c, 26, 200, 66, 106, '#4f9a62', '#eef2dc', 2);
      box(c, 46, 76, 24, 20, 3, '#f4efe2');
      blob(c, 170, 184, 44, 17, '#f3dfa8'); line(c, [[146, 180], [186, 178]], 'rgba(43,29,22,0.35)', 2.4);
      for (const b of [0, 200]) { box(c, 0, b, 250, 12, 3, '#8f999d', 3); }
      break;
    }
    case 'duck': {
      shape(c, [[2, 84], [-8, 40], [44, 62]], '#f2c230');
      blob(c, 74, 84, 72, 44, '#f8cf3c');
      blob(c, 112, 34, 34, 33, '#f8cf3c');
      c.save(); c.beginPath(); c.ellipse(74, 84, 70, 42, 0, 0, 7); c.clip(); blob(c, 60, 78, 36, 22, '#f2c230', 3); c.restore();
      shape(c, [[138, 26], [172, 36], [140, 52]], '#e8783a');
      blob(c, 122, 26, 7, 8, '#ffffff', 2.4, 0); c.fillStyle = INK; c.beginPath(); c.arc(124, 27, 3.6, 0, 7); c.fill();
      gloss(c, 92, 14, 8, 16, 0.7);
      break;
    }
    case 'bucket': {
      wood(c, 96, -190, 12, 210, '#c98f55');
      box(c, 58, -200, 88, 16, 4, '#4a5560'); box(c, 52, -188, 100, 6, 2, '#23272c', 2, 0);
      shape(c, [[0, 0], [150, 0], [130, 170], [20, 170]], '#5fa8a6');
      hatch(c, 92, 10, 40, 150, 8, 0.18);
      box(c, -6, -10, 162, 20, 8, '#7fc4c0'); gloss(c, 24, 24, 9, 110, 0.5);
      break;
    }
    case 'rolls': {
      for (const [a, b] of [[40, 112], [122, 112], [81, 41]]) {
        blob(c, a, b, 41, 41, '#fbfaf4'); blob(c, a, b, 29, 29, '#f0ece0', 1.6, 0); blob(c, a, b, 14, 14, '#b98a5a', 3, 0); blob(c, a, b, 8, 8, '#6b4a2c', 0.1, 0);
      }
      break;
    }
    case 'glassShelf': {
      box(c, 38, -84, 20, 20, 3, '#c9a24a'); box(c, 26, -66, 44, 66, 8, '#b58ad0'); gloss(c, 32, -58, 5, 40);
      box(c, 136, -50, 66, 50, 10, '#f3f1ea'); blob(c, 169, -25, 17, 14, '#a0d0b8', 2, 0);
      box(c, 0, 0, 230, 12, 4, '#bfe0e6'); gloss(c, 12, 3, 90, 3, 0.8);
      break;
    }
    // ---------------- kitchen
    case 'counter': {
      const w = p.w;
      c.fillStyle = '#f8f7f3'; c.fillRect(12, 28, w - 24, 260); rr(c, 12, 28, w - 24, 260, 2); ink(c, '#f8f7f3');
      const n = Math.max(1, Math.round(w / 190)), dw = (w - 24) / n;
      for (let i = 0; i < n; i++) {
        const a = 12 + i * dw;
        if (i % 2 === 0) for (const [b, h] of [[40, 62], [108, 62], [176, 90]]) { box(c, a + 10, b, dw - 20, h, 3, '#fbfaf6', 2.6, 0.05); line(c, [[a + dw / 2 - 26, b + 18], [a + dw / 2 - 22, b + 26], [a + dw / 2 + 22, b + 26], [a + dw / 2 + 26, b + 18]], '#b8924a', 6); }
        else { box(c, a + 10, 40, dw - 20, 226, 3, '#fbfaf6', 2.6, 0.05); line(c, [[a + 32, 70], [a + 26, 78], [a + 26, 120], [a + 32, 128]], '#b8924a', 6); }
      }
      box(c, 0, 0, w, 30, 3, '#2e2e33');
      const q = rnd(w);
      for (let i = 0; i < w / 5; i++) { c.fillStyle = q() < 0.5 ? '#6a6a72' : '#c9c4b8'; c.fillRect(4 + q() * (w - 10), 5 + q() * 20, 2.4, 2.4); }
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(6, 3, w - 12, 3);
      break;
    }
    case 'plank': {
      for (const s of [1, -1]) shape(c, s > 0 ? [[40, 16], [74, 16], [40, 62]] : [[p.w - 40, 16], [p.w - 74, 16], [p.w - 40, 62]], '#b8924a', 3.4);
      wood(c, 0, 0, p.w, 20, '#d6ae74');
      break;
    }
    case 'stove': {
      const w = p.w;
      box(c, 0, 0, w, 300, 8, '#f8f7f3');
      box(c, 26, -12, 130, 14, 4, '#33333a'); box(c, w - 156, -12, 130, 14, 4, '#33333a');
      for (let i = 0; i < 5; i++) { blob(c, 48 + i * ((w - 96) / 4), 34, 14, 14, '#e4e1da', 3, 0); line(c, [[48 + i * ((w - 96) / 4), 34], [48 + i * ((w - 96) / 4) + (i % 2 ? 8 : 0), 24]], INK, 3); }
      line(c, [[40, 74], [w - 40, 74]], '#b8924a', 9);
      box(c, 34, 92, w - 68, 150, 12, '#26262b'); box(c, 52, 108, w - 104, 116, 8, '#4a3630', 2, 0);
      // a tray of something in the oven
      line(c, [[62, 186], [w - 62, 186]], '#8a8a90', 4);
      for (let i = 0; i < 4; i++) blob(c, 92 + i * ((w - 184) / 3), 172, 26, 14, i % 2 ? '#d98a3a' : '#c0702a', 2.4);
      c.fillStyle = 'rgba(255,255,255,0.13)'; pathOf(c, [[70, 108], [130, 108], [80, 224], [52, 224], [52, 150]]); c.fill();
      break;
    }
    case 'faucet': {
      c.lineCap = 'butt';
      for (const [col, lw] of [[INK, 30], ['#b9c4c9', 22], ['#e9eff1', 6]] as const) {
        c.strokeStyle = col; c.lineWidth = lw;
        c.beginPath(); c.moveTo(11, 0); c.lineTo(11, -190); c.ellipse(-58, -190, 69, 65, 0, 0, Math.PI, true); c.lineTo(-127, -146); c.stroke();
      }
      line(c, [[-138, -146], [-116, -146]], INK, 5);
      box(c, -14, -14, 50, 14, 4, '#8f999d');
      break;
    }
    // ---------------- living room
    case 'sofa': {
      box(c, 40, 306, 26, 40, 3, '#5e3618'); box(c, 414, 306, 26, 40, 3, '#5e3618');
      box(c, 30, 0, 420, 210, 34, '#4c4c5a');
      line(c, [[240, 14], [240, 140]], 'rgba(20,20,26,0.6)', 4);
      box(c, 40, 196, 400, 114, 8, '#565666');
      box(c, 70, 130, 172, 76, 22, '#6c6c7a'); box(c, 238, 130, 172, 76, 22, '#6c6c7a');
      box(c, 0, 90, 84, 230, 28, '#5a5a6a'); box(c, 396, 90, 84, 230, 28, '#5a5a6a');
      // Rosie's blanket over the arm, and a cushion
      box(c, 390, 82, 96, 96, 10, '#f4ead2'); for (let i = 0; i < 4; i++) line(c, [[396, 100 + i * 20], [480, 100 + i * 20]], i % 2 ? '#c45450' : '#1a7a80', 5);
      c.save(); c.translate(130, 98); c.rotate(-0.16); box(c, -42, -36, 84, 76, 16, '#c45450'); line(c, [[-22, -18], [22, 22]], '#eca88a', 5); line(c, [[22, -18], [-22, 22]], '#eca88a', 5); c.restore();
      break;
    }
    case 'coffeeTable': {
      wood(c, 26, 18, 16, 280, '#9a6030'); wood(c, 298, 18, 16, 280, '#9a6030'); wood(c, 26, 120, 288, 14, '#b07838');
      box(c, 0, 0, 340, 22, 5, '#bfe4f4'); gloss(c, 16, 5, 130, 5, 0.85); gloss(c, 160, 5, 30, 5, 0.85);
      break;
    }
    case 'books': {
      c.translate(0, -72);
      box(c, 0, 0, 118, 26, 3, '#3870c0'); box(c, 10, 24, 112, 24, 3, '#e8c040'); box(c, -4, 46, 124, 26, 3, '#b03030');
      for (const [a, b] of [[14, 12], [26, 35], [12, 58]]) { line(c, [[a, b], [a + 56, b]], 'rgba(255,255,255,0.75)', 4); }
      break;
    }
    case 'bookcase': {
      c.fillStyle = 'rgba(120,96,60,0.5)'; c.fillRect(10, 10, 280, 600);
      const books = (a: number, b: number, w: number, h: number, seed: number) => {
        const q = rnd(seed), cols = ['#b03030', '#3870c0', '#e8c040', '#56a03c', '#c45450', '#40b8b8', '#a04870'];
        let o = a;
        while (o < a + w - 8) {
          const bw = Math.min(14 + q() * 14, a + w - o), bh = h * (0.86 + q() * 0.14);
          box(c, o, b + h - bh, bw, bh, 2, cols[Math.floor(q() * 7)], 2.6);
          line(c, [[o + bw / 2, b + h - bh + 14], [o + bw / 2, b + h - bh + 30]], 'rgba(255,255,255,0.7)', 3);
          o += bw;
        }
      };
      books(24, 56, 92, 96, 3); books(190, 196, 86, 106, 8); books(26, 350, 126, 102, 5); books(150, 500, 124, 120, 11);
      box(c, 124, 78, 40, 74, 4, '#f4ecd8'); blob(c, 144, 108, 11, 13, '#141414', 2, 0); blob(c, 144, 114, 5, 7, '#f4f2ee', 0.1, 0); // Rosie in a frame
      pot(c, 40, 262, 50, 40); for (let i = 0; i < 6; i++) leafAt(c, 65, 264, 32, -Math.PI / 2 + (i - 2.5) * 0.5, 8, '#56a03c');
      box(c, 214, 394, 60, 58, 8, '#e090b0'); blob(c, 244, 422, 13, 13, '#fae0ec', 2, 0);
      for (const b of [150, 300, 450]) wood(c, 0, b, 300, 16, '#efe2c6');
      wood(c, 0, 0, 20, 640, '#efe2c6'); wood(c, 280, 0, 20, 640, '#efe2c6'); wood(c, 0, 0, 300, 22, '#f6ecd6');
      break;
    }
    case 'lamp': {
      box(c, 63, 98, 14, 420, 3, '#8a6a18', 3); box(c, 20, 512, 100, 24, 10, '#8a6a18');
      shape(c, [[20, 0], [120, 0], [150, 100], [-10, 100]], '#f8e2a0');
      c.fillStyle = 'rgba(255,255,255,0.4)'; pathOf(c, [[34, 4], [60, 4], [50, 96], [8, 96]]); c.fill();
      line(c, [[-8, 88], [148, 88]], '#c45450', 6);
      break;
    }
    case 'plant': {
      box(c, 54, -124, 14, 124, 4, '#5e7a34', 3);
      for (let i = 0; i < 11; i++) leafAt(c, 61, -96, 66 + (i % 3) * 10, -Math.PI / 2 + (i - 5) * 0.34, 17, i % 2 ? '#56a03c' : '#3f8a38');
      pot(c, -6, -12, 132, 142);
      break;
    }
    case 'pouf': box(c, 0, 0, 170, 110, 44, '#e0a050'); break;
    case 'frames': {
      wood(c, 0, 0, 290, 14, '#9a6030');
      box(c, 24, -106, 84, 106, 4, '#b8924a'); box(c, 36, -94, 60, 82, 2, '#d8ecf4', 2.4, 0);
      blob(c, 66, -46, 17, 21, '#141414', 2.4, 0); blob(c, 66, -36, 7, 12, '#f4f2ee', 0.1, 0); blob(c, 49, -62, 6, 11, '#141414', 2, 0); blob(c, 83, -62, 6, 11, '#141414', 2, 0); // Rosie
      box(c, 128, -76, 104, 76, 4, '#2a3570'); box(c, 138, -66, 84, 56, 2, '#f2d2ae', 2.4, 0); shape(c, [[140, -12], [170, -48], [190, -28], [204, -40], [221, -12]], '#56a03c', 2, 0);
      break;
    }
    // ---------------- yard
    case 'mound': {
      const pts: [number, number][] = [[0, H - y], ...p.p, [p.w, H - y]];
      shape(c, pts, '#a87848', 5, 0);
      c.save(); pathOf(c, pts); c.clip();
      const q = rnd(p.w + x);
      for (let i = 0; i < 260; i++) { const a = q() * p.w, b = q() * (H - y); c.fillStyle = q() < 0.5 ? 'rgba(70,42,20,0.35)' : 'rgba(236,200,150,0.45)'; c.beginPath(); c.ellipse(a, b, 2 + q() * 6, 1.6 + q() * 3, q() * 3, 0, 7); c.fill(); }
      for (let i = 0; i < 11; i++) blob(c, q() * p.w, 60 + q() * 200, 8 + q() * 12, 6 + q() * 8, '#8f8a80', 2.6);
      // grass along the top edge
      c.restore();
      for (let i = 0; i < p.p.length - 1; i++) {
        const [ax, ay] = p.p[i], [bx, by] = p.p[i + 1], n = Math.floor(Math.hypot(bx - ax, by - ay) / 9);
        c.strokeStyle = '#4f8a34'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay + 5); c.lineTo(bx, by + 5); c.stroke();
        for (let k = 0; k < n; k++) { const f = k / n; line(c, [[ax + (bx - ax) * f, ay + (by - ay) * f + 6], [ax + (bx - ax) * f + (q() - 0.5) * 12, ay + (by - ay) * f - 5 - q() * 8]], q() < 0.5 ? '#6fae48' : '#3f7a2c', 3.4); }
      }
      break;
    }
    case 'spool': {
      wood(c, 70, 28, 160, 172, '#c08a50');
      for (let i = 1; i < 6; i++) line(c, [[70 + i * 27, 32], [70 + i * 27, 196]], 'rgba(43,29,22,0.5)', 2.6);
      wood(c, 0, 0, 300, 30, '#d8a868', 6); wood(c, 0, 196, 300, 30, '#d8a868', 6);
      blob(c, 24, 15, 5, 5, '#8a8a90', 2, 0); blob(c, 276, 15, 5, 5, '#8a8a90', 2, 0);
      break;
    }
    case 'pallet': {
      for (const a of [10, 117, 224]) wood(c, a, 0, 26, 170, '#a8743e');
      for (const b of [0, 44, 88]) wood(c, 0, b, 260, 24, '#c99656');
      for (const a of [23, 130, 237]) for (const b of [12, 56, 100]) { c.fillStyle = INK; c.beginPath(); c.arc(a, b, 2.6, 0, 7); c.fill(); }
      break;
    }
    case 'can': {
      c.strokeStyle = INK; c.lineWidth = 16; c.beginPath(); c.moveTo(18, 30); c.lineTo(18, 2); c.lineTo(92, 2); c.lineTo(92, 30); c.stroke();
      c.strokeStyle = '#4f9a48'; c.lineWidth = 9; c.stroke();
      shape(c, [[106, 84], [176, 20], [190, 34], [106, 112]], '#4f9a48');
      c.save(); c.translate(186, 24); c.rotate(0.8); box(c, -20, -8, 40, 16, 5, '#6fb860'); c.restore();
      box(c, 0, 24, 110, 100, 12, '#4f9a48'); gloss(c, 14, 36, 9, 66); line(c, [[6, 56], [104, 56]], '#6fb860', 6);
      break;
    }
    case 'ac': {
      box(c, 24, 118, 16, 30, 2, '#8f999d', 3); box(c, 160, 118, 16, 30, 2, '#8f999d', 3); box(c, 10, 142, 180, 12, 3, '#8f999d', 3);
      box(c, 0, 0, 200, 120, 10, '#eceae2');
      blob(c, 72, 60, 46, 46, '#d2d0c8', 3); for (let i = 0; i < 4; i++) { c.save(); c.translate(72, 60); c.rotate(i * Math.PI / 2 + 0.4); blob(c, 20, 0, 20, 10, '#8f999d', 2.4); c.restore(); }
      for (let i = 0; i < 7; i++) line(c, [[134, 22 + i * 13], [184, 22 + i * 13]], '#8f999d', 4);
      break;
    }
    case 'branch': {
      line(c, [[214, 44], [214, 122]], INK, 9); line(c, [[214, 44], [214, 122]], '#8f999d', 4);
      shape(c, [[-40, -60], [0, -20], [0, 6], [140, 26], [300, 16], [440, 40], [470, 70], [300, 48], [150, 62], [0, 60], [0, 90], [-40, 130]], '#6b4a30');
      for (let i = 0; i < 6; i++) line(c, [[20 + i * 66, 34 + (i % 2) * 6], [64 + i * 66, 38 - (i % 2) * 8]], 'rgba(30,18,10,0.5)', 2.6);
      c.beginPath(); c.moveTo(156, 118); c.lineTo(272, 118); c.bezierCurveTo(266, 160, 240, 180, 214, 180); c.bezierCurveTo(188, 180, 162, 160, 156, 118); c.closePath(); ink(c, '#aeb7ba');
      c.fillStyle = '#f8e2a0'; for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) { c.beginPath(); c.arc(176 + r * 8 + i * 15, 132 + r * 14, 3.4, 0, 7); c.fill(); }
      for (let i = 0; i < 9; i++) leafAt(c, 330 + i * 16, 26 + i * 4, 26, -1.9 + (i % 4) * 0.5, 8, i % 2 ? '#5a8a3c' : '#7aa457');
      break;
    }
    case 'flowerpot': {
      for (let i = 0; i < 9; i++) leafAt(c, 45, 4, 44 + (i % 2) * 8, -Math.PI / 2 + (i - 4) * 0.32, 11, i % 2 ? '#56a03c' : '#3f8a38');
      for (const [a, b, col] of [[22, -30, '#e090b0'], [62, -38, '#f8cf3c'], [44, -16, '#e8683a']] as const) { for (let k = 0; k < 5; k++) blob(c, a + Math.cos(k * 1.257) * 8, b + Math.sin(k * 1.257) * 8, 6, 6, col, 2, 0); blob(c, a, b, 4, 4, '#fff6d0', 1.6, 0); }
      pot(c, -6, 0, 102, 110);
      break;
    }
  }
  c.restore();
}

/** The breakable scenery on its own canvas (TS pixels per unit). */
export function paintTerrain(map: BattleMap): HTMLCanvasElement {
  const cv = canvasOf(W * TS, H * TS);
  const c = cv.getContext('2d')!;
  c.scale(TS, TS);
  for (const p of map.pieces) paintPiece(c, p);
  c.setTransform(1, 0, 0, 1, 0, 0);
  return cv;
}

/** Cuts a blast hole and scorches its rim. */
export function punch(cv: HTMLCanvasElement, x: number, y: number, r: number, tint = '#2b1d16') {
  const c = cv.getContext('2d')!;
  c.save();
  c.scale(TS, TS);
  c.globalCompositeOperation = 'source-atop';
  const g = c.createRadialGradient(x, y, r * 0.8, x, y, r + 13);
  g.addColorStop(0, tint); g.addColorStop(0.42, tint); g.addColorStop(1, 'rgba(43,29,22,0)');
  c.globalAlpha = 0.72;
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r + 13, 0, Math.PI * 2); c.fill();
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.restore();
}
/** A shiny dab of slime, only where there is something to slime. */
export function smear(cv: HTMLCanvasElement, x: number, y: number, col: string) {
  const c = cv.getContext('2d')!;
  c.save();
  c.scale(TS, TS);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = col; c.globalAlpha = 0.4;
  c.beginPath(); c.ellipse(x, y, 8, 6, 0, 0, 7); c.fill();
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.5;
  c.beginPath(); c.ellipse(x - 1, y - 1, 3.4, 1.8, 0.4, 0, 7); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- the wall behind

function livingRoom(c: Ctx) {
  c.fillStyle = '#ecd9b4'; c.fillRect(0, 0, W, H);
  hatch(c, 0, 0, W, H, 26, 0.07);
  // big window over the yard with the AC under it
  box(c, 520, 90, 520, 430, 8, '#f6efdf'); 
  c.save(); rr(c, 548, 118, 464, 374, 4); c.clip();
  const g = c.createLinearGradient(0, 118, 0, 492); g.addColorStop(0, '#bfe0ee'); g.addColorStop(1, '#e6f0d8'); c.fillStyle = g; c.fillRect(548, 118, 464, 374);
  const q = rnd(4);
  for (let i = 0; i < 30; i++) { c.fillStyle = ['#7aa457', '#5a8a3c', '#94bc6c'][i % 3]; c.beginPath(); c.ellipse(548 + q() * 464, 440 + q() * 70, 50, 40, 0, 0, 7); c.fill(); }
  for (let i = 0; i < 26; i++) { c.fillStyle = ['#7aa457', '#5a8a3c', '#94bc6c'][i % 3]; c.beginPath(); c.ellipse(548 + q() * 200, 110 + q() * 60, 40, 28, 0, 0, 7); c.fill(); }
  c.restore();
  rr(c, 548, 118, 464, 374, 4); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
  line(c, [[780, 118], [780, 492]], INK, 14); line(c, [[780, 118], [780, 492]], '#f6efdf', 7);
  // curtains
  for (const [a, s] of [[470, 1], [1010, 1]] as const) { shape(c, [[a, 60], [a + 90 * s, 60], [a + 78, 560], [a + 6, 560]], '#7fb0ac'); for (let i = 1; i < 5; i++) line(c, [[a + i * 17, 66], [a + 6 + i * 14, 552]], 'rgba(43,29,22,0.3)', 3); }
  box(c, 430, 48, 740, 14, 7, '#9a6030');
  // wainscot and skirting
  box(c, -20, 640, W + 40, 300, 0, '#d8b888', 5, 0); for (let i = 0; i < 14; i++) box(c, 20 + i * 116, 668, 96, 190, 4, '#e2c698', 3, 0.05);
  // the clock
  blob(c, 300, 170, 62, 62, '#faf4e4', 6); for (let i = 0; i < 12; i++) line(c, [[300 + Math.cos(i * 0.5236) * 48, 170 + Math.sin(i * 0.5236) * 48], [300 + Math.cos(i * 0.5236) * 54, 170 + Math.sin(i * 0.5236) * 54]], INK, 4);
  line(c, [[300, 170], [300, 132]], INK, 6); line(c, [[300, 170], [328, 184]], INK, 6);
}

export function paintWall(map: BattleMap): HTMLCanvasElement {
  const cv = canvasOf(W + PAD * 2, H + PAD_TOP);
  const c = cv.getContext('2d')!;
  const field = canvasOf(W, H);
  const f = field.getContext('2d')!;
  let haze = 'rgba(244,236,214,0.36)';
  f.save();
  if (map.id === 'bathroom') { f.scale(W / 390, W / 390); f.translate(0, -92); paintRoom(f, makeBed()); haze = 'rgba(236,238,220,0.42)'; }
  else if (map.id === 'kitchen') { const k = W / BOARD_W; f.scale(k, k); f.translate(0, -30); paintKitchen(f, 640); haze = 'rgba(250,240,218,0.5)'; }
  else if (map.id === 'yard') { f.scale(W / 390, W / 390); f.translate(0, -50); paintYard(f, makeLayout(390, 640)); haze = 'rgba(250,240,220,0.2)'; }
  else { livingRoom(f); haze = 'rgba(250,240,220,0.34)'; }
  f.restore();
  f.fillStyle = haze; f.fillRect(0, 0, W, H);
  // the wall goes on past the field: mirror it at the sides and stretch its top edge upwards
  c.drawImage(field, PAD, PAD_TOP);
  for (const s of [0, 1]) { c.save(); c.translate(s ? PAD * 2 + W * 2 : PAD, PAD_TOP); c.scale(-1, 1); if (!s) c.drawImage(field, 0, 0, PAD, H, 0, 0, PAD, H); else c.drawImage(field, W - PAD, 0, PAD, H, W, 0, PAD, H); c.restore(); }
  c.drawImage(cv, 0, PAD_TOP, W + PAD * 2, 2, 0, 0, W + PAD * 2, PAD_TOP + 1);
  return cv;
}
