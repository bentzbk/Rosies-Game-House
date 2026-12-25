/** Runs one game on a canvas: steps the rules, follows the finger, and draws everything. */
import { t } from '../../shared/kidsMode';
import { Sfx } from './audio';
import { FONT, JUICE, drawBag, drawRosie, drawTag, drawWords, layTag, paintKitchen, sticker, type Tag } from './art';
import type { Item } from './list';
import { INTRO, Sim, TOP, type Flyer, type Round } from './sim';

export interface Hud { score: number; round: Round; done: number; total: number }
interface Hooks { onHud(h: Hud): void; onDone(sim: Sim): void }
interface Half { img: HTMLCanvasElement; x: number; y: number; vx: number; vy: number; rot: number; vr: number; t: number; w: number; h: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; color: string }
interface Word { text: string; x: number; y: number; half: number; px: number; color: string; t: number; life: number }

const ROUND_WORDS = (r: Round): [string, string] => [
  [t('Meet the list', 'מכירים את הרשימה'), t('Chop everything. Read it as it flies.', 'חותכים הכול, וקוראים תוך כדי.')],
  [t('Rush', 'לחץ בקופה'), t('Chop a few in one swipe for extra points.', 'כמה במכה אחת? עוד נקודות.')],
  [t('From memory', 'מהזיכרון'), t("Chop only what's on your list.", 'חותכים רק מה שברשימה.')],
][r] as [string, string];

export class Engine {
  readonly sfx = new Sfx();
  sim: Sim | null = null;
  paused = false;
  w = 360; h = 640;
  private dpr = 1;
  private readonly c: CanvasRenderingContext2D;
  private scene: HTMLCanvasElement | null = null;
  private tags = new Map<string, Tag>();
  private pics = new Map<string, HTMLCanvasElement>();
  private halves: Half[] = [];
  private drops: Drop[] = [];
  private words: Word[] = [];
  private trail: { x: number; y: number; t: number }[] = [];
  private pointer: number | null = null;
  private time = 0;
  private puff = 0;
  private happy = 0;
  private introAt = 0;
  private endAt = 0;
  private hud = '';

  constructor(private readonly canvas: HTMLCanvasElement, private readonly hooks: Hooks) { this.c = canvas.getContext('2d')!; }

  resize(w: number, h: number, dpr: number) {
    if (w < 2 || h < 2) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.scene = null; this.tags.clear(); this.pics.clear();
    this.sim?.resize(w, h);
  }
  /** The lettering arrives after the page does; measure the names again once it has. */
  refreshFonts() { this.tags.clear(); }

  start(items: Item[], seed = (Math.random() * 2 ** 31) | 0) {
    this.sim = new Sim(items, this.w, this.h, seed);
    this.halves = []; this.drops = []; this.words = []; this.trail = [];
    this.paused = false; this.endAt = 0; this.pointer = null;
    this.tags.clear();
  }
  stop() { this.sim = null; this.halves = []; this.drops = []; this.words = []; this.trail = []; this.pointer = null; }

  // -------------------------------------------------------------- finger

  down(id: number, x: number, y: number) { if (this.pointer !== null) return; this.pointer = id; this.trail = [{ x, y, t: this.time }]; }
  move(id: number, x: number, y: number) {
    if (id !== this.pointer || this.paused) return;
    const p = this.trail[this.trail.length - 1] ?? { x, y, t: this.time };
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < 3) return;
    this.sim?.slash(p.x, p.y, x, y);
    if (d > 26) this.sfx.swish();
    this.trail.push({ x, y, t: this.time });
  }
  up(id: number) { if (id !== this.pointer) return; this.pointer = null; this.sim?.endSwipe(); }

  // -------------------------------------------------------------- frame

  frame(dt: number) {
    dt = Math.min(0.05, Math.max(0, dt));
    if (this.paused) dt = 0;
    this.time += dt;
    const sim = this.sim;
    if (sim && dt) {
      sim.step(dt);
      // a finger resting on the glass isn't a swipe any more
      const tip = this.trail[this.trail.length - 1];
      if (tip && this.time - tip.t > 0.18) sim.endSwipe();
      this.handle(sim);
      if (this.endAt && this.time > this.endAt) { this.endAt = 0; this.hooks.onDone(sim); }
    }
    this.puff = Math.max(0, this.puff - dt * 5); this.happy = Math.max(0, this.happy - dt);
    for (const b of this.halves) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 1300 * dt; b.rot += b.vr * dt; }
    for (const d of this.drops) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 1100 * dt; }
    for (const w of this.words) w.t += dt;
    this.halves = this.halves.filter((b) => b.y < this.h + 120 && b.t < 3);
    this.drops = this.drops.filter((d) => d.t < 0.8);
    this.words = this.words.filter((w) => w.t < w.life);
    this.trail = this.trail.filter((p, i, a) => this.time - p.t < 0.16 || (i === a.length - 1 && this.pointer !== null));
    this.draw();
    if (sim) {
      const h: Hud = { score: sim.score, round: sim.round, done: sim.thrown - sim.flyers.length, total: sim.planned };
      const k = `${h.score}|${h.round}|${h.done}|${h.total}`;
      if (k !== this.hud) { this.hud = k; this.hooks.onHud(h); }
    }
  }

  private handle(sim: Sim) {
    for (const e of sim.events.splice(0)) {
      if (e.type === 'round') { this.introAt = this.time; this.sfx.round(); }
      else if (e.type === 'launch') { this.puff = 1; this.sfx.toss(); }
      else if (e.type === 'cut') { this.split(e.f, e.x, e.y, e.angle); this.sfx.cut(e.combo); this.happy = 0.9; this.say(`✓ ${e.f.item.text}`, e.x, e.y - sim.size * 0.2, 25, '#b9f58c', 1.25); }
      else if (e.type === 'wrong') { this.split(e.f, e.x, e.y, e.angle); this.sfx.wrong(); this.say(t('Not on the list!', 'לא ברשימה!'), e.x, e.y - 20, 24, '#ff9a8a', 1.3); }
      else if (e.type === 'combo') { this.sfx.combo(e.n); this.say(t(`${e.n} in one chop! +${e.points}`, `${e.n} במכה אחת! +${e.points}`), this.w / 2, TOP + 34, 27, '#ffd23f', 1.3); }
      else if (e.type === 'drop' && !e.f.decoy) { this.sfx.drop(); this.say(`${t('Got away:', 'ברח:')} ${e.f.item.text}`, e.f.x1 * this.w, this.h - 70, 20, '#ffc9a0', 1.4); }
      else if (e.type === 'done') { this.sfx.done(!sim.missed.length); this.endAt = this.time + 0.9; }
    }
  }
  private say(text: string, x: number, y: number, px: number, color: string, life: number) {
    this.c.font = `700 ${px}px ${FONT}`;
    const half = Math.min(this.w - 20, this.c.measureText(text).width + 12) / 2;
    x = Math.max(10 + half, Math.min(this.w - 10 - half, x)); y = Math.max(TOP + 20, y);
    // step down past words that are already there
    for (let i = 0; i < 6; i++) { const o = this.words.find((q) => q.t < 0.7 && Math.abs(q.y - q.t * 34 - y) < 27 && Math.abs(q.x - x) < q.half + half); if (!o) break; y = o.y - o.t * 34 + 30; }
    this.words.push({ text, x, y, half, px, color, t: 0, life });
  }

  // -------------------------------------------------------------- drawing

  private tag(f: Flyer) {
    const k = `${Math.round(f.room)}|${f.item.text}`;
    let g = this.tags.get(k);
    if (!g) this.tags.set(k, (g = layTag(this.c, f.item.text, f.room)));
    return g;
  }
  private pic(item: Item) {
    let p = this.pics.get(item.kind);
    if (!p) {
      p = sticker(item.kind, Math.ceil(this.sim!.size * 1.2 * this.dpr), this.sim!.size * this.dpr * 1.08);
      this.pics.set(item.kind, p);
    }
    return p;
  }
  private drawPic(c: CanvasRenderingContext2D, f: Flyer, x: number, y: number, scale: number) {
    const size = this.sim!.size, side = size * 1.2 * scale;
    c.save(); c.translate(x, y); c.rotate(Math.sin(f.t * 1.7) * f.spin * 0.45);
    c.drawImage(this.pic(f.item), -side / 2, -side / 2, side, side);
    c.restore();
  }
  private drawName(c: CanvasRenderingContext2D, f: Flyer, x: number, y: number, scale: number) { drawTag(c, this.tag(f), x, y + this.sim!.size * 0.42 * scale); }
  /** Cuts the flying thing, label and all, along the swipe. */
  private split(f: Flyer, x: number, y: number, angle: number) {
    const sim = this.sim!, p = sim.pos(f), size = sim.size, tag = this.tag(f);
    const w = Math.max(size * 1.4, tag.w + 8), h = size * 1.4 + tag.h * 2, d = this.dpr, R = w + h;
    const whole = document.createElement('canvas'); whole.width = Math.ceil(w * d); whole.height = Math.ceil(h * d);
    const g = whole.getContext('2d')!; g.scale(d, d); this.drawPic(g, f, w / 2, h / 2, p.scale); this.drawName(g, f, w / 2, h / 2, p.scale);
    const nx = -Math.sin(angle), ny = Math.cos(angle);
    for (const side of [-1, 1]) {
      const img = document.createElement('canvas'); img.width = whole.width; img.height = whole.height;
      const q = img.getContext('2d')!; q.scale(d, d);
      q.save(); q.translate(w / 2, h / 2); q.rotate(angle); q.beginPath(); q.rect(-R, side < 0 ? -R : 0, R * 2, R); q.restore(); q.clip();
      q.drawImage(whole, 0, 0, w, h);
      this.halves.push({ img, x: p.x, y: p.y, vx: nx * side * 130 + (Math.random() - 0.5) * 60, vy: ny * side * 130 - 150, rot: 0, vr: side * (1.2 + Math.random() * 1.6), t: 0, w, h });
    }
    const color = JUICE[f.item.kind] ?? '#fff4d0';
    for (let i = 0; i < 16; i++) { const a = angle + (i % 2 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.5, v = 120 + Math.random() * 330; this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, r: 2.5 + Math.random() * 5, t: 0, color }); }
  }

  private draw() {
    const { c, w, h, sim } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.scene) {
      const s = this.scene = document.createElement('canvas'); s.width = this.canvas.width; s.height = this.canvas.height;
      const g = s.getContext('2d')!; g.scale(this.dpr, this.dpr); paintKitchen(g, w, h);
    }
    c.drawImage(this.scene, 0, 0, w, h);
    const counter = h - Math.min(96, h * 0.16), unit = Math.max(0.55, Math.min(1.05, h / 720));
    const first = sim?.flyers.find((f) => f.t > 0);
    const look = first ? Math.max(-1, Math.min(1, (sim!.pos(first).x - w * 0.84) / (w * 0.4))) : Math.sin(this.time * 0.7) * 0.6;
    const bx = Math.min(w * 0.84, w - 44 * unit);
    c.save(); c.beginPath(); c.rect(0, 0, w, counter + 3); c.clip();
    drawRosie(c, bx, counter + 2, unit, look, this.happy > 0 ? Math.abs(Math.sin(this.happy * 9)) * 0.6 : 0, this.happy > 0);
    c.restore();
    const bag = (part: 'back' | 'front') => drawBag(c, part, w / 2, h - 14 * unit, unit, this.puff);
    const up = (sim?.flyers ?? []).filter((f) => f.t >= 0).map((f) => ({ f, ...sim!.pos(f), inside: f.t < f.dur * 0.16 }));
    bag('back');
    c.save(); c.beginPath(); c.rect(0, 0, w, h - 18 * unit); c.clip();
    for (const p of up) if (p.inside) this.drawPic(c, p.f, p.x, p.y, p.scale);
    c.restore();
    bag('front');
    if (!sim) return;
    // names go over every picture, so none is ever covered
    for (const p of up) if (!p.inside) this.drawPic(c, p.f, p.x, p.y, p.scale);
    for (const p of up) if (!p.inside) this.drawName(c, p.f, p.x, p.y, p.scale);
    for (const b of this.halves) { c.save(); c.globalAlpha = Math.max(0, Math.min(1, 2.4 - b.t * 2)); c.translate(b.x, b.y); c.rotate(b.rot); c.drawImage(b.img, -b.w / 2, -b.h / 2, b.w, b.h); c.restore(); }
    for (const d of this.drops) { c.globalAlpha = 1 - d.t / 0.8; c.fillStyle = d.color; c.beginPath(); c.arc(d.x, d.y, d.r * (1 - d.t * 0.5), 0, 7); c.fill(); }
    c.globalAlpha = 1;
    this.drawTrail();
    for (const s of this.words) {
      const k = Math.min(1, s.t / 0.12);
      c.globalAlpha = Math.min(1, (s.life - s.t) / 0.3);
      drawWords(c, s.text, s.x, s.y - s.t * 34, s.px * (0.7 + 0.3 * k), s.color, w - 20);
    }
    c.globalAlpha = 1;
    if (sim.phase === 'intro') {
      const u = this.time - this.introAt, a = Math.min(1, u / 0.2, Math.max(0, (INTRO - u) / 0.25));
      const [title, sub] = ROUND_WORDS(sim.round);
      c.globalAlpha = a;
      c.fillStyle = 'rgba(20,14,10,.62)'; c.fillRect(0, h * 0.36 - 62, w, 124);
      drawWords(c, t(`Round ${sim.round + 1} of 3`, `סיבוב ${sim.round + 1} מתוך 3`), w / 2, h * 0.36 - 38, 17, '#ffd23f', w - 24);
      drawWords(c, title, w / 2, h * 0.36 - 4, 36, '#fff8e6', w - 24);
      drawWords(c, sub, w / 2, h * 0.36 + 36, 19, '#fff8e6', w - 24);
      c.globalAlpha = 1;
    }
  }
  /** The swipe: a red pencil line, as if crossing things off. */
  private drawTrail() {
    const a = this.trail, c = this.c;
    if (a.length < 2) return;
    c.lineCap = 'round';
    for (const [color, k] of [['#fff8e6', 1], ['#d9352f', 0.55]] as const)
      for (let i = 1; i < a.length; i++) { const f = i / a.length; c.strokeStyle = color; c.lineWidth = (3 + 11 * f) * k; c.beginPath(); c.moveTo(a[i - 1].x, a[i - 1].y); c.lineTo(a[i].x, a[i].y); c.stroke(); }
  }
}
