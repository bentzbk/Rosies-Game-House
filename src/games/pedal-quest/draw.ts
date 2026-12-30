/** Canvas drawing for Shay's Bike Errands: sky, parallax landmarks, ground, props, the bike and the cast. */
import { drawHead } from './heads';
import { CHARACTERS } from '../../shared/characters';
import { isHebrew, t as say } from '../../shared/kidsMode';
import type { Landmark, Level, Theme } from './levels';
import { Ride, WHEEL_BASE, WHEEL_R } from './sim';

export interface Cam { x: number; y: number; scale: number }
const SH = CHARACTERS.shai.colors;
const BEN = CHARACTERS.bentzi.colors;
const ROS = CHARACTERS.rosie.colors;

const GROUND: Record<Theme, { top: string; fill: string; deep: string }> = {
  work: { top: '#b9b3a8', fill: '#8e8a82', deep: '#6d6a64' },
  market: { top: '#c8bfae', fill: '#9b9486', deep: '#767064' },
  pilates: { top: '#d9c7a0', fill: '#b99a6a', deep: '#8c7249' },
  ceramics: { top: '#cdb89a', fill: '#a98763', deep: '#80664a' },
  pool: { top: '#b8c98a', fill: '#8aa062', deep: '#66784a' },
  beach: { top: '#f0dba0', fill: '#dcbf7c', deep: '#b99a58' },
  museum: { top: '#bfc7b0', fill: '#97a085', deep: '#6f7862' },
};

function poly(g: CanvasRenderingContext2D, pts: [number, number][], fill: string) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
function line(g: CanvasRenderingContext2D, pts: number[], w: number, col: string) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}
function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string, rot = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = col; g.fill();
}
function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) { g.fillStyle = col; g.fillRect(x, y, w, h); }

// ---------- far landmarks: drawn in metres with the origin at the base, x centred ----------
function drawLandmark(g: CanvasRenderingContext2D, k: Landmark, t: number) {
  switch (k) {
    case 'clocktower': {
      // Jaffa clock tower (Commons photos): honey sandstone, narrow arched windows, dark pointed roof; cream hall with a red roof beside it
      rect(g, -2, -15, 4, 15, '#c9a46a'); rect(g, -2.3, -15.8, 4.6, 1.0, '#b48f55');
      for (const wy of [-6.5, -9.5]) { rect(g, -0.45, wy, 0.9, 2, '#3b4a63'); ell(g, 0, wy, 0.45, 0.45, '#3b4a63'); }
      ell(g, 0, -12.6, 1.15, 1.15, '#fffaf0'); line(g, [0, -12.6, 0, -13.5], 0.12, '#222'); line(g, [0, -12.6, 0.6, -12.4], 0.12, '#222');
      poly(g, [[-2.3, -15.8], [2.3, -15.8], [0, -20.6]], '#3e4048'); rect(g, -0.7, -2.6, 1.4, 2.6, '#7a4a3a'); ell(g, 0, -2.6, 0.7, 0.7, '#7a4a3a');
      rect(g, 3.2, -5.5, 8, 5.5, '#ecdfbd'); poly(g, [[2.8, -5.5], [11.4, -5.5], [10.2, -7.2], [4, -7.2]], '#b8553a');
      for (let i = 0; i < 4; i++) { rect(g, 4 + i * 1.8, -4.2, 0.8, 1.6, '#6d5a3c'); rect(g, 4 + i * 1.8, -2.0, 0.8, 1.4, '#6d5a3c'); }
      break;
    }
    case 'amir': {
      // Herta and Paul Amir Building, Tel Aviv Museum of Art: a folded white-grey faceted slab
      poly(g, [[-11, 0], [-11, -7], [-6, -11], [4, -12], [12, -8], [12, 0]], '#e9eaee');
      poly(g, [[-6, -11], [4, -12], [0, -7]], '#cfd2da'); poly(g, [[4, -12], [12, -8], [7, -5]], '#d9dce3');
      poly(g, [[-11, -7], [-6, -11], [-4, -5]], '#dfe1e8'); poly(g, [[-4, -5], [0, -7], [3, -1], [-3, 0]], '#bfc3cd');
      poly(g, [[7, -5], [12, -8], [12, 0], [9, 0]], '#c5c9d3'); poly(g, [[-11, 0], [-11, -3], [-7, -1.5], [-6, 0]], '#aeb3be');
      line(g, [-6, -11, -4, -5, 0, -7, 3, -1], 0.12, '#9aa0ac'); line(g, [4, -12, 7, -5, 9, 0], 0.12, '#9aa0ac');
      rect(g, 9.5, -2.2, 2, 2.2, '#26303c');
      break;
    }
    case 'suzanne': {
      // Suzanne Dellal Centre: cream-yellow two-storey hall, red hipped roof, row of arched openings, tall palms
      rect(g, -8, -7, 16, 7, '#efe2b0'); poly(g, [[-9, -7], [9, -7], [6, -10], [-6, -10]], '#b9482f'); rect(g, -8, -7.5, 16, 0.5, '#d8c88e');
      for (let i = -6; i <= 6; i += 3) { rect(g, i - 0.7, -3.6, 1.4, 3.6, '#6b5a40'); ell(g, i, -3.6, 0.7, 0.7, '#6b5a40'); rect(g, i - 0.55, -6.3, 1.1, 1.4, '#7d8b9c'); }
      for (const px of [-11, 11]) { line(g, [px, 0, px * 1.02, -9], 0.45, '#8b6b45'); for (let f = 0; f < 6; f++) { const a = -Math.PI + (f / 5) * Math.PI; line(g, [px * 1.02, -9, px * 1.02 + Math.cos(a) * 2.4, -9 + Math.sin(a) * 1.5 + 0.7], 0.3, '#3f8f3d'); } }
      break;
    }
    case 'oldjaffa': {
      // Old Jaffa from the water: terracotta-pink houses piled on the hill, white church tower, red-white lighthouse
      poly(g, [[-14, 0], [-14, -3], [-8, -6], [0, -9], [8, -8], [14, -5], [14, 0]], '#d99c7c');
      const hc = ['#e8b895', '#d98f6e', '#f0d2b0', '#c9805f'];
      for (let i = 0; i < 9; i++) { const x0 = -13 + i * 3; const h = 2.2 + ((i * 7) % 5) * 0.8; rect(g, x0, -h - 1.5 - (i % 3), 2.8, h, hc[i % 4]); rect(g, x0 + 0.8, -h - 0.4 - (i % 3), 0.8, 0.9, '#6d5a4a'); }
      rect(g, -1, -14, 2, 7, '#f6f2ea'); poly(g, [[-1.3, -14], [1.3, -14], [0, -17]], '#7a5a4a');
      for (let s = 0; s < 4; s++) rect(g, 10.5, -9 - s * 1.0, 1.2, 1.0, s % 2 ? '#fff' : '#d33a2f');
      rect(g, -14, -0.6, 28, 0.6, '#3f8fb8');
      break;
    }
    case 'park': {
      // Charles Clore Park: wide green lawn, round trees, white lamp posts, playground shade sails, the sea behind
      rect(g, -30, -2.2, 60, 2.2, '#3f94c4'); rect(g, -30, -0.9, 60, 0.9, '#5fae4c');
      for (const px of [-12, -3, 8]) { rect(g, px - 0.25, -3, 0.5, 3, '#5a4630'); ell(g, px, -5.2, 2.6, 2.4, '#356b38'); ell(g, px + 0.8, -5.9, 1.8, 1.6, '#41803f'); }
      for (const px of [-8, 4, 14]) { line(g, [px, 0, px, -5.5], 0.2, '#e6e6e6'); line(g, [px, -5.5, px + 0.8, -5.6], 0.2, '#e6e6e6'); }
      poly(g, [[-20, -4.2], [-15, -4.8], [-14, -3.6], [-19, -3.2]], '#d8b25a'); line(g, [-19.5, 0, -19.5, -3.6], 0.15, '#999'); line(g, [-14.8, 0, -14.8, -3.8], 0.15, '#999');
      break;
    }
    case 'templer': {
      // Sarona Templer houses: white plaster, pitched roof, grey shutters, a balcony with an iron railing
      for (const [x0, h] of [[-12, 6], [-2, 7.5], [8, 6.5]] as [number, number][]) {
        rect(g, x0, -h, 8.4, h, '#f6f3ec'); poly(g, [[x0 - 0.6, -h], [x0 + 9, -h], [x0 + 4.2, -h - 3]], '#a8562f');
        for (const wx of [1.2, 5.4]) { rect(g, x0 + wx, -h + 1.4, 1.5, 2.2, '#8a8f95'); rect(g, x0 + wx + 0.4, -h + 1.8, 0.7, 1.4, '#cfe0ee'); }
        rect(g, x0 + 3.4, -2.8, 1.6, 2.8, '#6b5a45');
        rect(g, x0 + 2.2, -h + 4.0, 4, 0.2, '#2b2b30'); for (let r = 0; r < 5; r++) line(g, [x0 + 2.4 + r * 0.9, -h + 4.0, x0 + 2.4 + r * 0.9, -h + 3.2], 0.08, '#2b2b30');
      }
      break;
    }
    case 'ribbons': {
      // Design Museum Holon: looping rust-orange (corten) ribbons
      for (let i = 0; i < 4; i++) {
        const col = ['#8f3b1f', '#b4501f', '#cf6a24', '#e0883a'][i];
        g.lineWidth = 1.5 - i * 0.2; g.strokeStyle = col;
        g.beginPath(); g.ellipse(-3 + i * 2, -5 - i * 0.6, 12 - i * 2.4, 5 - i * 0.7, -0.08 * (i + 1), Math.PI * 0.95, Math.PI * 2.05); g.stroke();
      }
      rect(g, -12, -2.2, 24, 2.2, '#a64a22');
      break;
    }
    case 'glass': {
      // Ramat Gan glass office towers (Commons photo): teal and blue glass towers with a bevelled top, low sand-coloured podium
      poly(g, [[-9, 0], [-9, -26], [-4, -29], [1, -26], [1, 0]], '#1f6f78'); poly(g, [[-4, -29], [1, -26], [1, 0], [-1.5, 0]], '#2a8a93');
      poly(g, [[3, 0], [3, -36], [11, -36], [11, 0]], '#2f5fa8'); poly(g, [[7, -36], [11, -36], [11, 0], [8, 0]], '#3c76c4');
      for (let y = -34; y < -1; y += 2.2) { line(g, [3, y, 11, y], 0.1, 'rgba(255,255,255,0.28)'); if (y > -27) line(g, [-9, y, 1, y], 0.1, 'rgba(255,255,255,0.28)'); }
      rect(g, -14, -5, 8, 5, '#d8cfb8'); rect(g, 12, -4, 8, 4, '#cfc6ae'); rect(g, -14, -5.4, 8, 0.4, '#b9ae92');
      break;
    }
    case 'railpark': {
      // Old rail line park (Commons photos): curved path on the old rail line, graffiti wall, palms, a pale high-rise behind
      rect(g, 8, -24, 7, 24, '#e9e6df'); for (let y = -22; y < -2; y += 2.4) line(g, [8, y, 15, y], 0.12, '#b8b4aa');
      rect(g, -14, -3.4, 18, 3.4, '#e8c24a');
      const cols = ['#e0453a', '#2f8fd0', '#f2b134', '#39a96b', '#a35ac9', '#f06fa6']; for (let i = 0; i < 9; i++) rect(g, -14 + i * 2, -3.2 + (i % 3) * 0.3, 1.8, 2.4, cols[i % 6]);
      for (const px of [-18, 5, 18]) { line(g, [px, 0, px + 0.3, -9], 0.4, '#7b5d3c'); for (let f = 0; f < 6; f++) { const a = -Math.PI + (f / 5) * Math.PI; line(g, [px + 0.3, -9, px + 0.3 + Math.cos(a) * 2.8, -9 + Math.sin(a) * 1.7 + 0.8], 0.3, '#3f8f3d'); } }
      rect(g, -22, -0.6, 44, 0.6, '#c9b48a');
      break;
    }
    case 'gardenpool': {
      // City garden (Commons photos): big old ficus trees, a lily pond, a rainbow flag
      for (const [px, r] of [[-12, 4.2], [-3, 5], [9, 4.6]] as [number, number][]) { rect(g, px - 0.6, -4, 1.2, 4, '#5a4630'); ell(g, px, -6.5, r, r * 0.8, '#2f6a35'); ell(g, px + 1.2, -7.4, r * 0.7, r * 0.55, '#3d7f42'); }
      rect(g, -30, -0.8, 60, 0.8, '#5fae4c'); ell(g, -3, -0.5, 5, 0.8, '#3f94c4'); for (const lx of [-6, -3, 0]) ell(g, lx, -0.8, 0.7, 0.25, '#4fae5b');
      line(g, [16, 0, 16, -8], 0.25, '#ddd'); const rb = ['#e23b3b', '#f59a2c', '#f6d84a', '#3fae5b', '#3b7fd9', '#8a4fc9']; for (let i = 0; i < 6; i++) rect(g, 16.2, -8 + i * 0.55, 3.4, 0.55, rb[i]);
      break;
    }
    case 'bauhaus': {
      // Tel Aviv White City Bauhaus (Commons photos): cream plaster, curved corner balconies, horizontal bands
      rect(g, -8, -11, 16, 11, '#efe6d2'); ell(g, -8, -6, 2.4, 5, '#efe6d2'); ell(g, 8, -6, 2.4, 5, '#efe6d2');
      for (const y of [-9, -6.4, -3.8]) { rect(g, -10.4, y, 20.8, 0.55, '#fffaf0'); rect(g, -10.4, y + 0.55, 20.8, 0.15, '#b9ae92'); }
      for (const y of [-8.2, -5.6, -3.0]) for (let i = -6; i <= 6; i += 3) rect(g, i - 0.6, y, 1.2, 1.2, '#4b5d70');
      rect(g, -1, -2, 2, 2, '#6b5a45'); rect(g, -8, -11.6, 16, 0.6, '#fffaf0');
      break;
    }
    case 'minaret': {
      rect(g, -1.1, -16, 2.2, 16, '#f3efe6'); rect(g, -1.7, -11, 3.4, 0.6, '#d8d0bc');
      poly(g, [[-1.1, -16], [1.1, -16], [0, -19.5]], '#6aa7a0'); rect(g, -6, -4, 4, 4, '#e7dcc4'); ell(g, -4, -4, 2, 1.6, '#d9ceb0');
      rect(g, 2.5, -3, 5, 3, '#eadfca');
      break;
    }
    case 'stadium': {
      poly(g, [[-14, 0], [-14, -6], [-8, -9], [8, -9], [14, -6], [14, 0]], '#f2f4f6');
      for (let i = -12; i < 13; i += 2) line(g, [i, 0, i * 0.9, -8], 0.25, '#c7ccd2');
      poly(g, [[-10, -9], [-2, -15], [0, -9]], '#dfe3e8'); poly(g, [[10, -9], [2, -15], [0, -9]], '#dfe3e8');
      line(g, [-9, -9.5, 0, -15.5, 9, -9.5], 0.35, '#8e949c');
      break;
    }
    case 'lightrail': {
      for (let c = 0; c < 3; c++) {
        const x0 = -9 + c * 6.2;
        rect(g, x0, -3.4, 6, 3.2, '#f1efe9'); rect(g, x0, -2.2, 6, 0.55, '#d62f2f');
        for (let w = 0; w < 4; w++) rect(g, x0 + 0.5 + w * 1.4, -3.0, 1, 0.8, '#3a5470');
      }
      poly(g, [[9.2, -0.2], [9.2, -3.4], [10.8, -2.6], [10.8, -0.2]], '#d62f2f');
      break;
    }
    case 'palms': {
      for (const px of [-5, 0, 5]) {
        const lean = px * 0.05;
        line(g, [px, 0, px + lean, -5, px + lean * 2, -9 - Math.abs(px) * 0.1], 0.5, '#8b6b45');
        const tx = px + lean * 2, ty = -9 - Math.abs(px) * 0.1;
        for (let f = 0; f < 6; f++) {
          const a = -Math.PI + (f / 5) * Math.PI + Math.sin(t * 1.5 + px) * 0.05;
          line(g, [tx, ty, tx + Math.cos(a) * 2.6, ty + Math.sin(a) * 1.6 + 0.8], 0.35, '#3f8f3d');
        }
      }
      break;
    }
    case 'arches': {
      rect(g, -9, -6, 18, 6, '#e1cfa8');
      for (let i = -7; i <= 7; i += 3.5) { rect(g, i - 1, -3.6, 2, 3.6, '#7d6a4b'); ell(g, i, -3.6, 1, 1, '#7d6a4b'); }
      rect(g, -9, -6.6, 18, 0.7, '#c9b68a'); rect(g, -3, -9, 6, 2.4, '#d8c49a');
      break;
    }
    case 'towers': {
      rect(g, -9, -22, 4.4, 22, '#6f8fae'); rect(g, -3, -26, 5, 26, '#8aa6c0'); ell(g, 6.5, -24, 2.8, 2.8, '#7897b5'); rect(g, 3.7, -24, 5.6, 24, '#7897b5');
      poly(g, [[11, 0], [11, -20], [15, 0]], '#6c88a5');
      for (let r = 0; r < 8; r++) { line(g, [-9, -3 - r * 2.6, -4.6, -3 - r * 2.6], 0.12, 'rgba(255,255,255,0.35)'); line(g, [-3, -3 - r * 3, 2, -3 - r * 3], 0.12, 'rgba(255,255,255,0.35)'); }
      break;
    }
    case 'sea': {
      rect(g, -30, -2.2, 60, 2.2, '#4c9fd0');
      for (let i = -28; i < 28; i += 4) line(g, [i, -1.2, i + 1.2, -1.5, i + 2.4, -1.2], 0.12, '#cfe9f6');
      break;
    }
    case 'port': {
      rect(g, -10, -1.4, 20, 1.4, '#7e6a52'); rect(g, -9, -3, 3, 1.6, '#c5b8a0'); rect(g, 5, -2.4, 4, 1, '#c5b8a0');
      for (const bx of [-3, 1, 4]) { poly(g, [[bx - 1.4, -1.4], [bx + 1.4, -1.4], [bx + 0.8, -2.2], [bx - 0.8, -2.2]], '#f3f0ea'); line(g, [bx, -2.2, bx, -6], 0.15, '#555'); poly(g, [[bx, -6], [bx, -2.8], [bx + 1.6, -2.8]], '#fff'); }
      break;
    }
    case 'trees': {
      for (const px of [-6, -1, 5]) { rect(g, px - 0.3, -3, 0.6, 3, '#6b4e32'); ell(g, px, -5, 2.4, 2.4, '#3f7d3b'); ell(g, px + 0.6, -5.8, 1.7, 1.7, '#4f9448'); }
      break;
    }
    case 'shops': {
      const cols = ['#e9c9a0', '#d7a89a', '#b9c8d6', '#e7dca0'];
      for (let i = 0; i < 4; i++) {
        const x0 = -12 + i * 6;
        rect(g, x0, -8 - (i % 2) * 1.5, 5.8, 8 + (i % 2) * 1.5, cols[i]);
        rect(g, x0 + 0.5, -3, 4.8, 3, '#51606e'); rect(g, x0 + 0.3, -3.7, 5.2, 0.7, i % 2 ? '#d62f2f' : '#2f7fd6');
        for (let w = 0; w < 2; w++) rect(g, x0 + 0.9 + w * 2.4, -6.8, 1.2, 1.8, '#5d7a96');
      }
      break;
    }
  }
}

// ---------- destination props at the finish ----------
function drawDestination(g: CanvasRenderingContext2D, lv: Level, t: number, ready: boolean) {
  const th = lv.theme;
  const wall: Record<Theme, string> = { work: '#9fb3c8', market: '#f2e4c4', pilates: '#f4d9d0', ceramics: '#e8c9a8', pool: '#e6f3fb', beach: '#fff3d4', museum: '#f1f1ee' };
  if (th === 'beach') {
    rect(g, 2, -6, 0.2, 6, '#7a5a3a'); poly(g, [[-1, -5.8], [5, -5.8], [2, -8.4]], '#e84a4a'); poly(g, [[-1, -5.8], [2, -5.8], [2, -8.4]], '#fff');
    rect(g, 7, -2.6, 5, 2.6, '#e9a86a');
  } else if (th === 'pool') {
    rect(g, 0, -7, 14, 7, wall[th]); rect(g, 1, -3, 12, 3, '#4bb8e8');
    for (let i = 0; i < 6; i++) line(g, [1.2 + i * 2, -2, 2 + i * 2, -2.3, 2.8 + i * 2, -2], 0.12, '#d6f2ff');
    line(g, [12, -3, 12, -4.8, 13, -4.8], 0.2, '#999');
  } else if (th === 'museum') {
    poly(g, [[0, 0], [0, -9], [6, -12], [15, -9], [15, 0]], wall[th]); line(g, [0, -9, 6, -12, 15, -9], 0.3, '#c9ccd0');
    for (let i = 0; i < 5; i++) line(g, [2 + i * 2.6, 0, 2 + i * 2.6, -8.5], 0.15, '#d0d3d6');
    rect(g, 6, -4, 3, 4, '#3c4650');
  } else if (th === 'work') {
    rect(g, 0, -20, 10, 20, wall[th]);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) rect(g, 1 + c * 3, -18 + r * 3, 2, 2, '#e8f2fa');
    rect(g, 4, -3, 2.4, 3, '#2d3a48');
  } else if (th === 'market') {
    rect(g, 0, -7, 14, 7, wall[th]);
    for (let i = 0; i < 7; i++) poly(g, [[i * 2, -5], [i * 2 + 2, -5], [i * 2 + 2, -3.6], [i * 2, -3.6]], i % 2 ? '#fff' : '#d62f2f');
    rect(g, 1, -3.6, 12, 3.6, '#4b5d70'); rect(g, 5, -3.2, 3, 3.2, '#bcd4e6');
  } else if (th === 'ceramics') {
    rect(g, 0, -7, 12, 7, wall[th]); rect(g, 1.2, -3.2, 3, 3.2, '#3b2a1e');
    for (let i = 0; i < 4; i++) { const px = 5.4 + i * 1.7; ell(g, px, -1.2, 0.6 + (i % 2) * 0.2, 0.9, ['#d9663f', '#3f7fbf', '#e8c04a', '#7a9e5a'][i]); rect(g, px - 0.25, -2.4, 0.5, 0.5, '#a8704a'); }
  } else {
    rect(g, 0, -7, 12, 7, wall[th]); rect(g, 1, -5, 6, 3.4, '#cfe4ef');
    ell(g, 3, -2.1, 1.5, 0.35, '#c04a8a'); rect(g, 8.6, -3.4, 2, 3.4, '#6b4e3a');
  }
  // sign
  g.save();
  g.font = '800 1.1px Rubik, system-ui, sans-serif'; g.textAlign = 'left'; g.direction = isHebrew() ? 'rtl' : 'ltr';
  const w = g.measureText(lv.dest).width + 1;
  rect(g, -0.5, -10.9 - (th === 'work' ? 12 : th === 'museum' ? 3 : 0), w, 1.6, '#fff8e6');
  g.fillStyle = '#2c2c3c';
  g.fillText(lv.dest, 0, -9.7 - (th === 'work' ? 12 : th === 'museum' ? 3 : 0));
  g.restore();
  // finish banner and gate
  line(g, [-1.5, 0, -1.5, -5], 0.2, '#555'); line(g, [-1.5, -5, -6, -5], 0.12, '#555');
  const wv = Math.sin(t * 4) * 0.2;
  poly(g, [[-1.5, -5], [-1.5, -3.6], [-3.5, -3.6 + wv], [-5.5, -3.7]], ready ? '#2fbf5f' : '#d94a4a');
}

// ---------- characters ----------
function drawBen(g: CanvasRenderingContext2D, t: number, wave: boolean) {
  ell(g, 0, 0, 0.55, 0.12, 'rgba(0,0,0,0.2)');
  rect(g, -0.32, -1.0, 0.26, 1.0, '#2e3240'); rect(g, 0.06, -1.0, 0.26, 1.0, '#262a36');
  ell(g, -0.2, -0.02, 0.26, 0.1, '#eee'); ell(g, 0.2, -0.02, 0.26, 0.1, '#eee');
  g.beginPath(); g.roundRect(-0.52, -2.0, 1.04, 1.1, 0.25); g.fillStyle = BEN.shirt; g.fill();
  line(g, [-0.45, -1.85, -0.6, -1.2, -0.55, -0.95], 0.26, BEN.shirt);
  const wv = wave ? Math.sin(t * 9) * 0.25 : 0;
  line(g, [0.45, -1.85, 0.8, -2.2, 0.9 + wv, -2.8], 0.26, BEN.shirt); ell(g, 0.9 + wv, -2.9, 0.15, 0.17, BEN.skin);
  drawHead(g, 'ben', t, 0, -2.5, 1.25);
}
function drawRosie(g: CanvasRenderingContext2D, t: number) {
  const wag = Math.sin(t * 12) * 0.35;
  ell(g, 0, 0, 0.8, 0.12, 'rgba(0,0,0,0.2)');
  line(g, [-0.7, -0.95, -1.15, -1.3 + wag * 0.4, -1.3, -1.7 + wag], 0.1, ROS.coat);
  for (const lx of [-0.5, -0.35, 0.35, 0.5]) line(g, [lx, -0.8, lx, 0], 0.11, '#e9e6e0');
  ell(g, 0, -1.0, 0.85, 0.42, ROS.coat); ell(g, -0.55, -1.05, 0.28, 0.24, '#151515');
  for (let i = 0; i < 5; i++) ell(g, -0.2 + i * 0.15, -1.1 + (i % 2) * 0.1, 0.04, 0.04, ROS.ticking);
  line(g, [0.5, -1.2, 0.85, -1.6], 0.28, ROS.coat);
  drawHead(g, 'rosie', t, 1.0, -1.75, 0.95, 0.15);
  line(g, [0.58, -1.35, 0.78, -1.5], 0.09, ROS.harness);
}

function drawBike(g: CanvasRenderingContext2D, r: Ride) {
  const wr = r.wheelRot;
  const wheel = (cx: number, cy: number) => {
    g.lineWidth = 0.07; g.strokeStyle = '#1d1d22'; g.beginPath(); g.arc(cx, cy, WHEEL_R, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 6; i++) { const a = wr + (i * Math.PI) / 3; line(g, [cx - Math.cos(a) * WHEEL_R, cy - Math.sin(a) * WHEEL_R, cx + Math.cos(a) * WHEEL_R, cy + Math.sin(a) * WHEEL_R], 0.025, '#9aa0a8'); }
  };
  const rh: [number, number] = [-WHEEL_BASE, 0.46], fh: [number, number] = [WHEEL_BASE, 0.46];
  const bb: [number, number] = [-0.05, 0.4], seat: [number, number] = [-0.3, -0.32], head: [number, number] = [0.42, -0.28];
  wheel(rh[0], rh[1]); wheel(fh[0], fh[1]);
  const FR = '#2a6fd6';
  line(g, [rh[0], rh[1], bb[0], bb[1], head[0], head[1], seat[0], seat[1], rh[0], rh[1]], 0.07, FR);
  line(g, [seat[0], seat[1], bb[0], bb[1]], 0.07, FR);
  line(g, [head[0], head[1], fh[0], fh[1]], 0.07, '#333');
  line(g, [head[0] - 0.04, head[1] - 0.12, head[0] + 0.12, head[1] - 0.16], 0.06, '#222');
  line(g, [seat[0] - 0.12, seat[1] - 0.05, seat[0] + 0.1, seat[1] - 0.05], 0.09, '#222');
  // green milk crate on the rear rack
  line(g, [rh[0] - 0.08, 0.1, bb[0] - 0.25, 0.1], 0.05, '#222');
  g.fillStyle = '#3aa655'; g.fillRect(-0.98, -0.22, 0.52, 0.34);
  g.strokeStyle = '#1f7a3a'; g.lineWidth = 0.03; g.strokeRect(-0.98, -0.22, 0.52, 0.34);
  for (let yy = -0.14; yy < 0.1; yy += 0.09) { g.beginPath(); g.moveTo(-0.98, yy); g.lineTo(-0.46, yy); g.stroke(); }
  // Shay
  const ca = r.crank;
  const pedal = (a: number): [number, number] => [bb[0] + Math.cos(a) * 0.2, bb[1] + Math.sin(a) * 0.2];
  const hip: [number, number] = [-0.28, -0.42];
  const leg = (a: number, col: string) => {
    const p = pedal(a);
    const mx = (hip[0] + p[0]) / 2 + 0.16, my = (hip[1] + p[1]) / 2 - 0.05;
    line(g, [hip[0], hip[1], mx, my, p[0], p[1]], 0.13, col);
    ell(g, p[0] + 0.06, p[1] + 0.02, 0.12, 0.05, '#f2f2f2');
  };
  leg(ca + Math.PI, '#2d3644');
  const sh: [number, number] = [0.02, -0.82];
  line(g, [hip[0], hip[1], sh[0], sh[1]], 0.3, SH.shirt);
  leg(ca, '#3b4552');
  line(g, [sh[0], sh[1] + 0.02, 0.22, -0.5, head[0] + 0.05, head[1] - 0.14], 0.11, SH.skin);
  drawHead(g, 'shay', r.crank * 0.15, 0.14, -1.02, 0.62, 0.08);
}

// ---------- world ----------
export function drawWorld(g: CanvasRenderingContext2D, W: number, H: number, lv: Level, r: Ride, cam: Cam, t: number, eggs: { ben: boolean; rosie: boolean }) {
  const sc = cam.scale;
  const horizon = H * 0.62;
  const sx = (wx: number, p = 1) => W / 2 + (wx - cam.x) * sc * p;
  const sy = (wy: number, p = 1) => horizon + (wy - cam.y) * sc * p;
  const sky = g.createLinearGradient(0, 0, 0, H * 0.75);
  sky.addColorStop(0, lv.sky[0]); sky.addColorStop(1, lv.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  ell(g, W * 0.8, H * 0.14, sc * 1.6, sc * 1.6, 'rgba(255,248,214,0.85)');
  // distant clouds
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 7.3 + t * 0.4 - cam.x * 0.08) % 30 + 30) % 30 - 5;
    ell(g, cx * sc * 1.2, H * (0.1 + (i % 3) * 0.07), sc * 2.6, sc * 0.7, 'rgba(255,255,255,0.7)');
  }
  // haze hills and landmarks (parallax 0.5), base at world y = 0
  const gt = GROUND[lv.theme];
  g.beginPath(); g.moveTo(0, H);
  for (let px = 0; px <= W; px += 12) { const wx = cam.x + (px - W / 2) / (sc * 0.5); g.lineTo(px, sy(1.2 + Math.sin(wx * 0.07) * 1.2 + Math.sin(wx * 0.19) * 0.5, 0.5)); }
  g.lineTo(W, H); g.closePath(); g.fillStyle = 'rgba(150,175,150,0.55)'; g.fill();
  for (const [k, f] of lv.landmarks) {
    const wx = f * lv.length;
    const px = sx(wx, 0.5);
    if (px < -sc * 14 || px > W + sc * 14) continue;
    g.save(); g.translate(px, sy(1.6, 0.5)); g.scale(sc * 0.5, sc * 0.5); drawLandmark(g, k, t); g.restore();
  }
  // ground
  g.beginPath(); g.moveTo(0, H + 20);
  const step = 8;
  for (let px = -step; px <= W + step; px += step) { const wx = cam.x + (px - W / 2) / sc; g.lineTo(px, sy(lv.h(wx))); }
  g.lineTo(W + step, H + 20); g.closePath(); g.fillStyle = gt.fill; g.fill();
  g.beginPath();
  for (let px = -step; px <= W + step; px += step) { const wx = cam.x + (px - W / 2) / sc; const y = sy(lv.h(wx)); if (px === -step) g.moveTo(px, y); else g.lineTo(px, y); }
  g.lineWidth = sc * 0.42; g.strokeStyle = gt.top; g.lineCap = 'butt'; g.stroke();
  g.beginPath();
  for (let px = -step; px <= W + step; px += step) { const wx = cam.x + (px - W / 2) / sc; const y = sy(lv.h(wx)) + sc * 0.3; if (px === -step) g.moveTo(px, y); else g.lineTo(px, y); }
  g.lineWidth = Math.max(1, sc * 0.05); g.strokeStyle = gt.deep; g.stroke();
  // roadside props every few metres (lamps / palms / posts), only as scenery
  const x0 = Math.floor((cam.x - W / 2 / sc) / 9) * 9;
  for (let wx = x0; wx < cam.x + W / 2 / sc + 9; wx += 9) {
    const gy = lv.h(wx);
    const px = sx(wx), py = sy(gy);
    if (wx < -20 || wx > lv.length + 20) continue;
    g.save(); g.translate(px, py); g.scale(sc, sc);
    if (lv.theme === 'beach' || lv.theme === 'pool' || lv.theme === 'pilates') { line(g, [0, 0, 0.1, -3, 0.5, -4.4], 0.2, '#8b6b45'); for (let f = 0; f < 5; f++) { const a = -Math.PI + (f / 4) * Math.PI; line(g, [0.5, -4.4, 0.5 + Math.cos(a) * 1.4, -4.4 + Math.sin(a) * 0.8 + 0.5], 0.14, '#3f8f3d'); } }
    else { line(g, [0, 0, 0, -3.6, 0.7, -3.8], 0.1, '#4a4f58'); ell(g, 0.8, -3.75, 0.2, 0.1, '#ffe9a8'); }
    g.restore();
  }
  // finish, checkpoints
  const fx = sx(lv.length);
  g.save(); g.translate(fx, sy(lv.h(lv.length))); g.scale(sc, sc); drawDestination(g, lv, t, true); g.restore();
  lv.checkpoints.forEach((cx, i) => {
    g.save(); g.translate(sx(cx), sy(lv.h(cx))); g.scale(sc, sc);
    line(g, [0, 0, 0, -3], 0.12, '#555'); poly(g, [[0, -3], [1.6, -2.6 + Math.sin(t * 5) * 0.1], [0, -2.1]], r.checkpoint > i ? '#2fbf5f' : '#f0f0f0'); g.restore();
  });
  // Ben and Rosie, easter eggs by the roadside
  const bx = lv.ben * lv.length, rx = lv.rosie * lv.length;
  g.save(); g.translate(sx(bx), sy(lv.h(bx))); g.scale(sc * 0.95, sc * 0.95); drawBen(g, t, Math.abs(r.x - bx) < 14); g.restore();
  g.save(); g.translate(sx(rx), sy(lv.h(rx))); g.scale(sc * 0.85, sc * 0.85); drawRosie(g, t); g.restore();
  const bubble = (wx: number, text: string, up: number) => {
    g.save(); g.font = `800 ${Math.round(sc * 0.55)}px Rubik, system-ui, sans-serif`; g.textAlign = 'center'; g.direction = isHebrew() ? 'rtl' : 'ltr';
    const w = g.measureText(text).width + sc * 0.8;
    const x = sx(wx), y = sy(lv.h(wx)) - sc * up;
    g.beginPath(); g.roundRect(x - w / 2, y - sc * 0.6, w, sc * 1.1, sc * 0.5); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#333'; g.stroke();
    g.fillStyle = '#222'; g.fillText(text, x, y + sc * 0.15); g.restore();
  };
  if (eggs.ben) bubble(bx, say('Go Shay! Bring coffee!', 'יאללה שי! לא לשכוח קפה!'), 3.9);
  if (eggs.rosie) bubble(rx, say('Woof!', 'הב הב!'), 2.6);
  // stars
  lv.stars.forEach((s, i) => {
    if (r.got.has(i)) return;
    const px = sx(s.x), py = sy(s.y + Math.sin(t * 3 + i) * 0.1);
    if (px < -40 || px > W + 40) return;
    g.save(); g.translate(px, py); g.rotate(Math.sin(t * 2 + i) * 0.2);
    const R = sc * 0.5;
    const bands = ['#e8403a', '#f59a23', '#f7d83a', '#4cb85a', '#3a8fe0', '#8a5ad6'];
    g.lineWidth = Math.max(2, R * 0.12); g.lineCap = 'butt';
    bands.forEach((c, bi) => { g.beginPath(); g.arc(0, R * 0.35, R * (1 - bi * 0.12), Math.PI, 0); g.strokeStyle = c; g.stroke(); });
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-R, R * 0.38, R * 0.2, 0, Math.PI * 2); g.arc(R, R * 0.38, R * 0.2, 0, Math.PI * 2); g.fill();
    g.restore();
  });
  // the bike
  g.save(); g.translate(sx(r.x), sy(r.y)); g.scale(sc, sc); g.rotate(r.a); drawBike(g, r); g.restore();
}