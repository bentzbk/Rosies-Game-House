/** Rosie's Big Walk drawing: flat, warm, vintage travel-poster Yafo. One unit = one tile. */
import { G, H, W, blocked, ground, idx, type Building, type Prop, type Sign } from './world';
import type { Look } from './dogs';
import { isHebrew } from '../../shared/kidsMode';

type Ctx = CanvasRenderingContext2D;
export const C = {
  ink: '#1f2f46', cream: '#fbf3df', sand: '#f0dfbd', terra: '#d2684a', teal: '#2f8f86', ochre: '#e3a83c', leaf: '#5f8a4f',
  leafD: '#3f6b45', rose: '#c9496b', sea: '#4fa3a5', seaD: '#3b8a91', shadow: 'rgba(31,47,70,.2)',
};
const GROUND: Record<number, [string, string]> = {
  [G.GRASS]: ['#a9bf73', '#9cb367'], [G.PAVE]: ['#ead9b8', '#e2cfab'], [G.ROAD]: ['#8d8f93', '#878a8e'], [G.SAND]: ['#f3e2b5', '#eed9a6'],
  [G.COBBLE]: ['#dcc7a1', '#d3bc94'], [G.SEA]: ['#58abad', '#51a3a7'], [G.DIRT]: ['#d8b987', '#d0af7c'], [G.DOCK]: ['#b98c5d', '#ae8152'],
  [G.YARD]: ['#d9c79a', '#d2bf90'], [G.BIKE]: ['#c97e66', '#c3765e'], [G.RAIL]: ['#b9a88c', '#b3a286'], [G.HEDGE]: ['#5f8a4f', '#577f48'], [G.POND]: ['#6fb3a6', '#67ab9e'],
};

const hash = (x: number, y: number, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
};
const dot = (c: Ctx, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
};

// ---------------------------------------------------------------- ground

export function drawTile(c: Ctx, x: number, y: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) {
    c.fillStyle = '#577f48';
    c.fillRect(x, y, 1.02, 1.02);
    return;
  }
  const g = ground[idx(x, y)], [a, b] = GROUND[g];
  const h = hash(x, y);
  c.fillStyle = (g === G.ROAD || g === G.BIKE || g === G.SEA ? h > 0.7 : (x + y) % 2) ? b : a;
  c.fillRect(x, y, 1.02, 1.02);
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= W || j >= H ? g : ground[idx(i, j)]);
  if (g === G.GRASS || g === G.YARD) {
    c.strokeStyle = g === G.GRASS ? '#86a058' : '#b9a673';
    c.lineWidth = 0.05;
    if (h > 0.55) {
      const px = x + 0.2 + h * 0.5, py = y + 0.3 + hash(x, y, 1) * 0.5;
      c.beginPath();
      c.moveTo(px - 0.1, py - 0.12); c.lineTo(px, py); c.lineTo(px + 0.1, py - 0.14);
      c.stroke();
    }
    if (g === G.GRASS && h < 0.06) { c.fillStyle = h < 0.03 ? '#f6e7b0' : '#e58f7d'; dot(c, x + 0.5, y + 0.5, 0.09); c.fill(); }
  } else if (g === G.PAVE) {
    c.strokeStyle = 'rgba(150,120,80,.22)';
    c.lineWidth = 0.03;
    c.strokeRect(x + 0.02, y + 0.02, 0.96, 0.96);
  } else if (g === G.COBBLE) {
    c.fillStyle = 'rgba(140,105,65,.16)';
    for (let k = 0; k < 3; k++) { ell(c, x + 0.2 + hash(x, y, k) * 0.6, y + 0.2 + hash(x, y, k + 9) * 0.6, 0.17, 0.12, h * 3); c.fill(); }
  } else if (g === G.SAND || g === G.DIRT) {
    c.fillStyle = 'rgba(160,120,60,.22)';
    for (let k = 0; k < 2; k++) { dot(c, x + hash(x, y, k), y + hash(x, y, k + 5), 0.035); c.fill(); }
  } else if (g === G.DOCK) {
    c.strokeStyle = 'rgba(80,50,25,.35)';
    c.lineWidth = 0.04;
    c.beginPath();
    c.moveTo(x, y + 0.02); c.lineTo(x + 1, y + 0.02);
    c.moveTo(x, y + 0.5); c.lineTo(x + 1, y + 0.5);
    c.stroke();
  } else if (g === G.BIKE) {
    if (y % 3 === 0) { c.fillStyle = 'rgba(251,243,223,.6)'; c.fillRect(x + (at(x - 1, y) === G.BIKE ? -0.04 : 0.96), y + 0.1, 0.08, 0.7); }
  } else if (g === G.ROAD) {
    c.fillStyle = 'rgba(251,243,223,.75)';
    if (at(x, y - 1) === G.ROAD && at(x, y + 1) === G.ROAD && at(x - 1, y) === G.ROAD && at(x + 1, y) === G.ROAD) {
      const horiz = at(x, y - 2) !== G.ROAD || at(x, y + 2) !== G.ROAD;
      if (horiz && at(x - 2, y) === G.ROAD && at(x + 2, y) === G.ROAD) { if (x % 2) c.fillRect(x + 0.15, y + 0.46, 0.7, 0.08); }
      else if (y % 2) c.fillRect(x + 0.46, y + 0.15, 0.08, 0.7);
    }
  } else if (g === G.RAIL) {
    c.fillStyle = 'rgba(80,62,44,.35)';
    c.fillRect(x + 0.08, y + 0.1, 0.84, 0.18); c.fillRect(x + 0.08, y + 0.6, 0.84, 0.18);
    c.fillStyle = '#5c6169';
    c.fillRect(x + 0.2, y, 0.09, 1.02); c.fillRect(x + 0.71, y, 0.09, 1.02);
  } else if (g === G.HEDGE) {
    for (let k = 0; k < 4; k++) {
      c.fillStyle = k % 2 ? '#6c9858' : '#4f7843';
      dot(c, x + 0.2 + hash(x, y, k) * 0.6, y + 0.2 + hash(x, y, k + 4) * 0.6, 0.24);
      c.fill();
    }
  }
  // soft edge where water or lawn meets something else
  const wet = g === G.SEA || g === G.POND;
  if (wet) {
    c.fillStyle = 'rgba(251,243,223,.75)';
    const dry = (i: number, j: number) => { const t = at(i, j); return t !== G.SEA && t !== G.POND; };
    if (dry(x, y - 1)) c.fillRect(x, y, 1, 0.09);
    if (dry(x, y + 1)) c.fillRect(x, y + 0.91, 1, 0.09);
    if (dry(x - 1, y)) c.fillRect(x, y, 0.09, 1);
    if (dry(x + 1, y)) c.fillRect(x + 0.91, y, 0.09, 1);
  } else if (g === G.PAVE || g === G.COBBLE) {
    c.fillStyle = 'rgba(120,90,55,.28)';
    const low = (t: number) => t === G.ROAD || t === G.GRASS || t === G.YARD || t === G.SAND;
    if (low(at(x, y + 1))) c.fillRect(x, y + 0.93, 1, 0.09);
    if (low(at(x + 1, y))) c.fillRect(x + 0.93, y, 0.09, 1);
  }
}

// ---------------------------------------------------------------- buildings and props

const FACADES = ['#f2e2c2', '#e8cfa6', '#e9b996', '#d9d2bf', '#cfe0d6', '#f0d3b8', '#e3b7a0'];
const ROOFS = ['#d2684a', '#b9573d', '#e6d9bd', '#c98a5c', '#d8c7a5', '#c2705a'];

export function drawBuilding(c: Ctx, b: Building, night: boolean): void {
  const wall = b.home ? '#f6ead0' : FACADES[Math.floor(b.v * 97) % FACADES.length];
  const roof = b.home ? C.teal : b.big ? '#dfe3dc' : ROOFS[Math.floor(b.v * 53) % ROOFS.length];
  const { x, y, w, h } = b, fh = Math.min(1.75, h * 0.48);
  if (b.stadium) { // white stands round a green pitch
    c.fillStyle = C.shadow; rr(c, x + 0.3, y + 0.5, w, h, 5); c.fill();
    c.fillStyle = '#c9ccd2'; rr(c, x, y, w, h, 5); c.fill();
    c.fillStyle = '#f4f4f0'; rr(c, x, y, w, h - 1.2, 5); c.fill();
    c.fillStyle = '#d9584a'; rr(c, x + 1.6, y + 1.5, w - 3.2, h - 4.2, 3.6); c.fill();
    c.fillStyle = '#e8e6de'; rr(c, x + 2.5, y + 2.3, w - 5, h - 5.8, 3); c.fill();
    c.fillStyle = '#6fae55'; rr(c, x + 3.6, y + 3.2, w - 7.2, h - 7.6, 0.5); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 0.12;
    c.strokeRect(x + 4.2, y + 3.7, w - 8.4, h - 8.6);
    c.beginPath(); c.moveTo(x + w / 2, y + 3.7); c.lineTo(x + w / 2, y + h - 4.9); c.stroke();
    dot(c, x + w / 2, y + (h - 1.2) / 2, 1.3); c.stroke();
    for (let i = 0; i < 12; i++) { c.fillStyle = '#9aa0aa'; c.fillRect(x + 4 + i * ((w - 8) / 11) - 0.1, y + h - 1.1, 0.2, 0.9); }
    return;
  }
  if (b.tower) { // the clock tower
    c.fillStyle = C.shadow; c.fillRect(x + 0.3, y + h - 0.4, w, 0.6);
    for (const [i, top, ht] of [[0, h - 2, 2], [0.35, h - 4.2, 2.4], [0.7, h - 6.4, 2.4]] as const) {
      c.fillStyle = '#e6d3a8'; c.fillRect(x + i, y + top, w - i * 2, ht);
      c.fillStyle = 'rgba(120,90,50,.35)'; c.fillRect(x + i, y + top, w - i * 2, 0.14);
    }
    c.fillStyle = '#fffaf0'; dot(c, x + w / 2, y + h - 5.2, 0.6); c.fill();
    c.strokeStyle = C.ink; c.lineWidth = 0.09; c.stroke();
    c.beginPath(); c.moveTo(x + w / 2, y + h - 5.2); c.lineTo(x + w / 2, y + h - 5.6); c.moveTo(x + w / 2, y + h - 5.2); c.lineTo(x + w / 2 + 0.28, y + h - 5.1); c.stroke();
    c.fillStyle = '#7a4a2c'; rr(c, x + w / 2 - 0.4, y + h - 1.1, 0.8, 1.1, 0.3); c.fill();
    return;
  }
  c.fillStyle = C.shadow;
  c.fillRect(x + 0.1, y + 0.25, w + 0.3, h);
  c.fillStyle = roof;
  rr(c, x, y, w, h - fh + 0.06, 0.12);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.2)';
  c.fillRect(x + 0.18, y + 0.18, w - 0.36, 0.1);
  c.fillStyle = 'rgba(31,47,70,.16)';
  c.fillRect(x, y + h - fh - 0.18, w, 0.22);
  // rooftop things: water heaters and drying laundry, as in Yafo
  if (h - fh > 1.3) {
    c.fillStyle = C.cream;
    rr(c, x + 0.5, y + 0.55, 0.75, 0.4, 0.2);
    c.fill();
    c.fillStyle = '#3d5a80';
    c.fillRect(x + 0.5, y + 1.0, 0.85, 0.3);
    if (w > 4) {
      c.strokeStyle = C.ink;
      c.lineWidth = 0.03;
      c.beginPath();
      c.moveTo(x + w - 2, y + 0.5); c.lineTo(x + w - 0.4, y + 0.5);
      c.stroke();
      [C.rose, C.cream, C.ochre].forEach((k, i) => { c.fillStyle = k; c.fillRect(x + w - 1.9 + i * 0.5, y + 0.5, 0.34, 0.45); });
    }
  }
  c.fillStyle = wall;
  c.fillRect(x, y + h - fh, w, fh);
  c.fillStyle = 'rgba(31,47,70,.1)';
  c.fillRect(x, y + h - 0.2, w, 0.2);
  const n = Math.floor(w / 1.1), door = Math.floor(b.v * n * 0.999);
  for (let i = 0; i < n; i++) {
    const cx = x + (w / n) * (i + 0.5), wy = y + h - fh + 0.3;
    if (i === (b.home ? Math.floor(n / 2) : door)) {
      c.fillStyle = b.home ? C.teal : [C.teal, C.terra, '#3d5a80', '#7a5a3c'][Math.floor(b.v * 31) % 4];
      rr(c, cx - 0.3, y + h - fh + 0.45, 0.6, fh - 0.45, [0.3, 0.3, 0, 0] as unknown as number);
      c.fill();
      c.fillStyle = C.ochre;
      dot(c, cx + 0.17, y + h - fh * 0.35, 0.05);
      c.fill();
    } else {
      const lit = night && hash(i, b.x + b.y) > 0.4;
      c.fillStyle = lit ? '#ffd98a' : '#52728a';
      rr(c, cx - 0.24, wy, 0.48, 0.62, [0.24, 0.24, 0, 0] as unknown as number);
      c.fill();
      c.strokeStyle = C.cream;
      c.lineWidth = 0.05;
      c.stroke();
      c.fillStyle = b.shop ? '#3d7d8c' : C.leaf;
      c.fillRect(cx - 0.38, wy + 0.05, 0.12, 0.57);
      c.fillRect(cx + 0.26, wy + 0.05, 0.12, 0.57);
    }
  }
  if (b.home) {
    c.fillStyle = C.rose;
    for (let i = 0; i < 9; i++) { dot(c, x + 0.3 + i * 0.8, y + h - fh + 0.12 + hash(i, 1) * 0.12, 0.17); c.fill(); }
  } else if (b.shop && w >= 4) {
    const k = Math.floor(b.v * 17) % 2;
    for (let i = 0; i < w * 2; i++) { c.fillStyle = i % 2 ? C.cream : k ? C.teal : C.terra; c.fillRect(x + i * 0.5, y + h - fh * 0.5, 0.5, 0.35); }
  }
}

export function drawProp(c: Ctx, p: Prop, t: number): void {
  const x = p.x + p.w / 2, y = p.y + p.h, sway = Math.sin(t * 1.3 + p.v * 9) * 0.03;
  const sh = (rx: number, ry = 0.16) => { c.fillStyle = C.shadow; ell(c, x + 0.12, y - 0.1, rx, ry); c.fill(); };
  switch (p.kind) {
    case 'tree': {
      sh(0.75, 0.25);
      c.fillStyle = '#7a5a3c';
      c.fillRect(x - 0.11, y - 0.8, 0.22, 0.7);
      const s = 0.85 + p.v * 0.3;
      c.fillStyle = C.leafD;
      for (const [a, b, r] of [[-0.35, -0.95, 0.42], [0.35, -0.95, 0.42], [0, -1.3, 0.5]]) { dot(c, x + a * s + sway, y + b, r * s); c.fill(); }
      c.fillStyle = C.leaf;
      for (const [a, b, r] of [[-0.38, -1.06, 0.3], [0.22, -1.1, 0.32], [-0.08, -1.45, 0.34]]) { dot(c, x + a * s + sway, y + b, r * s); c.fill(); }
      if (p.v > 0.75) { c.fillStyle = C.ochre; for (const [a, b] of [[-0.3, -1], [0.3, -1.1], [0, -1.4], [0.1, -0.85]]) { dot(c, x + a, y + b, 0.07); c.fill(); } }
      break;
    }
    case 'palm':
      sh(0.45);
      c.strokeStyle = '#8a6a45';
      c.lineWidth = 0.17;
      c.beginPath();
      c.moveTo(x, y - 0.1); c.quadraticCurveTo(x + 0.12, y - 0.8, x + sway * 3, y - 1.7);
      c.stroke();
      c.lineWidth = 0.14;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        c.strokeStyle = i % 2 ? C.leaf : C.leafD;
        c.beginPath();
        c.moveTo(x + sway * 3, y - 1.7);
        c.quadraticCurveTo(x + Math.cos(a) * 0.5, y - 2 + Math.sin(a) * 0.25, x + Math.cos(a) * 0.9 + sway, y - 1.5 + Math.sin(a) * 0.45);
        c.stroke();
      }
      break;
    case 'bench':
      sh(0.95, 0.12);
      c.fillStyle = '#9a6b42';
      c.fillRect(p.x + 0.1, y - 0.75, 1.8, 0.2);
      c.fillRect(p.x + 0.1, y - 0.48, 1.8, 0.2);
      c.fillStyle = C.ink;
      c.fillRect(p.x + 0.25, y - 0.3, 0.1, 0.25);
      c.fillRect(p.x + 1.65, y - 0.3, 0.1, 0.25);
      break;
    case 'stall': {
      sh(1.05, 0.2);
      c.fillStyle = '#a97a4d';
      c.fillRect(p.x + 0.1, y - 0.7, 1.8, 0.6);
      [C.terra, C.ochre, C.teal, C.rose, C.leaf].forEach((k, i) => { c.fillStyle = k; dot(c, p.x + 0.3 + i * 0.35, y - 0.72, 0.15); c.fill(); });
      c.fillStyle = '#7a5a3c';
      c.fillRect(p.x + 0.1, y - 1.5, 0.08, 1);
      c.fillRect(p.x + 1.82, y - 1.5, 0.08, 1);
      const k = p.v > 0.66 ? C.teal : p.v > 0.33 ? C.terra : '#3d5a80';
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? C.cream : k; c.fillRect(p.x + i * 0.333, y - 1.65, 0.345, 0.5); dot(c, p.x + i * 0.333 + 0.167, y - 1.15, 0.167); c.fill(); }
      break;
    }
    case 'umbrella':
      sh(0.8, 0.22);
      c.fillStyle = C.cream;
      c.fillRect(x - 0.04, y - 1.1, 0.08, 1);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 ? C.cream : p.v > 0.5 ? C.terra : C.teal;
        c.beginPath();
        c.moveTo(x, y - 1.35);
        c.arc(x, y - 1.35 + 0.35, 0.75, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6);
        c.fill();
      }
      break;
    case 'lamp':
      c.fillStyle = C.ink;
      c.fillRect(x - 0.04, y - 1.5, 0.08, 1.4);
      ell(c, x, y - 0.08, 0.14, 0.07);
      c.fill();
      c.fillStyle = '#ffe3a0';
      dot(c, x, y - 1.55, 0.14);
      c.fill();
      break;
    case 'boat': {
      const b = Math.sin(t * 1.1 + p.v * 8) * 0.06;
      c.fillStyle = p.v > 0.5 ? C.terra : '#3d5a80';
      c.beginPath();
      c.moveTo(p.x, p.y + 0.9 + b); c.lineTo(p.x + 3, p.y + 0.9 + b);
      c.quadraticCurveTo(p.x + 2.8, p.y + 1.7 + b, p.x + 2.2, p.y + 1.7 + b);
      c.lineTo(p.x + 0.7, p.y + 1.7 + b);
      c.quadraticCurveTo(p.x + 0.2, p.y + 1.6 + b, p.x, p.y + 0.9 + b);
      c.fill();
      c.fillStyle = C.cream;
      c.fillRect(p.x + 0.1, p.y + 0.95 + b, 2.8, 0.14);
      c.fillRect(p.x + 1.4, p.y - 0.9 + b, 0.08, 1.8);
      c.beginPath();
      c.moveTo(p.x + 1.5, p.y - 0.9 + b); c.lineTo(p.x + 2.7, p.y + 0.7 + b); c.lineTo(p.x + 1.5, p.y + 0.7 + b);
      c.fill();
      break;
    }
    case 'fountain':
      c.fillStyle = C.shadow;
      ell(c, x + 0.15, y - 1.2, 1.6, 1.45);
      c.fill();
      c.fillStyle = '#d9c7a0';
      ell(c, x, y - 1.4, 1.5, 1.35);
      c.fill();
      c.fillStyle = '#6fb7b5';
      ell(c, x, y - 1.45, 1.2, 1.05);
      c.fill();
      c.fillStyle = '#eadbb8';
      ell(c, x, y - 1.5, 0.4, 0.35);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.85)';
      c.lineWidth = 0.06;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.28, k = 0.75 + Math.sin(t * 5 + i) * 0.08;
        c.beginPath();
        c.moveTo(x, y - 1.8);
        c.quadraticCurveTo(x + Math.cos(a) * 0.5, y - 2.6, x + Math.cos(a) * k, y - 1.45 + Math.sin(a) * 0.55);
        c.stroke();
      }
      break;
    case 'slide':
      c.fillStyle = C.shadow;
      ell(c, x + 0.1, y - 0.2, 1, 0.3);
      c.fill();
      c.fillStyle = C.terra;
      c.fillRect(p.x + 0.1, y - 2, 0.12, 1.85);
      c.fillRect(p.x + 0.6, y - 2, 0.12, 1.85);
      for (let i = 0; i < 4; i++) c.fillRect(p.x + 0.1, y - 1.8 + i * 0.42, 0.6, 0.1);
      c.fillStyle = C.ochre;
      c.beginPath();
      c.moveTo(p.x + 0.6, y - 2); c.quadraticCurveTo(p.x + 1.1, y - 0.5, p.x + 2, y - 0.25);
      c.lineTo(p.x + 1.9, y - 0.02); c.quadraticCurveTo(p.x + 0.8, y - 0.3, p.x + 0.4, y - 1.8);
      c.fill();
      break;
    case 'bush':
      sh(0.45);
      c.fillStyle = C.leafD;
      for (const [a, b, r] of [[-0.2, -0.25, 0.26], [0.2, -0.25, 0.26], [0, -0.42, 0.3]]) { dot(c, x + a, y + b, r); c.fill(); }
      c.fillStyle = p.v > 0.5 ? C.rose : '#f6e7b0';
      for (const [a, b] of [[-0.2, -0.35], [0.18, -0.3], [0, -0.55]]) { dot(c, x + a, y + b, 0.07); c.fill(); }
      break;
    case 'car': {
      c.fillStyle = C.shadow; ell(c, x + 0.1, y + 0.02, 1.1, 0.2); c.fill();
      c.fillStyle = C.ink;
      dot(c, x - 0.55, y - 0.05, 0.2); c.fill(); dot(c, x + 0.55, y - 0.05, 0.2); c.fill();
      c.fillStyle = C.teal; rr(c, x - 0.98, y - 0.72, 1.96, 0.62, 0.2); c.fill();
      rr(c, x - 0.6, y - 1.18, 1.2, 0.6, 0.24); c.fill();
      c.fillStyle = '#cfe6ea'; rr(c, x - 0.48, y - 1.08, 0.44, 0.36, 0.1); c.fill(); rr(c, x + 0.04, y - 1.08, 0.44, 0.36, 0.1); c.fill();
      c.fillStyle = C.ochre; dot(c, x + 0.9, y - 0.48, 0.09); c.fill();
      break;
    }
    case 'crate':
      sh(0.45);
      c.fillStyle = '#b5824f';
      c.fillRect(p.x + 0.12, y - 0.8, 0.76, 0.7);
      c.strokeStyle = '#7f5730';
      c.lineWidth = 0.07;
      c.strokeRect(p.x + 0.12, y - 0.8, 0.76, 0.7);
      c.beginPath();
      c.moveTo(p.x + 0.12, y - 0.8); c.lineTo(p.x + 0.88, y - 0.1);
      c.stroke();
      break;
    case 'pot':
      sh(0.32);
      c.fillStyle = C.terra;
      c.beginPath();
      c.moveTo(x - 0.28, y - 0.5); c.lineTo(x + 0.28, y - 0.5); c.lineTo(x + 0.2, y - 0.08); c.lineTo(x - 0.2, y - 0.08);
      c.fill();
      c.fillStyle = C.leaf;
      for (const a of [-0.22, 0, 0.22]) { ell(c, x + a + sway, y - 0.72, 0.13, 0.28, a * 2); c.fill(); }
      if (p.v > 0.5) { c.fillStyle = C.rose; dot(c, x, y - 0.95, 0.12); c.fill(); }
      break;
  }
}

/** Trash lying about: each kind is a different snack Rosie shouldn't eat. */
export function drawTrash(c: Ctx, x: number, y: number, v: number): void {
  c.fillStyle = C.shadow;
  ell(c, x, y + 0.14, 0.3, 0.1);
  c.fill();
  const k = Math.floor(v * 4);
  c.lineWidth = 0.04;
  c.strokeStyle = C.ink;
  if (k === 0) { // half a pita
    c.fillStyle = '#e6bf7d';
    c.beginPath();
    c.arc(x, y, 0.28, 0, Math.PI);
    c.fill(); c.stroke();
    c.fillStyle = C.leaf;
    c.fillRect(x - 0.22, y - 0.06, 0.44, 0.07);
  } else if (k === 1) { // chicken bone
    c.fillStyle = C.cream;
    c.save();
    c.translate(x, y);
    c.rotate(0.5);
    rr(c, -0.2, -0.05, 0.4, 0.1, 0.05);
    c.fill();
    for (const [a, b] of [[-0.2, -0.06], [-0.2, 0.06], [0.2, -0.06], [0.2, 0.06]]) { dot(c, a, b, 0.08); c.fill(); }
    c.restore();
  } else if (k === 2) { // pizza crust
    c.fillStyle = '#e9b24c';
    c.beginPath();
    c.moveTo(x - 0.28, y - 0.12); c.lineTo(x + 0.28, y - 0.12); c.lineTo(x, y + 0.25);
    c.fill(); c.stroke();
    c.fillStyle = C.terra;
    dot(c, x - 0.04, y, 0.08);
    c.fill();
  } else { // torn bag
    c.fillStyle = '#4b5668';
    c.beginPath();
    c.moveTo(x - 0.3, y + 0.18); c.quadraticCurveTo(x - 0.34, y - 0.15, x - 0.06, y - 0.2); c.lineTo(x, y - 0.34); c.lineTo(x + 0.08, y - 0.2);
    c.quadraticCurveTo(x + 0.34, y - 0.12, x + 0.3, y + 0.18);
    c.fill();
    c.fillStyle = C.ochre;
    dot(c, x + 0.2, y + 0.14, 0.09);
    c.fill();
  }
}

export function drawBiscuit(c: Ctx, x: number, y: number, t: number): void {
  const b = Math.sin(t * 3 + x + y) * 0.04;
  c.save();
  c.translate(x, y + b);
  c.rotate(-0.5);
  c.fillStyle = C.ink;
  rr(c, -0.17, -0.09, 0.34, 0.18, 0.09); c.fill();
  for (const [a, d] of [[-0.17, -0.07], [-0.17, 0.07], [0.17, -0.07], [0.17, 0.07]]) { dot(c, a, d, 0.11); c.fill(); }
  c.fillStyle = '#f2c063';
  rr(c, -0.17, -0.05, 0.34, 0.1, 0.05); c.fill();
  for (const [a, d] of [[-0.17, -0.07], [-0.17, 0.07], [0.17, -0.07], [0.17, 0.07]]) { dot(c, a, d, 0.07); c.fill(); }
  c.restore();
}

// ---------------------------------------------------------------- people

export interface Person { skin: string; hair: string; shirt: string; legs: string; beard?: string; shades?: boolean; dress?: boolean; hat?: string; size?: number; stocky?: boolean }
export const BENTZI: Person = { skin: '#e8b48f', hair: '#4a3222', shirt: '#1b1b1f', legs: '#6d7c8f', beard: '#5a3b26', shades: true, stocky: true };
export const FRIEND_LOOKS: Person[] = [
  { skin: '#d9a07a', hair: '#2a1d16', shirt: '#cdbf9c', legs: '#4f5d6b', beard: '#2f2018', shades: true },
  { skin: '#e3b38d', hair: '#7a2f22', shirt: C.ochre, legs: C.ochre, dress: true },
  { skin: '#c98f66', hair: '#d9d4c8', shirt: '#3d5a80', legs: '#d9c7a0', beard: '#e4dfd2', hat: '#2f4a63' },
  { skin: '#b97f57', hair: '#1f1714', shirt: C.teal, legs: C.teal, dress: true },
  { skin: '#e0ad85', hair: '#8a8378', shirt: C.terra, legs: '#54606b', stocky: true },
  { skin: '#d7a27a', hair: '#3a241a', shirt: C.rose, legs: '#3d4a5c' },
];
export const kidLook = (v: number): Person => ({
  skin: ['#f0c39c', '#d9a07a', '#a9714b'][Math.floor(v * 30) % 3], hair: ['#4a2f1e', '#1f1714', '#b5762f'][Math.floor(v * 70) % 3],
  shirt: [C.terra, C.ochre, '#4f86c6', C.rose, C.leaf][Math.floor(v * 110) % 5], legs: ['#3d5a80', '#6b5a7a'][Math.floor(v * 13) % 2], size: 0.66, hat: v > 0.7 ? C.ochre : undefined,
});

/** `fx, fy` is where they look; `ph` the walk phase (0 when standing). */
export function drawPerson(c: Ctx, x: number, y: number, p: Person, fx: number, fy: number, ph: number, mood: 'ok' | 'cry' | 'wave' | 'ouch' = 'ok'): void {
  const s = p.size ?? 1, back = fy < -0.5 && Math.abs(fx) < 0.8, side = Math.abs(fx) >= 0.6, dir = fx < 0 ? -1 : 1;
  const step = Math.sin(ph) * 0.12, bob = Math.abs(Math.cos(ph)) * (ph ? 0.04 : 0);
  c.save();
  c.translate(x, y);
  c.fillStyle = C.shadow;
  ell(c, 0.06 * s, 0, 0.36 * s, 0.13 * s);
  c.fill();
  c.scale(s, s);
  const bw = p.stocky ? 0.3 : 0.24;
  c.fillStyle = p.legs;
  if (p.dress) {
    c.fillStyle = p.skin;
    c.fillRect(-0.12, -0.28 + step * 0.4, 0.1, 0.28); c.fillRect(0.02, -0.28 - step * 0.4, 0.1, 0.28);
  } else {
    rr(c, -0.17, -0.4, 0.15, 0.36 + step * 0.6, 0.05); c.fill();
    rr(c, 0.02, -0.4, 0.15, 0.36 - step * 0.6, 0.05); c.fill();
    c.fillStyle = C.ink;
    ell(c, -0.1 + dir * 0.03, -0.03 + step * 0.6, 0.1, 0.06); c.fill();
    ell(c, 0.1 + dir * 0.03, -0.03 - step * 0.6, 0.1, 0.06); c.fill();
  }
  c.translate(0, -bob);
  c.strokeStyle = p.skin;
  c.lineCap = 'round';
  c.lineWidth = 0.11;
  const arm = mood === 'wave' ? -1.15 + Math.sin(ph || performance.now() / 130) * 0.1 : mood === 'ouch' ? -1.1 : -0.42;
  c.beginPath();
  c.moveTo(-bw, -0.78); c.lineTo(-bw - 0.1, (mood === 'ouch' ? -1.1 : -0.42) + step * 0.5);
  c.moveTo(bw, -0.78); c.lineTo(bw + 0.1, arm - step * 0.5);
  c.stroke();
  c.fillStyle = p.shirt;
  if (p.dress) { c.beginPath(); c.moveTo(-0.17, -0.9); c.lineTo(0.17, -0.9); c.lineTo(0.32, -0.22); c.lineTo(-0.32, -0.22); c.fill(); }
  else { rr(c, -bw, -0.92, bw * 2, 0.58, 0.14); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,.12)';
  c.fillRect(-bw + 0.05, -0.86, 0.06, 0.4);
  // head
  const hy = -1.14;
  c.fillStyle = p.hair;
  dot(c, 0, hy - 0.03, 0.29); c.fill();
  if (p.dress) { rr(c, -0.29, hy - 0.05, 0.58, 0.4, 0.15); c.fill(); }
  if (!back) {
    const ox = side ? dir * 0.06 : 0;
    c.fillStyle = p.skin;
    ell(c, ox, hy + 0.04, 0.235, 0.23); c.fill();
    if (p.beard) {
      c.fillStyle = p.beard;
      c.beginPath();
      c.moveTo(ox - 0.235, hy + 0.06);
      c.quadraticCurveTo(ox - 0.22, hy + 0.36, ox, hy + 0.36);
      c.quadraticCurveTo(ox + 0.22, hy + 0.36, ox + 0.235, hy + 0.06);
      c.quadraticCurveTo(ox, hy + 0.17, ox - 0.235, hy + 0.06);
      c.fill();
      c.fillStyle = C.cream;
      c.beginPath();
      c.arc(ox, hy + 0.17, 0.08, 0, Math.PI);
      c.fill();
    }
    c.fillStyle = C.ink;
    if (mood === 'cry') {
      c.strokeStyle = C.ink;
      c.lineWidth = 0.04;
      c.beginPath();
      c.arc(-0.09, hy + 0.03, 0.05, Math.PI, 0); c.moveTo(0.14, hy + 0.03); c.arc(0.09, hy + 0.03, 0.05, 0, Math.PI, true);
      c.stroke();
      ell(c, 0, hy + 0.17, 0.08, 0.09); c.fill();
      c.fillStyle = '#7fc4dd';
      dot(c, -0.16, hy + 0.14, 0.05); c.fill();
      dot(c, 0.16, hy + 0.18, 0.05); c.fill();
    } else {
      dot(c, ox - 0.09, hy + 0.02, 0.035); c.fill();
      dot(c, ox + 0.09, hy + 0.02, 0.035); c.fill();
      if (!p.beard) { c.strokeStyle = '#9c4a3c'; c.lineWidth = 0.035; c.beginPath(); c.arc(ox, hy + 0.08, 0.08, 0.3, Math.PI - 0.3); c.stroke(); }
    }
    c.fillStyle = p.hair;
    c.beginPath();
    c.ellipse(ox * 0.5, hy - 0.13, 0.27, 0.15, 0, Math.PI, 0);
    c.fill();
  }
  if (p.shades) {
    c.fillStyle = '#16161a';
    rr(c, -0.2 + (side ? dir * 0.05 : 0), hy - 0.25, 0.18, 0.1, 0.05); c.fill();
    rr(c, 0.02 + (side ? dir * 0.05 : 0), hy - 0.25, 0.18, 0.1, 0.05); c.fill();
  }
  if (p.hat) {
    c.fillStyle = p.hat;
    c.beginPath();
    c.ellipse(0, hy - 0.16, 0.27, 0.2, 0, Math.PI, 0);
    c.fill();
    rr(c, -0.32, hy - 0.19, 0.64, 0.07, 0.03); c.fill();
  }
  c.restore();
}

export function drawScooter(c: Ctx, x: number, y: number, vertical: boolean, dir: number, v: number, t: number): void {
  c.save();
  c.translate(x, y + 0.25);
  if (!vertical) c.scale(dir, 1);
  c.fillStyle = C.shadow;
  ell(c, 0, 0.02, vertical ? 0.25 : 0.55, 0.13);
  c.fill();
  c.strokeStyle = C.ink;
  c.lineWidth = 0.08;
  c.lineCap = 'round';
  c.beginPath();
  if (vertical) { c.moveTo(0, -0.05); c.lineTo(0, -0.75); c.moveTo(-0.22, -0.78); c.lineTo(0.22, -0.78); }
  else { c.moveTo(-0.4, -0.1); c.lineTo(0.35, -0.1); c.lineTo(0.48, -0.8); c.moveTo(0.36, -0.82); c.lineTo(0.56, -0.78); }
  c.stroke();
  c.fillStyle = C.ink;
  for (const a of vertical ? [0] : [-0.42, 0.42]) { dot(c, a, -0.08, 0.12); c.fill(); }
  c.restore();
  drawPerson(c, x, y + 0.12, { skin: '#d9a07a', hair: '#333', shirt: v > 0.5 ? C.ochre : '#7a4f8c', legs: '#3d4a5c', hat: v > 0.5 ? C.terra : C.teal, size: 0.92 }, vertical ? 0 : dir, vertical ? dir : 0, 0);
  c.strokeStyle = 'rgba(251,243,223,.7)';
  c.lineWidth = 0.05;
  for (let i = 0; i < 3; i++) {
    const k = 0.7 + ((t * 3 + i * 0.4) % 0.6);
    c.beginPath();
    if (vertical) { c.moveTo(x - 0.25 + i * 0.25, y - dir * k); c.lineTo(x - 0.25 + i * 0.25, y - dir * (k + 0.3)); }
    else { c.moveTo(x - dir * k, y - 0.1 - i * 0.3); c.lineTo(x - dir * (k + 0.3), y - 0.1 - i * 0.3); }
    c.stroke();
  }
}

// ---------------------------------------------------------------- dogs

/** A street sign on a post: blue for streets, green for gardens. */
export function drawSign(c: Ctx, s: Sign): void {
  const { x, y } = s, font = (z: number) => `700 ${z}px "Rubik", system-ui, sans-serif`;
  const he = isHebrew(); // in Hebrew the sign has its Hebrew line only
  c.font = font(0.36);
  let w = c.measureText(s.he).width;
  if (!he) { c.font = font(0.25); w = Math.max(w, c.measureText(s.en).width); }
  w += 0.3;
  const t = y - 1.75, h = he ? 0.55 : 0.82;
  c.fillStyle = C.shadow;
  ell(c, x, y, 0.2, 0.08); c.fill();
  c.fillStyle = '#6a6f78';
  c.fillRect(x - 0.045, t + h, 0.09, 1.75 - h);
  c.fillStyle = C.cream;
  rr(c, x - w / 2 - 0.05, t - 0.05, w + 0.1, h + 0.1, 0.1); c.fill();
  c.fillStyle = s.park ? '#2f7a4a' : '#1f4f94';
  rr(c, x - w / 2, t, w, h, 0.07); c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = font(0.36);
  c.fillText(s.he, x, t + 0.28);
  if (!he) { c.font = font(0.25); c.fillText(s.en, x, t + 0.62); }
}

/** The light rail: a long red-and-white car seen from above. */
export function drawTram(c: Ctx, x: number, y: number, len: number, night: boolean): void {
  const w = 1.15, h = len, l = x - w / 2, t = y - h / 2;
  c.fillStyle = C.shadow;
  rr(c, l + 0.15, t + 0.2, w + 0.15, h, 0.35); c.fill();
  c.fillStyle = C.ink;
  rr(c, l - 0.04, t - 0.04, w + 0.08, h + 0.08, 0.4); c.fill();
  c.fillStyle = '#f7f4ec';
  rr(c, l, t, w, h, 0.36); c.fill();
  c.fillStyle = '#c8372d';
  c.fillRect(l + 0.14, t + 0.8, w - 0.28, h - 1.6);
  c.fillStyle = '#f7f4ec';
  for (let k = 0; k < 3; k++) { rr(c, l + 0.28, t + 1.1 + k * (h - 2) / 3, w - 0.56, (h - 2) / 3 - 0.35, 0.12); c.fill(); }
  c.fillStyle = night ? '#ffe39a' : '#52728a';
  rr(c, l + 0.15, t + 0.14, w - 0.3, 0.42, 0.14); c.fill();
  rr(c, l + 0.15, t + h - 0.56, w - 0.3, 0.42, 0.14); c.fill();
}

/** A bone to collect in the play-date. */
export function drawBone(c: Ctx, x: number, y: number, s: number, gold: boolean): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.5);
  c.scale(s, s);
  for (const [col, g] of [[C.ink, 0.05], [gold ? '#ffc93c' : '#fffaf0', 0]] as const) {
    c.fillStyle = col;
    c.fillRect(-0.24 - g, -0.08 - g, 0.48 + g * 2, 0.16 + g * 2);
    for (const i of [-1, 1]) for (const j of [-1, 1]) { dot(c, i * 0.25, j * 0.09, 0.12 + g); c.fill(); }
  }
  c.restore();
}

export type DogPose = 'run' | 'bow' | 'pant' | 'bark' | 'tumble' | 'dig' | 'hop' | 'sniff' | 'dizzy';
/** Side view, feet at (x, y). `face` 1 right, -1 left. `t` drives legs and tail; `wag` 0..1. */
export function drawDog(c: Ctx, x: number, y: number, k: Look, face: number, pose: DogPose, moving: boolean, t: number, wag: number, scale = 1): void {
  const s = k.size * scale, run = moving ? Math.sin(t * 14) : 0, L = 0.36 * k.leg, bl = 0.4 * k.body;
  c.save();
  c.translate(x, y);
  c.fillStyle = C.shadow;
  ell(c, 0, 0, 0.5 * s * k.body, 0.14 * s);
  c.fill();
  c.scale(s * face, s);
  if (pose === 'hop') c.translate(0, -0.25);
  if (pose === 'tumble') { c.translate(0, -0.45); c.rotate(t * 9); c.translate(0, 0.45); }
  const bow = pose === 'bow' ? 1 : 0, dig = pose === 'dig' || pose === 'sniff' ? 1 : 0;
  const by = -L - 0.16 - Math.abs(run) * 0.05 + (pose === 'pant' ? Math.sin(t * 18) * 0.015 : 0);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const leg = (lx: number, ph: number, col: string, front: boolean) => {
    c.strokeStyle = col;
    c.lineWidth = 0.11;
    c.beginPath();
    c.moveTo(lx, by + 0.08);
    if (bow && front) c.lineTo(lx + 0.3, -0.04);
    else if (pose === 'dig' && front) c.lineTo(lx + 0.12 + Math.sin(t * 26 + ph) * 0.12, -0.06);
    else c.lineTo(lx + (moving ? Math.sin(t * 14 + ph) * 0.2 : 0), -0.03 - (moving ? Math.max(0, Math.cos(t * 14 + ph)) * 0.08 : 0));
    c.stroke();
  };
  const dark = shade(k.coat, -24);
  leg(-bl * 0.75, 2.2, dark, false);
  leg(bl * 0.8, 0.6, dark, true);
  // tail
  c.save();
  c.translate(-bl - 0.02, by - 0.06);
  c.rotate(Math.sin(t * (6 + wag * 22)) * (0.12 + wag * 0.5) - 0.2);
  c.strokeStyle = k.tail === 'bushy' ? shade(k.coat, -12) : k.spots ? k.coat : shade(k.coat, -10);
  c.lineWidth = k.tail === 'bushy' ? 0.17 : k.tail === 'stub' ? 0.13 : 0.075;
  c.beginPath();
  c.moveTo(0, 0);
  if (k.tail === 'curl') { c.quadraticCurveTo(-0.3, -0.1, -0.18, -0.32); c.quadraticCurveTo(-0.02, -0.36, -0.05, -0.2); }
  else if (k.tail === 'stub') c.lineTo(-0.1, -0.08);
  else c.quadraticCurveTo(-0.25, -0.05, -0.4, -0.32);
  c.stroke();
  c.restore();
  // body
  c.save();
  c.translate(0, by);
  if (bow) c.rotate(0.35);
  if (dig) c.rotate(0.18);
  c.fillStyle = k.coat;
  ell(c, 0, 0, bl + 0.07, 0.2); c.fill();
  ell(c, bl * 0.55, 0.01, 0.23, 0.225); c.fill();
  c.save();
  ell(c, 0, 0, bl + 0.07, 0.2); c.clip();
  if (k.spots) {
    c.fillStyle = k.patch;
    ell(c, -bl * 0.85, -0.08, 0.2, 0.17); c.fill();
    c.fillStyle = 'rgba(120,120,125,.55)';
    for (let i = 0; i < 9; i++) { dot(c, -0.1 + hash(i, 3) * bl * 1.2, -0.13 + hash(i, 7) * 0.28, 0.02 + hash(i, 2) * 0.012); c.fill(); }
  } else if (k.patch !== '#8a5a2e') { c.fillStyle = k.patch; ell(c, 0, 0.2, bl, 0.12); c.fill(); }
  c.restore();
  c.restore();
  leg(-bl * 0.6, 0, k.coat, false);
  leg(bl * 0.65, 3.4, k.coat, true);
  // head
  const hx = bl + 0.1 + dig * 0.12, hy = by - 0.27 + bow * 0.34 + dig * 0.4 + (pose === 'dizzy' ? Math.sin(t * 12) * 0.04 : 0);
  c.strokeStyle = k.coat;
  c.lineWidth = 0.2;
  c.beginPath();
  c.moveTo(bl * 0.6, by - 0.04 + bow * 0.1); c.lineTo(hx - 0.04, hy + 0.04);
  c.stroke();
  c.strokeStyle = k.collar;
  c.lineWidth = 0.08;
  c.beginPath();
  c.moveTo(bl * 0.6 + 0.02, by - 0.17 + bow * 0.2 + dig * 0.1); c.lineTo(bl * 0.6 + 0.16, by - 0.01 + bow * 0.2 + dig * 0.1);
  c.stroke();
  if (k.bandana) {
    c.fillStyle = k.bandana;
    c.beginPath();
    c.moveTo(bl * 0.6 - 0.04, by - 0.14); c.lineTo(bl * 0.6 + 0.2, by - 0.06); c.lineTo(bl * 0.6 + 0.06, by + 0.18);
    c.fill();
  }
  c.save();
  c.translate(hx, hy);
  c.rotate(dig * 0.6 - (pose === 'bark' ? 0.25 : 0));
  c.fillStyle = k.head;
  ell(c, 0, 0, 0.2, 0.18); c.fill();
  // muzzle, open when barking or panting
  const open = pose === 'bark' ? 0.1 : pose === 'pant' ? 0.06 : 0;
  c.fillStyle = k.blaze ?? shade(k.head, 10);
  if (open) {
    ell(c, 0.18, 0.11 + open, 0.12, 0.05, 0.3); c.fill();
    c.fillStyle = '#e2748a';
    ell(c, 0.2, 0.09 + open * 0.6, 0.07, 0.05 + open * 0.3); c.fill();
    c.fillStyle = k.blaze ?? shade(k.head, 10);
  }
  ell(c, 0.19, 0.045, 0.14, 0.085); c.fill();
  if (k.blaze) { c.beginPath(); c.moveTo(0.02, -0.18); c.quadraticCurveTo(0.14, -0.1, 0.2, 0); c.lineTo(0.12, 0.03); c.quadraticCurveTo(0.06, -0.08, -0.03, -0.17); c.fill(); }
  c.fillStyle = '#17171a';
  ell(c, 0.31, 0.015, 0.05, 0.04); c.fill();
  // eye
  if (pose === 'dizzy' || pose === 'tumble') {
    c.strokeStyle = k.blaze ?? C.ink;
    c.lineWidth = 0.035;
    c.beginPath();
    c.moveTo(0, -0.08); c.lineTo(0.08, -0.01); c.moveTo(0.08, -0.08); c.lineTo(0, -0.01);
    c.stroke();
  } else {
    c.fillStyle = lum(k.head) < 90 ? C.cream : C.ink;
    dot(c, 0.06, -0.04, 0.04); c.fill();
    if (lum(k.head) < 90) { c.fillStyle = '#111'; dot(c, 0.07, -0.04, 0.022); c.fill(); }
  }
  // ear
  c.fillStyle = shade(k.head, lum(k.head) < 60 ? 14 : -26);
  const flap = moving ? run * 0.18 : 0;
  if (k.ear === 'point') { c.beginPath(); c.moveTo(-0.17, -0.08); c.lineTo(-0.11, -0.34 + flap * 0.2); c.lineTo(0.02, -0.15); c.fill(); }
  else if (k.ear === 'curl') { for (const [a, b] of [[-0.14, -0.1], [-0.2, 0.02], [-0.17, 0.14], [-0.02, -0.17]]) { dot(c, a, b, 0.11); c.fill(); } }
  else { c.save(); c.translate(-0.1, -0.11); c.rotate(0.35 + flap); ell(c, -0.02, 0.11, 0.085, 0.16); c.fill(); c.restore(); }
  c.restore();
  c.restore();
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const lum = (hex: string) => { const [r, g, b] = rgb(hex); return 0.3 * r + 0.59 * g + 0.11 * b; };
function shade(hex: string, d: number): string {
  return `rgb(${rgb(hex).map((v) => Math.max(0, Math.min(255, v + d))).join(',')})`;
}

// ---------------------------------------------------------------- thought bubble, icons, text

export type Icon = 'trash' | 'kid' | 'treasure' | '?' | 'paw' | 'heart';
export function drawIcon(c: Ctx, x: number, y: number, s: number, k: Icon): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (k === 'trash') {
    c.fillStyle = '#c98f4e';
    ell(c, 0.08, -0.08, 0.25, 0.2, -0.7); c.fill();
    c.strokeStyle = '#f3ead4';
    c.lineWidth = 0.1;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(-0.08, 0.1); c.lineTo(-0.24, 0.25); c.stroke();
    c.fillStyle = '#f3ead4';
    dot(c, -0.29, 0.22, 0.07); c.fill();
    dot(c, -0.22, 0.3, 0.07); c.fill();
  } else if (k === 'kid') {
    c.fillStyle = '#4a2f1e';
    dot(c, 0, -0.04, 0.3); c.fill();
    c.fillStyle = '#f0c39c';
    ell(c, 0, 0.04, 0.25, 0.23); c.fill();
    c.fillStyle = C.ink;
    dot(c, -0.09, 0.02, 0.04); c.fill();
    dot(c, 0.09, 0.02, 0.04); c.fill();
    c.strokeStyle = C.ink; c.lineWidth = 0.04;
    c.beginPath(); c.arc(0, 0.09, 0.08, 0.2, Math.PI - 0.2); c.stroke();
  } else if (k === 'treasure') {
    c.fillStyle = C.ochre;
    c.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.13 : 0.34; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.fill();
  } else if (k === 'paw') {
    ell(c, 0, 0.1, 0.2, 0.16); c.fill();
    for (const [a, b] of [[-0.22, -0.08], [-0.08, -0.2], [0.08, -0.2], [0.22, -0.08]]) { dot(c, a, b, 0.085); c.fill(); }
  } else if (k === 'heart') {
    c.beginPath();
    c.moveTo(0, 0.3);
    c.bezierCurveTo(-0.5, -0.05, -0.25, -0.42, 0, -0.14);
    c.bezierCurveTo(0.25, -0.42, 0.5, -0.05, 0, 0.3);
    c.fill();
  } else {
    c.fillStyle = C.ink;
    c.font = '700 0.6px "Secular One", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('?', 0, 0.02);
  }
  c.restore();
}

export function drawBubble(c: Ctx, x: number, y: number, icon: Icon, left: number, t: number): void {
  const pop = 1 + Math.sin(t * 16) * 0.03;
  c.save();
  c.translate(x, y);
  c.scale(pop, pop);
  c.fillStyle = C.cream;
  dot(c, 0, 0, 0.52); c.fill();
  dot(c, -0.22, 0.62, 0.11); c.fill();
  dot(c, -0.34, 0.8, 0.06); c.fill();
  c.strokeStyle = 'rgba(31,47,70,.18)';
  c.lineWidth = 0.09;
  dot(c, 0, 0, 0.5); c.stroke();
  c.strokeStyle = left < 0.35 ? C.terra : C.ink;
  c.beginPath();
  c.arc(0, 0, 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, left));
  c.stroke();
  drawIcon(c, 0, 0, 1.05, icon);
  c.restore();
}

export function text(c: Ctx, str: string, x: number, y: number, size: number, color: string, outline = C.cream): void {
  c.font = `700 ${size}px "Secular One", system-ui, sans-serif`;
  c.direction = /[\u05d0-\u05ea]/.test(str) ? 'rtl' : 'ltr'; // so "+60" and "-1" keep their sign in front on a Hebrew page
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.28;
  c.strokeStyle = outline;
  c.strokeText(str, x, y);
  c.fillStyle = color;
  c.fillText(str, x, y);
}

/** A plain little plan of the whole neighbourhood for the corner map. */
export function miniMap(): HTMLCanvasElement {
  const m = document.createElement('canvas');
  m.width = W * 2;
  m.height = H * 2;
  const c = m.getContext('2d')!;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const g = ground[idx(x, y)], sol = blocked(x, y);
      c.fillStyle = g === G.SEA || g === G.POND ? '#4fa3a5' : g === G.HEDGE ? '#4f7843' : g === G.RAIL ? '#8b7a66' : sol ? (g === G.GRASS ? '#7d9a55' : '#c98a6b')
        : g === G.GRASS ? '#b4c983' : g === G.YARD ? '#e2d3ac' : g === G.DIRT ? '#d8b987' : '#fffdf4';
      c.fillRect(x * 2, y * 2, 2, 2);
    }
  return m;
}