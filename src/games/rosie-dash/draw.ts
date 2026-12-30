/** Rosie Dash drawing: themed Jaffa skylines in parallax, checkered ground, loops, springs, bones, cats and Rosie. */
import { drawHead } from '../pedal-quest/heads';
import { CHARACTERS } from '../../shared/characters';
import { isHebrew, t as say } from '../../shared/kidsMode';
import type { Level, Theme } from './levels';
import type { Run } from './sim';

const ROS = CHARACTERS.rosie.colors;
export interface Cam { x: number; y: number; scale: number }

const SKY: Record<Theme, [string, string]> = {
  oldjaffa: ['#6ec3ef', '#fbe6b8'], flea: ['#7fc8ee', '#f6e2c0'], ajami: ['#58b7ec', '#f7dca8'],
  port: ['#4fb0e8', '#cfeaf5'], boulevard: ['#78c6ee', '#f3ead0'],
};
const GROUND: Record<Theme, { top: string; a: string; b: string; deep: string }> = {
  oldjaffa: { top: '#7bbd5a', a: '#d8bf8a', b: '#caae74', deep: '#a58a58' },
  flea: { top: '#c9b79a', a: '#d1bd9a', b: '#c2ac86', deep: '#9b8566' },
  ajami: { top: '#d9c48a', a: '#e8d6a0', b: '#dcc98c', deep: '#b9a46c' },
  port: { top: '#8c97a1', a: '#9fa9b2', b: '#8e99a3', deep: '#65707a' },
  boulevard: { top: '#86bf5e', a: '#d7c9a3', b: '#c9ba92', deep: '#9c8f6c' },
};

function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string, rot = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = col; g.fill();
}
function line(g: CanvasRenderingContext2D, pts: number[], w: number, col: string) {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}
const rect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

/** One far-skyline unit, base at (0,0), metres, y up (drawn with y negated by caller scale). */
function skyline(g: CanvasRenderingContext2D, theme: Theme, k: number) {
  switch (theme) {
    case 'oldjaffa': // Jaffa Clock Tower, St Peter's, sandstone houses on the hill
      if (k % 2 === 0) { rect(g, -1.4, -14, 2.8, 14, '#e0c796'); rect(g, -1.7, -14.6, 3.4, 0.8, '#c9ad78'); rect(g, -0.9, -17.6, 1.8, 3, '#e0c796'); ell(g, 0, -11, 0.8, 0.8, '#f8f0dc'); g.beginPath(); g.moveTo(-1, -17.6); g.lineTo(0, -19.6); g.lineTo(1, -17.6); g.fillStyle = '#b8603f'; g.fill(); }
      else { rect(g, -6, -6, 12, 6, '#e8d2a2'); rect(g, -3, -9, 6, 3, '#e8d2a2'); g.beginPath(); g.arc(0, -9, 1.6, Math.PI, 0); g.fillStyle = '#c7ae7a'; g.fill(); rect(g, 3.4, -11, 1, 5, '#d6bd8a'); }
      break;
    case 'flea': // market awnings and stone buildings
      rect(g, -7, -9, 14, 9, '#e5cfa8'); for (let i = 0; i < 4; i++) { rect(g, -6.4 + i * 3.2, -5.2, 3, 0.8, ['#d9603f', '#f2c14e', '#4aa3a2', '#c24b7b'][(i + k) % 4]); rect(g, -5.6 + i * 3.2, -8, 1.2, 1.8, '#7a6240'); }
      break;
    case 'ajami': // arched stone buildings, minaret
      rect(g, -7, -8, 14, 8, '#efe0b4'); for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-5.4 + i * 2.7, -3, 0.9, Math.PI, 0); g.lineTo(-4.5 + i * 2.7, 0); g.lineTo(-6.3 + i * 2.7, 0); g.fillStyle = '#9f8a5a'; g.fill(); }
      if (k % 2) { rect(g, 4.4, -16, 1.4, 8, '#f0e4c0'); g.beginPath(); g.moveTo(4.2, -16); g.lineTo(5.1, -18.4); g.lineTo(6, -16); g.fillStyle = '#6a8f7a'; g.fill(); }
      break;
    case 'port': // fishing boats, masts, the old harbour wall
      rect(g, -9, -2.4, 18, 2.4, '#8a97a0'); g.beginPath(); g.moveTo(-5, -2.4); g.lineTo(5, -2.4); g.lineTo(3.4, -0.6); g.lineTo(-3.4, -0.6); g.fillStyle = k % 2 ? '#2b6cb0' : '#c0412f'; g.fill();
      line(g, [0, -2.4, 0, -9], 0.2, '#6b5a44'); g.beginPath(); g.moveTo(0.2, -9); g.lineTo(3, -3.6); g.lineTo(0.2, -3.6); g.fillStyle = '#f7f3e6'; g.fill();
      break;
    case 'boulevard': // palms and low Jaffa blocks
      rect(g, -6, -7, 12, 7, '#efe8d6'); for (let i = 0; i < 4; i++) rect(g, -5 + i * 3, -5.6, 1.4, 1.6, '#6e8aa3');
      line(g, [7, 0, 7.3, -6, 7, -10], 0.45, '#7a5a3a'); for (let a = 0; a < 6; a++) line(g, [7, -10, 7 + Math.cos(a) * 3, -10 + Math.sin(a) * 1.2 + 1], 0.35, '#3f8f4a');
      break;
  }
}

export function drawWorld(g: CanvasRenderingContext2D, W: number, H: number, lv: Level, r: Run, cam: Cam, t: number) {
  const s = cam.scale, theme = lv.theme;
  const [c1, c2] = SKY[theme];
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const base = H * 0.64, sx = (x: number) => (x - cam.x) * s + W / 2, sy = (y: number) => base - (y - cam.y) * s;
  // sun + sea
  ell(g, W * 0.8, H * 0.14, s * 1.6, s * 1.6, 'rgba(255,244,200,0.9)');
  if (theme === 'ajami' || theme === 'port' || theme === 'oldjaffa') { const sea = theme === 'port' ? 0.5 : 0.62; rect(g, 0, H * sea, W, H, '#3f9fd0'); for (let i = 0; i < 9; i++) { const wx = ((i * 97 + t * 14 - cam.x * s * 0.3) % (W + 80) + W + 80) % (W + 80) - 40; rect(g, wx, H * sea + 8 + (i % 3) * 14, 30, 2, 'rgba(255,255,255,0.45)'); } }
  // parallax skylines
  for (const [par, scl, per, alpha] of [[0.25, 0.7, 34, 0.55], [0.5, 1, 26, 1]] as const) {
    const off = cam.x * par, first = Math.floor((off - W / s) / per) - 1;
    g.save(); g.globalAlpha = alpha;
    for (let k = first; k < first + Math.ceil((W / s) * 2.2 / per) + 3; k++) {
      g.save(); g.translate((k * per - off) * s + W / 2, sy(cam.y) * 1 + (par < 0.4 ? -4 : 0)); g.scale(s * scl, s * scl);
      if (par < 0.4) g.globalAlpha = 0.45; skyline(g, theme, k); g.restore();
    }
    g.restore();
  }
  // ground
  const gc = GROUND[theme];
  const x0 = cam.x - W / 2 / s - 1, x1 = cam.x + W / 2 / s + 1;
  g.beginPath(); let started = false;
  const pts: [number, number][] = [];
  for (let x = Math.floor(x0 / lv.step) * lv.step; x <= x1; x += lv.step) {
    const inGap = lv.gaps.some(([a, b]) => x > a - 0.01 && x < b + 0.01);
    const i = Math.floor(x / lv.step); const yy = lv.ground[Math.max(0, Math.min(lv.ground.length - 1, i))];
    if (inGap) { if (started) { pts.push([-1e9, 0]); started = false; } continue; }
    pts.push([x, yy]); started = true;
  }
  let seg: [number, number][] = [];
  const flush = () => {
    if (seg.length < 2) { seg = []; return; }
    g.beginPath(); g.moveTo(sx(seg[0][0]), H + 20);
    for (const [x, y] of seg) g.lineTo(sx(x), sy(y));
    g.lineTo(sx(seg[seg.length - 1][0]), H + 20); g.closePath(); g.fillStyle = gc.deep; g.fill();
    // checker bands
    g.save(); g.clip();
    for (const [x, y] of seg) { const k = Math.floor(x / 2); g.fillStyle = k % 2 ? gc.a : gc.b; g.fillRect(sx(x) - 0.5, sy(y) + s * 0.55, s * lv.step + 1, H); }
    g.restore();
    line(g, seg.flatMap(([x, y]) => [sx(x), sy(y) + 3]), s * 0.5, gc.top);
    seg = [];
  };
  for (const p of pts) { if (p[0] === -1e9) flush(); else seg.push(p); }
  flush();
  // loops
  for (const l of lv.loops) {
    if (l.x < x0 - l.r - 2 || l.x > x1 + l.r + 2) continue;
    const gy = lv.ground[Math.floor(l.x / lv.step)];
    g.beginPath(); g.arc(sx(l.x), sy(gy + l.r), l.r * s, 0, Math.PI * 2); g.lineWidth = s * 0.7; g.strokeStyle = gc.deep; g.stroke();
    g.beginPath(); g.arc(sx(l.x), sy(gy + l.r), l.r * s, 0, Math.PI * 2); g.lineWidth = s * 0.4; g.strokeStyle = gc.a; g.stroke();
    g.beginPath(); g.arc(sx(l.x), sy(gy + l.r), l.r * s - s * 0.2, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#fff8'; g.stroke();
  }
  // springs
  for (const sp of lv.springs) {
    const gy = lv.ground[Math.floor(sp.x / lv.step)]; const px = sx(sp.x), py = sy(gy);
    const sq = r.springCool > 0 ? 0.55 : 1;
    rect(g, px - s * 0.5, py - s * 0.25, s, s * 0.25, '#444');
    line(g, [px - s * 0.38, py - s * 0.25, px + s * 0.38, py - s * 0.45 * sq, px - s * 0.38, py - s * 0.65 * sq, px + s * 0.38, py - s * 0.85 * sq], 3, '#bbb');
    rect(g, px - s * 0.55, py - s * (0.95 * sq + 0.15), s * 1.1, s * 0.2, sp.kind === 'up' ? '#e0392d' : '#f2b01e');
    g.fillStyle = '#fff'; g.font = `bold ${s * 0.4}px sans-serif`; g.textAlign = 'center'; g.fillText(sp.kind === 'up' ? '↑' : '→', px, py - s * (0.95 * sq + 0.3));
  }
  // bones
  lv.bones.forEach((b, i) => {
    if (r.got.has(i)) return;
    const px = sx(b.x), py = sy(b.y) + Math.sin(t * 4 + i) * 2;
    if (px < -20 || px > W + 20) return;
    g.save(); g.translate(px, py); g.rotate(-0.5);
    rect(g, -s * 0.34, -s * 0.07, s * 0.68, s * 0.14, '#fff6d8'); ell(g, -s * 0.34, -s * 0.09, s * 0.1, s * 0.1, '#fff6d8'); ell(g, -s * 0.34, s * 0.09, s * 0.1, s * 0.1, '#fff6d8');
    ell(g, s * 0.34, -s * 0.09, s * 0.1, s * 0.1, '#fff6d8'); ell(g, s * 0.34, s * 0.09, s * 0.1, s * 0.1, '#fff6d8');
    g.strokeStyle = '#d9a63a'; g.lineWidth = 1.5; g.strokeRect(-s * 0.34, -s * 0.07, s * 0.68, s * 0.14); g.restore();
  });
  for (const b of r.scatter) { ell(g, sx(b.x), sy(b.y), s * 0.2, s * 0.12, '#fff6d8'); }
  // cats
  lv.cats.forEach((c, i) => {
    if (r.killed.has(i)) return;
    const x = r.catX[i], y = lv.ground[Math.floor(x / lv.step)] ?? 0; const px = sx(x), py = sy(y);
    const dir = r.catDir[i];
    g.save(); g.translate(px, py); g.scale(dir, 1);
    const col = ['#3a3a3a', '#d98a3a', '#8c8c8c', '#222'][i % 4];
    ell(g, 0, -s * 0.42, s * 0.55, s * 0.32, col); ell(g, s * 0.5, -s * 0.72, s * 0.28, s * 0.25, col);
    g.beginPath(); g.moveTo(s * 0.34, -s * 0.9); g.lineTo(s * 0.4, -s * 1.12); g.lineTo(s * 0.52, -s * 0.94); g.moveTo(s * 0.56, -s * 0.94); g.lineTo(s * 0.68, -s * 1.12); g.lineTo(s * 0.72, -s * 0.86); g.fillStyle = col; g.fill();
    ell(g, s * 0.55, -s * 0.74, s * 0.05, s * 0.07, '#ffe14a'); ell(g, s * 0.68, -s * 0.72, s * 0.05, s * 0.07, '#ffe14a');
    line(g, [-s * 0.5, -s * 0.45, -s * 0.85, -s * 0.8 + Math.sin(t * 6) * 4, -s * 0.8, -s * 1.1], s * 0.1, col);
    line(g, [-s * 0.25, -s * 0.2, -s * 0.25, 0], s * 0.1, col); line(g, [s * 0.25, -s * 0.2, s * 0.25, 0], s * 0.1, col);
    g.restore();
  });
  // goal gate
  { const gy = lv.ground[Math.floor(lv.length / lv.step)] ?? 0; const px = sx(lv.length), py = sy(gy);
    rect(g, px - s * 0.12, py - s * 4, s * 0.24, s * 4, '#7d4e2a'); rect(g, px + s * 2 - s * 0.12, py - s * 4, s * 0.24, s * 4, '#7d4e2a');
    rect(g, px - s * 0.2, py - s * 4.2, s * 2.4, s * 0.7, '#e0392d'); g.fillStyle = '#fff'; g.font = `900 ${s * 0.5}px ${isHebrew() ? 'Rubik, ' : ''}sans-serif`; g.textAlign = 'center'; g.direction = isHebrew() ? 'rtl' : 'ltr'; g.fillText(say('GOAL', 'הגענו!'), px + s, py - s * 3.65); }
  // Rosie
  if (!(r.hurt > 0 && Math.floor(t * 14) % 2)) drawRosie(g, sx(r.x), sy(r.y), s, r, t);
}

function drawRosie(g: CanvasRenderingContext2D, px: number, py: number, s: number, r: Run, t: number) {
  g.save(); g.translate(px, py); g.scale(r.face * s, s);
  const curled = r.rolling || !r.grounded || r.inLoop >= 0;
  if (curled) {
    const spin = (r.inLoop >= 0 ? r.loopA : t * 14 * Math.max(0.3, Math.min(1.4, r.speed / 10))) * r.face;
    g.translate(0, -0.6); g.rotate(spin);
    ell(g, 0, 0, 0.62, 0.62, ROS.coat); ell(g, -0.15, 0.22, 0.34, 0.3, '#151515');
    ell(g, 0.22, -0.18, 0.22, 0.22, ROS.head); line(g, [-0.4, -0.2, 0.3, 0.38], 0.08, ROS.harness);
    for (let i = 0; i < 4; i++) ell(g, -0.3 + i * 0.2, -0.3 + (i % 2) * 0.2, 0.04, 0.04, ROS.ticking);
  } else {
    const run = Math.min(1, Math.abs(r.vx) / 8), ph = t * (8 + Math.abs(r.vx)) * 1.0;
    const lean = Math.min(0.28, Math.abs(r.vx) / 40);
    g.rotate(-lean * 0 );
    ell(g, 0, 0, 0.8, 0.1, 'rgba(0,0,0,0.18)');
    const sw = Math.sin(ph) * 0.5 * run;
    line(g, [-0.5, -0.8, -0.5 - sw, 0], 0.12, '#e9e6e0'); line(g, [-0.3, -0.8, -0.3 + sw, 0], 0.12, '#e9e6e0');
    line(g, [0.35, -0.8, 0.35 + sw, 0], 0.12, '#e9e6e0'); line(g, [0.5, -0.8, 0.5 - sw, 0], 0.12, '#e9e6e0');
    line(g, [-0.7, -1.0, -1.15, -1.2 + Math.sin(t * 12) * 0.25, -1.35, -1.55], 0.1, ROS.coat);
    ell(g, 0, -1.0, 0.85, 0.42, ROS.coat, -lean); ell(g, -0.55, -1.05, 0.28, 0.24, '#151515');
    for (let i = 0; i < 5; i++) ell(g, -0.2 + i * 0.15, -1.1 + (i % 2) * 0.1, 0.04, 0.04, ROS.ticking);
    line(g, [0.5, -1.2, 0.85, -1.55], 0.28, ROS.coat);
    drawHead(g, 'rosie', t, 1.0, -1.7, 0.95, 0.15);
    line(g, [0.58, -1.35, 0.78, -1.5], 0.09, ROS.harness);
  }
  g.restore();
}