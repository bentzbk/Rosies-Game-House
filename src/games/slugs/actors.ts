/** The slugs themselves, their hats, and the household things they throw. Drawn facing right around (0, 0). */
import { t } from '../../shared/kidsMode';
import { drawPickup } from '../cabinet-breaker/art';
import type { ProjKind, WeaponId } from './sim';
import { INK, rr, type Ctx } from './scenery';

export interface Look { body: string; dark: string; belly: string; name: string }
export const TEAMS: Look[] = [
  { body: '#f2b632', dark: '#c98712', belly: '#fbe3a0', name: t('The Drips', 'הטפטופים') },
  { body: '#e8739a', dark: '#b8436e', belly: '#fbd0de', name: t('The Suds', 'הבועות') },
  { body: '#4fb6b0', dark: '#24807c', belly: '#c4efe8', name: t('The Molds', 'העובשים') },
  { body: '#9a7ad6', dark: '#6a4aa8', belly: '#e2d6f8', name: t('The Clogs', 'הפקקים') },
];
export const NAMES: string[] = [
  t('Schmutz', 'שמוץ'), t('Shvitz', 'שוויץ'), t('Kvetch', 'קוועץ׳'), t('Nudnik', 'נודניק'), t('Shmendrik', 'שמנדריק'), t('Klutz', 'קלוץ'),
  t('Plotz', 'שלומיאל'), t('Shlump', 'שלומפר'), t('Nosh', 'נשנוש'), t('Bubbe', 'באבע'), t('Shlep', 'שלעפר'), t('Shmaltz', 'שמאלץ'),
];
export const WEAPON_NAME: Record<WeaponId, string> = {
  lemon: t('Lemon', 'לימון'), soap: t('Wet soap', 'סבון רטוב'), salt: t('Salt', 'מלח'), dryer: t('Hair dryer', 'פן'),
  tabasco: t('Hot sauce', 'רוטב חריף'), roomba: t('Robo-vac', 'שואב רובוטי'), drain: t('Down the drain', 'דרך הניקוז'), paw: t("Rosie's paw", 'הכפה של רוזי'),
  rocket: t('Hairspray rocket', 'טיל ספריי'), melon: t('Watermelon', 'אבטיח'), socks: t('Dirty socks', 'גרביים מלוכלכים'), turtle: t('Turtle mine', 'מוקש צב'),
};
export const WEAPON_TIP: Record<WeaponId, string> = {
  lemon: t('Goes off where it lands. The breeze pushes it.', 'מתפוצץ איפה שהוא נוחת. הרוח דוחפת אותו.'),
  soap: t('Slides and bounces, then bursts after 3 seconds.', 'מחליק וקופץ, ומתפוצץ אחרי 3 שניות.'),
  salt: t('Close range. Slugs hate it.', 'רק מקרוב. חשופיות שונאות מלח.'),
  dryer: t('Blows a neighbour off the furniture.', 'מעיף שכנים מהרהיטים.'),
  tabasco: t('Splits into seven burning drops.', 'מתפצל לשבע טיפות בוערות.'),
  roomba: t('Drives off the way you face. Tap to set it off.', 'נוסע לכיוון שהחשופית פונה אליו. נוגעים כדי לפוצץ.'),
  drain: t('Pop up anywhere there is room.', 'נכנסים לניקוז ויוצאים בכל מקום פנוי.'),
  paw: t('Choose a spot. Rosie does the rest.', 'בוחרים מקום. את השאר רוזי עושה.'),
  rocket: t('Aim, let go, then hold the screen where it should fly.', 'מכוונים, משחררים, ואז מחזיקים אצבע על המסך בכיוון הטיסה.'),
  melon: t('One enormous splat. Only from parcels.', 'שפריץ אחד ענקי. רק מחבילות.'),
  turtle: t('Toss it and crawl away. It hides until a slug comes near.', 'זורקים אותו וזוחלים משם. הוא מתחבא עד שחשופית מתקרבת.'),
  socks: t('Five of them, from above. Only from parcels.', 'חמישה גרביים, מלמעלה. רק מחבילות.'),
};

const P2 = Math.PI * 2;
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, lw = 2.4) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, P2);
  c.fillStyle = fill; c.fill();
  if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); }
}
function boxy(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 2.4) {
  rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill();
  if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); }
}

function hat(c: Ctx, team: number) {
  // sits at the back of the head, clear of the eyes
  c.save();
  c.translate(1, -13); c.rotate(-0.28);
  if (team === 0) { // shower cap
    c.beginPath(); c.moveTo(-12, 2); c.bezierCurveTo(-16, -15, 12, -17, 11, 1); c.closePath(); c.fillStyle = '#bfe6f2'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
    for (const [x, y] of [[-6, -5], [2, -8], [5, -2], [-1, -2]]) oval(c, x, y, 1.6, 1.6, '#ffffff', 0);
    boxy(c, -14, 0, 27, 4.6, 2.3, '#8fc8dc', 2);
  } else if (team === 1) { // bottle cap
    c.beginPath(); c.moveTo(-10, 3); for (let i = 0; i <= 6; i++) c.lineTo(-10 + i * 3.4, i % 2 ? 6 : 3); c.lineTo(9, -7); c.lineTo(-9, -7); c.closePath(); c.fillStyle = '#d9a72e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.lineJoin = 'round'; c.stroke();
    boxy(c, -8, -9, 16, 3.4, 1.6, '#f4d673', 1.8);
  } else if (team === 2) { // knotted hanky
    c.beginPath(); c.moveTo(-11, 3); c.quadraticCurveTo(0, -14, 11, 3); c.closePath(); c.fillStyle = '#d8453e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
    for (const x of [-12, 11]) oval(c, x, 3, 3, 2.6, '#d8453e', 2);
    for (const [x, y] of [[-4, -2], [3, -3], [0, 1]]) oval(c, x, y, 1.3, 1.3, '#ffffff', 0);
  } else { // thimble
    c.beginPath(); c.moveTo(-9, 3); c.lineTo(-6, -11); c.quadraticCurveTo(0, -15, 6, -11); c.lineTo(9, 3); c.closePath(); c.fillStyle = '#c4ccd0'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
    for (const [x, y] of [[-3, -8], [2, -8], [-4, -4], [0, -4], [4, -4]]) oval(c, x, y, 1, 1, '#7d878c', 0);
    boxy(c, -10, 1, 20, 4, 2, '#e8edef', 2);
  }
  c.restore();
}

export type Mood = 'ok' | 'ouch' | 'scared' | 'happy' | 'dead' | 'aim';
/** `look` is where the eyes point, in the slug's own turned frame. */
export function drawSlug(c: Ctx, team: number, o: { t: number; crawl: number; mood: Mood; look: [number, number]; hp: number; seed: number }) {
  const L = TEAMS[team];
  const wave = Math.sin(o.crawl * 0.22);
  const breathe = Math.sin(o.t * 2.4 + o.seed) * 0.7;
  const s = wave * 3.2;
  const up = o.mood === 'happy' ? Math.abs(Math.sin(o.t * 7 + o.seed)) * 5 : 0;
  c.save();
  c.translate(0, -up);
  c.lineJoin = 'round'; c.lineCap = 'round';
  // eye stalks go behind the head
  const lk = o.look, sway = Math.sin(o.t * 2 + o.seed) * 1.2;
  const eyes: [number, number, number][] = [[4 + sway + lk[0] * 3, -29 - breathe + lk[1] * 2, 6.2], [17 + sway + lk[0] * 3, -27 - breathe + lk[1] * 2, 6.6]];
  if (o.mood === 'ouch') { eyes[0][0] -= 5; eyes[1][0] += 4; eyes[0][1] += 5; eyes[1][1] += 3; }
  for (const [i, bx] of [[0, 6], [1, 13]] as const) {
    for (const [col, lw] of [[INK, 7.4], [L.body, 3.6]] as const) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(bx, -8); c.quadraticCurveTo(bx + (i ? 3 : -2), -18, eyes[i][0], eyes[i][1]); c.stroke(); }
  }
  // body: a tail that tapers, a fat middle and a raised head
  const body = () => {
    c.beginPath();
    c.moveTo(-31 - s, 13);
    c.quadraticCurveTo(-25 - s, 4 - breathe * 0.4, -13 - s * 0.5, -2 - breathe);
    c.quadraticCurveTo(-3, -6 - breathe - s * 0.4, 1, -11 - breathe);
    c.quadraticCurveTo(9, -19 - breathe, 18 + s * 0.4, -12 - breathe);
    c.quadraticCurveTo(25 + s * 0.5, -5, 22 + s * 0.6, 5);
    c.quadraticCurveTo(22 + s, 11, 25 + s, 13);
    c.closePath();
  };
  body(); c.fillStyle = L.body; c.fill();
  c.save(); body(); c.clip();
  c.fillStyle = L.dark; c.globalAlpha = 0.55; c.beginPath(); c.ellipse(-6, 14, 34, 7.5, 0, 0, P2); c.fill(); c.globalAlpha = 1;
  c.fillStyle = L.belly; c.beginPath(); c.moveTo(-34, 14); for (let i = 0; i <= 10; i++) c.lineTo(-32 + i * 6, 9.4 + (i % 2 ? 1.6 : 0) + Math.sin(o.crawl * 0.3 + i) * 0.7); c.lineTo(30, 16); c.closePath(); c.fill();
  c.fillStyle = L.dark; for (const [x, y, r] of [[-17, 4, 2.6], [-9, 1, 3.2], [-1, 3, 2.2], [-13, 7.4, 1.6]]) { c.beginPath(); c.arc(x - s * 0.4, y, r, 0, P2); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-9 - s * 0.4, -0.5 - breathe, 7, 1.7, -0.36, 0, P2); c.fill(); c.beginPath(); c.ellipse(9, -13 - breathe, 4.4, 1.7, -0.2, 0, P2); c.fill();
  c.restore();
  body(); c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
  hat(c, team);
  // face
  c.fillStyle = 'rgba(230,70,80,0.35)'; c.beginPath(); c.ellipse(11, 1, 3.6, 2.2, 0, 0, P2); c.fill();
  c.strokeStyle = INK; c.lineWidth = 2.2; c.beginPath();
  if (o.mood === 'ouch' || o.mood === 'scared') { c.ellipse(17, 1, 2.6, 3.4, 0, 0, P2); c.fillStyle = '#7a2030'; c.fill(); c.stroke(); }
  else if (o.mood === 'happy') { c.arc(16, -3, 5, 0.1, Math.PI - 0.3); c.closePath(); c.fillStyle = '#7a2030'; c.fill(); c.stroke(); }
  else if (o.mood === 'aim') { c.moveTo(13, 0); c.lineTo(20, -1); c.stroke(); oval(c, 14.5, 1.4, 1.8, 2.2, '#e86a78', 1.4); }
  else { c.arc(16, -3, 4.4, 0.3, 2.3); c.stroke(); }
  // eyes
  const blink = o.mood !== 'ouch' && Math.sin(o.t * 0.9 + o.seed * 3) > 0.985;
  for (const [x, y, r] of eyes) {
    oval(c, x, y, r, r, blink ? L.body : '#ffffff', 2.4);
    if (blink) { c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(x, y - 1, r * 0.55, 0.3, Math.PI - 0.3); c.stroke(); continue; }
    if (o.mood === 'ouch' || o.mood === 'dead') { c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 2.6, y - 2.6); c.lineTo(x + 2.6, y + 2.6); c.moveTo(x + 2.6, y - 2.6); c.lineTo(x - 2.6, y + 2.6); c.stroke(); }
    else { c.fillStyle = INK; const pr = o.mood === 'scared' ? 1.6 : 2.8; c.beginPath(); c.arc(x + lk[0] * (r - 3.2), y + lk[1] * (r - 3.2), pr, 0, P2); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + lk[0] * (r - 3.2) - 0.9, y + lk[1] * (r - 3.2) - 1, 0.9, 0, P2); c.fill(); }
    if (o.mood === 'aim') { c.save(); c.beginPath(); c.arc(x, y, r, 0, P2); c.clip(); c.fillStyle = L.body; c.fillRect(x - r, y - r, r * 2, r * 0.72); c.restore(); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(x - r * 0.95, y - r * 0.28); c.lineTo(x + r * 0.95, y - r * 0.28); c.stroke(); }
  }
  // sticking plaster when it has had a bad day
  if (o.hp < 35) { c.save(); c.translate(-10, 1); c.rotate(-0.5); boxy(c, -7, -2.6, 14, 5.2, 2.4, '#f0cfa4', 1.6); boxy(c, -2.4, -2.6, 4.8, 5.2, 0, '#e2b484', 0); c.restore(); }
  c.restore();
}

/** A weapon about 26 units across, for the slug's hand, the air and the buttons. */
export function drawWeapon(c: Ctx, w: WeaponId | ProjKind, time = 0) {
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  switch (w) {
    case 'lemon': drawPickup(c, 'lemon', 0, 0, 0, false); break;
    case 'tabasco': c.scale(0.95, 0.95); drawPickup(c, 'tabasco', 0, 1, 0, false); break;
    case 'soap':
      boxy(c, -11, -6.5, 22, 13, 5, '#f7a8c4'); boxy(c, -7, -3.4, 14, 6.6, 2.6, '#fbc8da', 1.4);
      for (const [x, y, r] of [[-8, -8, 3], [-3, -10, 2.2], [9, -7, 2.6]]) { oval(c, x, y, r, r, 'rgba(255,255,255,0.85)', 1); }
      break;
    case 'salt':
      c.rotate(0.5);
      boxy(c, -6.5, -6, 13, 18, 3, '#eef6fa'); c.fillStyle = '#ffffff'; c.fillRect(-4.6, 0, 9.2, 10); boxy(c, -7, -12, 14, 7, 3, '#aeb7ba');
      for (const x of [-3, 0, 3]) oval(c, x, -9.4, 0.9, 0.9, INK, 0);
      break;
    case 'dryer':
      boxy(c, -5, 2, 8, 13, 3, '#c0386a'); boxy(c, -12, -8, 17, 13, 6, '#e8739a'); c.beginPath(); c.moveTo(4, -6); c.lineTo(14, -8); c.lineTo(14, 5); c.lineTo(4, 3); c.closePath(); c.fillStyle = '#4a4a55'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
      oval(c, -5, -1.6, 3, 3, '#fbd0de', 1.6);
      break;
    case 'roomba': // seen from the side, with a tiny lamp
      boxy(c, -14, -5, 28, 11, 5, '#4a4a55'); boxy(c, -14, -5, 28, 5, 3, '#7c7c8a', 2); boxy(c, -4, -8, 8, 4, 2, '#2e2e36', 1.8);
      oval(c, 9, -2.2, 1.7, 1.7, Math.sin(time * 14) > 0 ? '#ff5040' : '#60e060', 0.8); for (const x of [-8, 8]) oval(c, x, 7, 3, 3, '#26262b', 1.4);
      break;
    case 'drain':
      oval(c, 0, 2, 14, 9, '#8f999d'); oval(c, 0, 1, 10, 6, '#33424a', 1.8);
      c.strokeStyle = '#c4d0d4'; c.lineWidth = 2; for (const x of [-5, 0, 5]) { c.beginPath(); c.moveTo(x, -3.6); c.lineTo(x, 5.6); c.stroke(); }
      c.strokeStyle = '#8fcc58'; c.lineWidth = 3; c.beginPath(); c.arc(0, -8, 4, Math.PI, 0.4); c.stroke();
      break;
    case 'paw': paw(c, 0, 0, 0.42, false); break;
    case 'rocket': // a hairspray can on its side, nozzle last
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(-6, d * 4); c.lineTo(-15, d * 11); c.lineTo(-13, d * 3); c.closePath(); c.fillStyle = '#e8453e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke(); }
      c.beginPath(); c.moveTo(7, -6); c.quadraticCurveTo(18, -5, 18, 0); c.quadraticCurveTo(18, 5, 7, 6); c.closePath(); c.fillStyle = '#c4ccd0'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
      boxy(c, -14, -6, 22, 12, 2.5, '#9a7ad6'); boxy(c, -8, -6, 9, 12, 0, '#fbf6e6', 1.6); boxy(c, -18, -3.4, 5, 6.8, 1.6, '#4a4a55', 2);
      c.strokeStyle = '#e8739a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-6, 2); c.quadraticCurveTo(-4, -4, -3, 0); c.quadraticCurveTo(-2, 3, -0.6, -2); c.stroke();
      break;
    case 'melon':
      oval(c, 0, 0, 14.5, 11.5, '#58a038'); c.save(); c.beginPath(); c.ellipse(0, 0, 14, 11, 0, 0, P2); c.clip(); c.strokeStyle = '#2f6a26'; c.lineWidth = 3; for (const x of [-9, -3, 3, 9]) { c.beginPath(); c.moveTo(x * 0.5, -12); c.quadraticCurveTo(x * 1.7, 0, x * 0.5, 12); c.stroke(); } c.restore();
      oval(c, 0, 0, 14.5, 11.5, 'rgba(0,0,0,0)'); c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-5, -5.5, 4, 1.8, -0.5, 0, P2); c.fill();
      c.strokeStyle = '#6b4a2a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, -11); c.quadraticCurveTo(1, -16, 5, -15); c.stroke();
      break;
    case 'socks': c.save(); c.translate(-5, -2); c.rotate(-0.2); sock(c, '#4fb6b0'); c.restore(); c.save(); c.translate(5, 2); c.rotate(0.15); sock(c, '#e8739a'); c.restore(); break;
    case 'turtle': c.translate(-1, 2); drawMine(c, 0, 0, time, 0.75, 1, false); break;
    case 'sock': c.scale(1.15, 1.15); sock(c, '#fbf6e6'); break;
    case 'drop': oval(c, 0, 0, 4.4, 5, '#ff7a2a', 1.8); oval(c, 0, 1, 2, 2.4, '#ffd84a', 0); break;
    case 'grain': c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 0.8; c.fillRect(-2, -2, 4, 4); c.strokeRect(-2, -2, 4, 4); break;
  }
  c.restore();
}

/** The turtle that is a mine, about 30 across. `out` is how far its head and feet are out of the shell, 0 to 1. */
export function drawMine(c: Ctx, x: number, y: number, time: number, out: number, dir: number, cross: boolean) {
  c.save();
  c.translate(x, y); c.scale(dir, 1); c.lineJoin = 'round'; c.lineCap = 'round';
  const skin = cross ? '#c9d84a' : '#a9c456';
  if (out > 0.05) {
    // feet, tail, neck and head slide out from under the rim
    for (const a of [-9, 8]) oval(c, a, 7.5 + out * 1.5, 4.4, 3, skin, 2);
    c.beginPath(); c.moveTo(-13, 5); c.lineTo(-14 - out * 6, 8); c.lineTo(-12, 8.5); c.closePath(); c.fillStyle = skin; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    const hx = 10 + out * 10, hy = 3 - out * 8;
    for (const [col, lw] of [[INK, 10], [skin, 5.6]] as const) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(8, 4); c.quadraticCurveTo(14, 4, hx, hy); c.stroke(); }
    oval(c, hx + 1.5, hy - 1, 6.6, 5.8, skin, 2.2);
    oval(c, hx + 3.2, hy - 2.8, 2.7, 2.7, '#ffffff', 1.6); c.fillStyle = cross ? '#d8302a' : INK; c.beginPath(); c.arc(hx + 4, hy - 2.6, 1.3, 0, P2); c.fill();
    c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - 0.5, hy - (cross ? 7.4 : 6)); c.lineTo(hx + 6.4, hy - (cross ? 4.6 : 6.4)); c.stroke();
    c.lineWidth = 1.8; c.beginPath(); c.moveTo(hx + 7, hy + 1.6); c.lineTo(hx + 2.4, hy + (cross ? 0.8 : 2.4)); c.stroke();
  }
  // shell: a dome of plates on a pale rim
  const dome = () => { c.beginPath(); c.moveTo(-14.5, 6); c.bezierCurveTo(-14, -14, 14, -14, 14.5, 6); c.closePath(); };
  dome(); c.fillStyle = '#7a5a2c'; c.fill();
  c.save(); dome(); c.clip();
  c.fillStyle = '#a8803c'; for (const [a, b, r] of [[0, -4.4, 5], [-9.6, 0.8, 4], [9.6, 0.8, 4]]) { c.beginPath(); for (let i = 0; i < 6; i++) { const q = (i / 6) * P2 + 0.52; c.lineTo(a + Math.cos(q) * r, b + Math.sin(q) * r); } c.closePath(); c.fill(); c.strokeStyle = '#4c3517'; c.lineWidth = 1.5; c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-5, -7, 3.6, 1.4, -0.5, 0, P2); c.fill();
  c.restore();
  dome(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
  boxy(c, -16, 3.6, 32, 5, 2.5, '#e3cf8a', 2.2);
  if (out <= 0.05) { // two eyes in the dark, blinking now and then
    boxy(c, 6, 3.8, 9, 4.6, 2, '#2b1d16', 0);
    if (Math.sin(time * 0.8 + x) < 0.96) { c.fillStyle = '#fff6c8'; for (const a of [8.8, 12.2]) { c.beginPath(); c.arc(a, 6.1, 1.1, 0, P2); c.fill(); } }
  }
  c.restore();
}
function sock(c: Ctx, stripe: string) {
  c.beginPath(); c.moveTo(-5, -12); c.lineTo(4, -12); c.lineTo(4, 0); c.quadraticCurveTo(12, 2, 12, 7); c.quadraticCurveTo(11, 11, 4, 11); c.quadraticCurveTo(-6, 11, -5.5, 2); c.closePath();
  c.fillStyle = '#fbf6e6'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = stripe === '#fbf6e6' ? '#d8453e' : stripe; c.fillRect(-4, -9.6, 7, 2.6); c.fillRect(-4, -5.2, 7, 2.2);
  c.fillStyle = 'rgba(120,96,50,0.45)'; c.beginPath(); c.ellipse(7, 8, 3.4, 2, 0, 0, P2); c.fill();
}
/** A cardboard parcel, on a parachute made from a tea towel while it falls. (x, y) is its middle. */
export function drawCrate(c: Ctx, x: number, y: number, time: number, chute: boolean, seed: number) {
  c.save();
  c.translate(x, y); c.lineJoin = 'round';
  if (chute) {
    c.translate(0, -50); c.rotate(Math.sin(time * 2 + seed) * 0.12); c.translate(0, 50);
    c.strokeStyle = INK; c.lineWidth = 1.8; for (const a of [-34, -12, 12, 34]) { c.beginPath(); c.moveTo(a, -58); c.lineTo(a * 0.3, -13); c.stroke(); }
    const top = () => { c.beginPath(); c.moveTo(-38, -56); c.bezierCurveTo(-36, -96, 36, -96, 38, -56); c.quadraticCurveTo(25, -64, 13, -56); c.quadraticCurveTo(0, -64, -13, -56); c.quadraticCurveTo(-25, -64, -38, -56); c.closePath(); };
    top(); c.fillStyle = '#fbf6e6'; c.fill(); c.save(); top(); c.clip(); c.strokeStyle = '#d8453e'; c.lineWidth = 4; for (const a of [-26, 0, 26]) { c.beginPath(); c.moveTo(a, -54); c.quadraticCurveTo(a * 0.9, -76, a * 0.4, -92); c.stroke(); } c.beginPath(); c.moveTo(-40, -68); c.quadraticCurveTo(0, -78, 40, -68); c.stroke(); c.restore();
    top(); c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
  }
  boxy(c, -15, -13, 30, 27, 2.5, '#d2a066', 2.8); c.fillStyle = '#b98548'; c.fillRect(-13.6, -11.6, 27.2, 5); c.fillStyle = '#f0dcae'; c.fillRect(-3.4, -11.6, 6.8, 24);
  c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-15, -6); c.lineTo(15, -6); c.stroke();
  const L = 1 + Math.sin(time * 5 + seed) * 0.06; c.translate(0, 4); c.scale(L, L); oval(c, 0, 0, 6.4, 6.4, '#ffe14a', 1.8);
  c.fillStyle = INK; c.font = "700 10px Fredoka, Rubik, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 0.8);
  c.restore();
}

/** Rosie's front leg, white with grey ticking. (x, y) is the middle of the paw. */
export function paw(c: Ctx, x: number, y: number, k: number, leg: boolean) {
  c.save();
  c.translate(x, y); c.scale(k, k);
  c.lineJoin = 'round';
  if (leg) {
    c.beginPath(); c.moveTo(-26, -1400); c.lineTo(-24, -20); c.lineTo(24, -20); c.lineTo(26, -1400); c.closePath(); c.fillStyle = '#f4f2ee'; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
    c.fillStyle = '#a4a4a4'; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(((i * 37) % 40) - 20, -34 - i * 22, 2 + (i % 3), 0, P2); c.fill(); }
  }
  c.beginPath(); c.moveTo(-26, -24); c.bezierCurveTo(-48, -14, -46, 26, -26, 26); c.lineTo(26, 26); c.bezierCurveTo(46, 26, 48, -14, 26, -24); if (!leg) c.closePath();
  c.fillStyle = '#f4f2ee'; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
  c.lineWidth = 4; for (const a of [-13, 13]) { c.beginPath(); c.moveTo(a, 26); c.quadraticCurveTo(a * 0.9, 12, a * 0.8, 6); c.stroke(); }
  c.fillStyle = '#2a2a2e'; for (const a of [-28, -4, 4, 28]) { c.beginPath(); c.ellipse(a, 27, 3.4, 5, 0, 0, P2); c.fill(); }
  c.fillStyle = '#a4a4a4'; for (const [a, b] of [[-20, -6], [6, -12], [18, 2], [-6, 0]]) { c.beginPath(); c.arc(a, b, 2.4, 0, P2); c.fill(); }
  c.restore();
}

export function drawLettuce(c: Ctx, x: number, y: number, time: number, falling: boolean) {
  c.save();
  c.translate(x, y); c.rotate(falling ? Math.sin(time * 3) * 0.4 : 0.1);
  c.beginPath();
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * P2, r = 14 + (i % 2) * 3.4; c.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.8); }
  c.closePath(); c.fillStyle = '#8fcc58'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
  oval(c, 1, 1, 9, 6, '#c4e890', 0);
  c.strokeStyle = '#f4fbe0'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-14, 4); c.quadraticCurveTo(0, 2, 12, -5); c.moveTo(-2, 2); c.lineTo(2, -7); c.moveTo(-4, 3); c.lineTo(2, 8); c.stroke();
  c.restore();
}

/** Turtle head popping out of the pond. */
export function drawTurtle(c: Ctx, x: number, y: number, k: number, open: number) {
  c.save();
  c.translate(x, y); c.scale(k, k);
  c.lineJoin = 'round';
  c.beginPath(); c.ellipse(-62, 14, 66, 34, 0, Math.PI, 0); c.closePath(); c.fillStyle = '#5b5a2e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
  for (const a of [-96, -62, -28]) { c.strokeStyle = 'rgba(227,207,74,0.6)'; c.lineWidth = 3; c.beginPath(); c.arc(a, 6, 12, Math.PI, 0); c.stroke(); }
  c.beginPath(); c.moveTo(-6, 16); c.quadraticCurveTo(0, -22, 26, -26); c.quadraticCurveTo(54, -26, 58, -10 - open * 8); c.lineTo(34, -6); c.lineTo(54, 2 + open * 6); c.quadraticCurveTo(38, 12, 26, 16); c.closePath(); c.fillStyle = '#4f6b2a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
  c.strokeStyle = '#e3cf4a'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, 6); c.quadraticCurveTo(14, -10, 30, -14); c.stroke();
  oval(c, 22, -8, 4.4, 3, '#c0392b', 0); oval(c, 36, -18, 5, 5, '#ffffff', 2.4); oval(c, 37.4, -18, 2.3, 2.3, INK, 0);
  c.restore();
}
