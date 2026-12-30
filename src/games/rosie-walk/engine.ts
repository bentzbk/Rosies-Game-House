/** Rosie's Big Walk engine: canvas loop, camera, D-pad and A button, and drawing on top of walk.ts and bones.ts. */
import { BARK_R, BARK_WAIT, COUNT, bark, go, newPlay, puffTime, stepPlay, type PEv, type Play } from './bones';
import { DISTRICTS, H, HOME, W, buildings, props, signs, mulberry32, type Building, type Prop, type Pt } from './world';
import type { Dir } from '../../map/layout';
import { AURA, BEAT, FRIENDS, TRAM, newWalk, playDone, press, release, stepWalk, stop, taskText, walkDef, type Ev, type MKind, type Moment, type StopKind, type Walk } from './walk';
import { DOGS, ROSIE_LOOK } from './dogs';
import {
  BENTZI, C, FRIEND_LOOKS, drawBiscuit, drawBone, drawBuilding, drawDog, drawIcon, drawPerson, drawProp, drawScooter, drawSign,
  drawTile, drawTram, drawTrash, kidLook, miniMap, rr, text, type DogPose,
} from './art';
import { Sfx } from './audio';
import { t } from '../../shared/kidsMode';

export interface Hud {
  mode: 'walk' | 'play'; score: number; clock: number; paws: number; leg: number; stops: StopKind[]; task: string; 
  moment: '' | MKind; me: number; them: number; need: number;
  /** The A button: what it does now ('' when nothing) and how charged it is. */
  a: string; charge: number;
}
export interface Callbacks {
  onHud: (h: Hud) => void;
  /** First look at a kind of moment: the engine waits (frozen) until `thaw()`. */
  onMoment: (k: MKind) => boolean;
  onMeet: (dogId: number) => void;
  onPlayOver: (won: boolean, dogId: number) => void;
  onEnd: (won: boolean) => void;
  onSay: (who: string, what: string) => void;
}

/** Room kept clear at the bottom for the pad and the A button. */
const PAD = 138;
const VIEW = 9.2; // tiles across a phone
const CH = 4; // tiles per ground chunk
const PPT = 56; // chunk pixels per tile

interface Part { kind: 'text' | 'puff' | 'heart' | 'dirt' | 'star'; x: number; y: number; vx: number; vy: number; age: number; life: number; str?: string; color: string; size: number }

export type RunScene = 'play' | 'coach' | 'meet' | 'played';
type WalkSave = Omit<Walk, 'def' | 'rnd' | 'meet' | 'moment'> & {
  rnd: number; meet: number; moment: (Omit<Moment, 'target'> & { target: number }) | null;
};
type MatchSave = Omit<Play, 'rnd' | 'memo' | 'dog' | 'aim'> & { rnd: number; aim: number };
export type RunSave = { level: number } & (
  | { mode: 'checkpoint' }
  | { mode: 'play'; scene: RunScene; walk: WalkSave; match: MatchSave | null; ending: number; met: [number, number][] }
);

export function readRunSave(value: unknown): RunSave | null {
  const s = value as RunSave | null;
  if (!s || !Number.isSafeInteger(s.level) || s.level < 0) return null;
  if (s.mode === 'checkpoint') return s;
  const w = s.mode === 'play' ? s.walk : null;
  if (!w || !s || s.mode !== 'play' || !['play', 'coach', 'meet', 'played'].includes(s.scene) ||
      ![w.rnd, w.clock, w.paws, w.score, w.b?.x, w.b?.y, w.r?.x, w.r?.y, s.ending].every(Number.isFinite) ||
      !Array.isArray(w.stops) || !Array.isArray(w.trash) || !Array.isArray(w.kids) ||
      !Array.isArray(w.scooters) || !Array.isArray(w.dots) || !Array.isArray(s.met)) return null;
  if (w.moment && (!['kid', 'trash'].includes(w.moment.kind) ||
      !(w.moment.kind === 'kid' ? w.kids : w.trash)[w.moment.target])) return null;
  if (s.scene === 'coach' && !w.moment || s.scene === 'meet' && !w.stops[w.meet] || s.scene === 'played' && !s.match) return null;
  if (s.match && (!DOGS[s.match.id] || !Number.isFinite(s.match.rnd) || !s.match.p || !s.match.o ||
      !Array.isArray(s.match.grid) || !Array.isArray(s.match.bones))) return null;
  return s;
}

export class Engine {
  readonly sfx = new Sfx();
  walk: Walk = newWalk(0, 1);
  play: Play | null = null;
  private ctx: CanvasRenderingContext2D;
  private w = 390;
  private h = 800;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private active = false;
  private frozen = false;
  private chunks = new Map<number, HTMLCanvasElement>();
  private cam: Pt = { x: HOME.x, y: HOME.y };
  private zoom = 1;
  private parts: Part[] = [];
  private shake = 0;
  private met = new Map<number, number>();
  private pad: Dir | null = null;
  private side: Dir | null = null;
  private look: Pt = { x: 0, y: 0 };
  private keys = new Set<string>();
  private phase = 0;
  private barking = 0;
  private hudT = 0;
  private ending = 0;
  private bellT = 0;
  private mini: HTMLCanvasElement | null = null;
  private dark: HTMLCanvasElement = document.createElement('canvas');
  private banner: { str: string; age: number } | null = null;
  private intro = true;
  private lastTick = 0;
  private flash: { good: boolean; t: number } | null = null;

  constructor(private canvas: HTMLCanvasElement, private cb: Callbacks) {
    this.ctx = canvas.getContext('2d')!;
  }

  layout(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.render();
  }

  // ------------------------------------------------------------ flow

  startWalk(i: number): void {
    this.walk = newWalk(i, (Date.now() % 100000) + 1);
    this.play = null;
    this.parts = [];
    this.cam = { x: this.walk.b.x, y: this.walk.b.y };
    this.zoom = 1;
    this.ending = 0;
    this.pad = this.side = null;
    this.frozen = false;
    this.active = true;
    this.intro = false;
    this.say1(DISTRICTS[this.walk.def.district].name);
    this.hud();
    this.start();
  }
  snapshot(scene: RunScene): RunSave {
    const { def, rnd, meet, moment, ...walk } = this.walk;
    const m = moment ? { ...moment, target: (moment.kind === 'kid' ? walk.kids : walk.trash).findIndex(t => t === moment.target) } : null;
    let match: MatchSave | null = null;
    if (this.play) {
      const { rnd: pr, dog: _dog, memo: _memo, aim, ...play } = this.play;
      match = { ...play, rnd: pr.state(), aim: aim ? play.bones.indexOf(aim) : -1 };
    }
    return { mode: 'play', level: def.i, scene,
      walk: { ...walk, rnd: rnd.state(), meet: meet ? walk.stops.indexOf(meet) : -1, moment: m },
      match, ending: this.ending, met: [...this.met] };
  }

  restore(s: RunSave) {
    if (s.mode === 'checkpoint') { this.startWalk(s.level); return; }
    const { rnd, meet, moment, ...walk } = s.walk;
    const m = moment ? { ...moment, holding: false, target: (moment.kind === 'kid' ? walk.kids : walk.trash)[moment.target] } : null;
    this.walk = { ...walk, def: walkDef(s.level), rnd: mulberry32(rnd), meet: walk.stops[meet] ?? null, moment: m };
    if (s.match) {
      const { rnd: pr, aim, ...play } = s.match;
      this.play = { ...play, rnd: mulberry32(pr), dog: DOGS[play.id], memo: new Map(), aim: play.bones[aim] ?? null };
    } else this.play = null;
    this.ending = s.ending;
    this.met = new Map(s.met);
    this.cam = { x: walk.b.x, y: walk.b.y };
    this.pad = this.side = null;
    this.keys.clear();
    this.parts = [];
    this.active = true;
    this.frozen = s.scene === 'coach';
    this.intro = false;
    this.hud();
    this.start();
  }

  /** Idle scenery behind the menus. */
  idle(): void {
    this.active = false;
    this.play = null;
    this.intro = true;
    this.walk = newWalk(0, 1);
    this.zoom = 1;
    this.start();
  }
  thaw(): void {
    this.frozen = false;
  }
  startPlay(): void {
    const s = this.walk.meet;
    if (!s) return;
    const n = this.met.get(s.id) ?? 0;
    this.met.set(s.id, n + 1);
    this.play = newPlay(s.id, Math.floor(Math.random() * 1e6), n);
    this.parts = [];
    this.ending = 0;
    this.hud();
  }
  ready(): void {
    if (!this.play) return;
    go(this.play);
    this.banner = null;
    this.sfx.tick();
    this.hud();
  }
  /** Lost a play-date: give up a paw and go again. */
  again(): void {
    this.walk.paws--;
    this.startPlay();
    this.ready();
  }
  resumeWalk(result: 'won' | 'lost' | 'skip'): void {
    this.play = null;
    this.parts = [];
    this.ending = 0;
    this.onWalk(playDone(this.walk, result));
    this.hud();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.render();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  pause(): void {
    this.stop();
    this.keys.clear();
    this.sfx.suspend();
  }
  resume(): void {
    this.sfx.unlock();
    this.start();
  }

  // ------------------------------------------------------------ input: the pad and the A button

  setDir(d: Dir | null, side: Dir | null = null): void {
    this.pad = d;
    this.side = side;
  }
  /** The A button goes down. */
  press(): void {
    if (this.frozen || !this.active || this.ending > 0) return;
    if (this.play) this.onPlay(bark(this.play));
    else if (this.walk.moment) this.onWalk(press(this.walk));
    this.hud();
  }
  release(): void {
    if (this.active && !this.play) this.onWalk(release(this.walk));
  }
  key(code: string, down: boolean): void {
    if (code === 'Space') {
      if (down) this.press();
      else this.release();
    } else if (down) this.keys.add(code);
    else this.keys.delete(code);
  }
  private dir(): [number, number] {
    const K = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    const kx = K('ArrowRight', 'KeyD') - K('ArrowLeft', 'KeyA'), ky = K('ArrowDown', 'KeyS') - K('ArrowUp', 'KeyW');
    if (kx || ky) return [kx, ky];
    // the way the stick leans most, and a little of the other way
    const v = (d: Dir | null, n: number): [number, number] => (d === 'left' ? [-n, 0] : d === 'right' ? [n, 0] : d === 'up' ? [0, -n] : d === 'down' ? [0, n] : [0, 0]);
    const p = v(this.pad, 1), q = v(this.side, 0.5);
    return [p[0] + q[0], p[1] + q[1]];
  }

  // ------------------------------------------------------------ events

  private say(str: string, x: number, y: number, color: string, size = 0.42): void {
    this.parts.push({ kind: 'text', x, y, vx: 0, vy: -0.9, age: 0, life: 1.3, str, color, size });
  }
  private say1(str: string): void {
    this.banner = { str, age: 0 };
  }
  private burst(kind: Part['kind'], x: number, y: number, n: number, color: string, sp = 2): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = sp * (0.4 + Math.random() * 0.8);
      this.parts.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'dirt' ? 1.5 : 0.6), age: 0, life: 0.5 + Math.random() * 0.4, color, size: 0.08 + Math.random() * 0.1 });
    }
  }

  private onWalk(evs: Ev[]): void {
    const w = this.walk, { r, b } = w;
    for (const e of evs) {
      if (e.k === 'dot') {
        this.sfx.biscuit();
        if (e.gold) { this.say('+60', e.x, e.y - 0.6, C.ochre, 0.5); this.burst('star', e.x, e.y, 8, C.ochre); }
      } else if (e.k === 'moment') {
        this.sfx.tempt();
        this.frozen = this.cb.onMoment(e.kind);
      } else if (e.k === 'good') {
        this.sfx.good(e.streak);
        this.flash = { good: true, t: 0.5 };
        this.say(`+${e.pts}`, e.x, e.y - 1.2, C.teal, 0.4);
        this.burst('heart', e.x, e.y - 0.8, 6, C.rose, 1.8);
      } else if (e.k === 'slip') { this.sfx.bad(); this.shake = 0.2; this.flash = { good: false, t: 0.3 }; }
      else if (e.k === 'bad') {
        this.shake = 0.4;
        this.flash = { good: false, t: 0.6 };
        if (e.kind === 'trash') this.sfx.munch();
        else { this.sfx.bark(); this.sfx.cry(); this.barking = 1; }
      } else if (e.k === 'dig') this.sfx.dig();
      else if (e.k === 'treasure') {
        this.sfx.treasure();
        this.say1(t(`Found ${e.what}!`, `מצאנו ${e.what}!`));
        this.burst('dirt', e.x, e.y, 12, '#a8794a', 3);
        this.burst('star', e.x, e.y - 0.4, 10, C.ochre, 2.6);
      } else if (e.k === 'friend') {
        this.sfx.friend();
        this.cb.onSay(FRIENDS[e.who].name, FRIENDS[e.who].says);
        this.say(e.gift === 'time' ? t('+12 s', '\u200e+12 שניות') : t('+1 paw', '\u200e+1 כפה'), e.x, e.y - 1.7, C.teal, 0.5);
      } else if (e.k === 'bump') { this.sfx.bump(); this.shake = 0.4; this.say(t('-5 s', '\u200e-5 שניות'), b.x, b.y - 1.6, C.terra, 0.5); this.burst('star', b.x, b.y - 1, 7, C.cream, 3); }
      else if (e.k === 'meet') { this.sfx.woof(1 / DOGS[e.stop.id].look.size); this.cb.onMeet(e.stop.id); }
      else if (e.k === 'leg') { if (stop(w).kind === 'home') this.sfx.clear(); }
      else if (e.k === 'won') { this.sfx.clear(); this.ending = 1; this.burst('heart', r.x, r.y - 0.5, 12, C.rose, 3); }
      else if (e.k === 'lost') { this.sfx.over(); this.ending = 0.9; }
    }
  }

  private onPlay(evs: PEv[]): void {
    const a = this.play;
    if (!a) return;
    const { p, o } = a;
    for (const { k, ...e } of evs) {
      if (k === 'tick') this.sfx.tick();
      else if (k === 'go') { this.sfx.open(); this.say1(t('GO!', 'קדימה!')); }
      else if (k === 'bone') { this.sfx.biscuit(); const q = e as { x: number; y: number; gold: boolean }; this.say(q.gold ? '+2' : '+1', q.x, q.y - 0.5, C.teal, 0.5); this.burst('star', q.x, q.y, q.gold ? 10 : 5, C.ochre, 2); }
      else if (k === 'boneThem') { this.sfx.hop(); const q = e as { x: number; y: number; gold: boolean }; this.say(q.gold ? '+2' : '+1', q.x, q.y - 0.5, C.terra, 0.4); }
      else if (k === 'bark') this.sfx.woof(1.1);
      else if (k === 'puff') this.sfx.tele();
      else if (k === 'woof') this.sfx.woof(0.8 / a.dog.look.size);
      else if (k === 'gotThem') { this.sfx.hit(); this.shake = 0.15; this.say(t('Dropped it!', 'העצם נפלה!'), o.x, o.y - 0.9, C.teal, 0.42); this.burst('star', o.x, o.y - 0.3, 8, C.ochre, 3); }
      else if (k === 'gotUs') { this.sfx.bump(); this.shake = 0.35; this.say(t('Oh no!', 'אוי לא!'), p.x, p.y - 0.9, C.terra, 0.5); this.burst('star', p.x, p.y - 0.3, 8, C.terra, 3); }
      else if (k === 'won' || k === 'lost') {
        this.ending = 1.7;
        if (k === 'won') { this.sfx.clear(); this.burst('heart', p.x, p.y - 0.5, 16, C.rose, 4); } else this.sfx.over();
      }
    }
  }

  // ------------------------------------------------------------ update

  private update(dt: number): void {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt);
    this.barking = Math.max(0, this.barking - dt);
    if (this.flash && (this.flash.t -= dt) <= 0) this.flash = null;
    if (this.banner && (this.banner.age += dt) > 2.2) this.banner = null;
    for (const p of this.parts) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'dirt' || p.kind === 'star') p.vy += 6 * dt;
    }
    this.parts = this.parts.filter((p) => p.age < p.life);
    const w = this.walk, a = this.play, m = w.moment;
    // close in on Rosie during a moment
    const k = 1 - Math.exp(-dt * 8);
    this.zoom += ((m ? 1.55 : 1) - this.zoom) * k;
    if (!a && !this.intro) {
      // look a little ahead, but swing round gently on a turn
      const s = 1 - Math.exp(-dt * 2.2);
      this.look.x += (w.b.fx * 0.8 - this.look.x) * s;
      this.look.y += (w.b.fy * 0.8 - this.look.y) * s;
      const tx = m ? (w.r.x + m.target.x) / 2 : w.b.x + this.look.x, ty = m ? (w.r.y + m.target.y) / 2 + 0.2 : w.b.y + this.look.y;
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
    }
    if (!this.active || this.frozen) return;
    const [mx, my] = this.dir();
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.ending <= 0) {
        this.ending = 0;
        if (a) {
          this.parts = [];
          this.hud();
          this.cb.onPlayOver(a.won, a.id);
        } else {
          this.active = false;
          this.hud();
          this.cb.onEnd(w.status === 'won');
        }
        return;
      }
    } else if (a) this.onPlay(stepPlay(a, dt, mx, my));
    else {
      this.onWalk(stepWalk(w, dt, mx, my));
      this.phase = w.b.moving && !w.moment ? this.phase + dt * 11 : 0;
      if (w.dig > 0 && Math.random() < dt * 20) this.burst('dirt', w.r.x, w.r.y, 1, '#a8794a', 2);
      this.bellT -= dt;
      if (this.bellT <= 0 && !w.moment && w.scooters.some((s) => Math.hypot(s.x - w.b.x, s.y - w.b.y) < (s.tram ? 11 : 5) && (s.lane.axis === 'x' ? (w.b.x - s.x) * s.dir > 0 && Math.abs(w.b.y - s.y) < 1.5 : (w.b.y - s.y) * s.dir > 0 && Math.abs(w.b.x - s.x) < 1.5))) {
        this.sfx.bell();
        this.bellT = 1.6;
      }
      if (w.clock < 10 && !w.moment && Math.ceil(w.clock) !== this.lastTick) { this.lastTick = Math.ceil(w.clock); this.sfx.tick(); }
    }
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.hud();
    }
  }

  private hud(): void {
    const w = this.walk, a = this.play;
    this.cb.onHud({
      mode: a ? 'play' : 'walk', score: w.score, clock: w.clock, paws: w.paws, leg: w.leg, stops: w.def.stops, task: taskText(w), moment: w.moment ? w.moment.kind : '',
      me: a?.p.bones ?? 0, them: a?.o.bones ?? 0, need: a?.need ?? 1,
      a: a ? t('BARK', 'נביחה') : w.moment && !w.moment.done ? (w.moment.kind === 'trash' ? t('PRESS', 'לוחצים') : t('HOLD', 'מחזיקים')) : '', charge: a ? 1 - a.p.wait / BARK_WAIT : 1,
    });
  }

  // ------------------------------------------------------------ drawing

  private chunk(cx: number, cy: number): HTMLCanvasElement {
    const id = (cy + 4) * 64 + cx + 4;
    let m = this.chunks.get(id);
    if (m) {
      this.chunks.delete(id);
      this.chunks.set(id, m); // keep recently seen ones
      return m;
    }
    m = document.createElement('canvas');
    m.width = m.height = CH * PPT;
    const c = m.getContext('2d')!;
    c.scale(PPT, PPT);
    c.translate(-cx * CH, -cy * CH);
    for (let y = cy * CH - 1; y < (cy + 1) * CH + 1; y++) for (let x = cx * CH - 1; x < (cx + 1) * CH + 1; x++) drawTile(c, x, y);
    this.chunks.set(id, m);
    if (this.chunks.size > 240) this.chunks.delete(this.chunks.keys().next().value as number);
    return m;
  }

  /** Draws one piece of ground just outside the screen, so walking never has to wait for it. */
  private ahead(x0: number, y0: number, vw: number, vh: number): void {
    for (let cy = Math.floor((y0 - 5) / CH); cy * CH < y0 + vh + 5; cy++)
      for (let cx = Math.floor((x0 - 5) / CH); cx * CH < x0 + vw + 5; cx++)
        if (!this.chunks.has((cy + 4) * 64 + cx + 4)) { this.chunk(cx, cy); return; }
  }

  render(): void {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.play) this.renderPlay(c, this.play);
    else this.renderWalk(c);
  }

  private renderWalk(c: CanvasRenderingContext2D): void {
    const w = this.walk, s = (this.w / VIEW) * this.zoom, night = w.def.time === 'night' && !this.intro, t = this.time, mo = w.moment;
    const vw = this.w / s, vh = this.h / s;
    const cam = this.intro ? { x: HOME.x + Math.sin(t * 0.25) * 2, y: HOME.y + 4 } : this.cam;
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.5 : 0;
    const x0 = cam.x - vw / 2 + sx, y0 = cam.y - vh * 0.45 + sx;
    c.save();
    c.scale(s, s);
    c.translate(-x0, -y0);
    for (let cy = Math.floor(y0 / CH); cy * CH < y0 + vh; cy++)
      for (let cx = Math.floor(x0 / CH); cx * CH < x0 + vw; cx++) c.drawImage(this.chunk(cx, cy), cx * CH, cy * CH, CH + 0.02, CH + 0.02);
    this.ahead(x0, y0, vw, vh);

    const see = (x: number, y: number, m = 2) => x > x0 - m && x < x0 + vw + m && y > y0 - m && y < y0 + vh + m;
    // red circles: come this close and Rosie goes for it
    for (const [kind, arr] of [['trash', w.trash], ['kid', w.kids]] as const)
      for (const z of arr) if (!z.gone && see(z.x, z.y)) {
        c.fillStyle = 'rgba(214,70,50,.17)';
        c.strokeStyle = 'rgba(200,60,40,.75)';
        c.lineWidth = 0.06;
        c.setLineDash([0.22, 0.16]);
        c.lineDashOffset = -t * 0.5;
        c.beginPath(); c.ellipse(z.x, z.y, AURA[kind], AURA[kind] * 0.92, 0, 0, 7); c.fill(); c.stroke();
      }
    c.setLineDash([]);
    for (const z of w.dots) {
      if (z.got || !see(z.x, z.y) || !(z.gold || z.leg === w.leg)) continue;
      if (z.gold) {
        c.save(); c.translate(z.x, z.y); c.scale(1.7, 1.7); c.translate(-z.x, -z.y);
        c.fillStyle = 'rgba(255,220,110,.55)'; c.beginPath(); c.arc(z.x, z.y, 0.3 + Math.sin(t * 4) * 0.04, 0, 7); c.fill();
        drawBiscuit(c, z.x, z.y, t); c.restore();
      } else drawBiscuit(c, z.x, z.y, t);
    }
    for (const z of w.trash) if (!z.gone && see(z.x, z.y)) drawTrash(c, z.x, z.y, z.v);

    const st = stop(w);
    if (this.active) { // the stop Rosie is heading for
      const p = 1 + Math.sin(t * 5) * 0.1;
      c.strokeStyle = st.kind === 'home' ? C.teal : C.ochre;
      c.lineWidth = 0.12;
      c.beginPath(); c.ellipse(st.x, st.y, 0.95 * p, 0.7 * p, 0, 0, 7); c.stroke();
      if (st.kind === 'treasure') {
        c.fillStyle = '#8f6238'; c.beginPath(); c.ellipse(st.x, st.y, 0.5, 0.3, 0, 0, 7); c.fill();
        c.fillStyle = '#b5824f'; c.beginPath(); c.ellipse(st.x, st.y - 0.08, 0.36, 0.2, 0, 0, 7); c.fill();
        drawIcon(c, st.x, st.y - 0.75 + Math.sin(t * 4) * 0.08, 1, 'treasure');
      }
    }

    const list: { y: number; draw: () => void }[] = [];
    const put = (y: number, draw: () => void) => list.push({ y, draw });
    const vis = (b: Building | Prop) => b.x + b.w > x0 - 1.5 && b.x < x0 + vw + 1.5 && b.y + b.h > y0 - 1 && b.y < y0 + vh + 3;
    for (const b of buildings) if (vis(b)) put(b.y + b.h, () => drawBuilding(c, b, night));
    for (const p of props) if (vis(p)) put(p.y + p.h, () => drawProp(c, p, t));
    for (const q of signs) if (see(q.x, q.y, 3)) put(q.y, () => drawSign(c, q));
    for (const z of w.kids)
      if (see(z.x, z.y)) put(z.y, () => {
        const still = z.cry > 0 || z.happy > 0 || !!mo || Math.hypot(z.vx, z.vy) < 0.1;
        drawPerson(c, z.x, z.y, kidLook(z.v), Math.sign(z.vx), z.vy, still ? 0 : t * 10 + z.v * 9, z.cry > 0 ? 'cry' : z.happy > 0 ? 'wave' : 'ok');
      });
    const tip = (x: number, y: number) => { c.fillStyle = C.ochre; c.beginPath(); c.moveTo(x - 0.22, y - 0.3); c.lineTo(x + 0.22, y - 0.3); c.lineTo(x, y + Math.sin(t * 5) * 0.06); c.fill(); };
    if (this.active)
      w.stops.forEach((q, i) => {
        if (i > w.leg || (i < w.leg && q.kind === 'treasure') || !see(q.x, q.y)) return;
        if (q.kind === 'friend') put(q.y, () => { drawPerson(c, q.x, q.y, FRIEND_LOOKS[q.id], 0, 1, 0, 'wave'); if (!q.done) tip(q.x, q.y - 1.6); });
        if (q.kind === 'dog') put(q.y, () => {
          drawDog(c, q.x, q.y, DOGS[q.id].look, w.r.x < q.x ? -1 : 1, q.done ? 'pant' : 'bow', false, t, 1);
          if (q.done) { c.fillStyle = C.rose; drawIcon(c, q.x, q.y - 1.3, 0.6, 'heart'); } else tip(q.x, q.y - 1.25);
        });
      });
    for (const z of w.scooters) if (see(z.x, z.y, z.tram ? 5 : 2)) put(z.tram ? z.y + TRAM / 2 : z.y, () => z.tram ? drawTram(c, z.x, z.y, TRAM, night) : drawScooter(c, z.x, z.y, z.lane.axis === 'y', z.dir, z.v, mo ? 0 : t));
    const { b, r } = w;
    put(b.y, () => {
      if (w.safe > 0 && w.stun <= 0 && Math.floor(t * 10) % 2) c.globalAlpha = 0.6;
      drawPerson(c, b.x, b.y, BENTZI, b.fx, b.fy, this.phase, w.stun > 0 ? 'ouch' : 'ok');
      c.globalAlpha = 1;
    });
    const pose: DogPose = this.barking > 0 ? 'bark' : w.status === 'won' ? 'pant' : w.dig > 0 ? 'dig' : mo ? (mo.done === 'good' ? 'pant' : mo.kind === 'trash' ? 'sniff' : mo.p > 0.65 ? 'bark' : 'bow') : 'run';
    put(r.y, () => drawDog(c, r.x, r.y, ROSIE_LOOK, r.fx, pose, r.speed > 0.6, mo ? t * 0.6 : t, w.status === 'won' || mo?.done === 'good' ? 1 : 0.25));
    list.sort((p, q) => p.y - q.y);
    // leash under everyone's feet
    c.strokeStyle = C.teal;
    c.lineWidth = 0.06;
    c.beginPath();
    c.moveTo(b.x + 0.3, b.y - 0.45);
    const slack = mo ? 0 : Math.max(0, 1 - Math.hypot(b.x - r.x, b.y - r.y) / 2) * 0.6;
    c.quadraticCurveTo((b.x + r.x) / 2, (b.y + r.y) / 2 - 0.45 + slack, r.x, r.y - 0.5);
    let leashed = false;
    for (const q of list) {
      if (!leashed && q.y >= Math.min(b.y, r.y)) { c.stroke(); leashed = true; }
      q.draw();
    }

    // light of the hour
    if (w.def.time === 'sunset' && !this.intro) {
      c.fillStyle = 'rgba(255,196,84,.13)'; // a little evening gold: every colour still reads as itself
      c.fillRect(x0, y0, vw, vh);
    } else if (night) this.drawNight(c, x0, y0, vw, vh, st);
    this.drawParts(c);
    c.restore();

    if (!this.active) return;
    if (mo) {
      this.drawMoment(c, mo);
      return;
    }
    // the arrow always points at the next stop
    const ax = (st.x - x0) * s - this.w / 2, ay = (st.y - y0) * s - this.h * 0.45, l = Math.hypot(ax, ay);
    if (l > 150) {
      const o = Math.sin(t * 6) * 4;
      c.save();
      c.translate(this.w / 2 + (ax / l) * (104 + o), this.h * 0.45 + (ay / l) * (104 + o));
      c.rotate(Math.atan2(ay, ax));
      c.fillStyle = C.ink;
      c.beginPath(); c.moveTo(28, 0); c.lineTo(-15, -20); c.lineTo(-6, 0); c.lineTo(-15, 20); c.fill();
      c.fillStyle = st.kind === 'home' ? C.teal : C.ochre;
      c.beginPath(); c.moveTo(21, 0); c.lineTo(-10, -14); c.lineTo(-2, 0); c.lineTo(-10, 14); c.fill();
      c.restore();
    }
    this.drawMini(c);
    if (this.banner) {
      c.globalAlpha = Math.max(0, Math.min(1, this.banner.age * 4, (2.2 - this.banner.age) * 3));
      text(c, this.banner.str, this.w / 2, this.h * 0.27, this.banner.str.length > 18 ? 24 : 34, C.ink);
      c.globalAlpha = 1;
    }
  }

  /** The world stops and there is one big thing to do at the bottom of the screen. */
  private drawMoment(c: CanvasRenderingContext2D, m: Moment): void {
    const W = this.w, H = this.h, now = this.time, trash = m.kind === 'trash', g = c.createRadialGradient(W / 2, H * 0.45, W * 0.25, W / 2, H * 0.45, H * 0.62);
    g.addColorStop(0, 'rgba(31,47,70,0)'); g.addColorStop(1, 'rgba(31,47,70,.86)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    text(c, trash ? t('Rosie wants to eat garbage!', 'רוזי רוצה לאכול זבל!') : t('Rosie wants to bark at a kid!', 'רוזי רוצה לנבוח על ילדים!'), W / 2, H * 0.2, W < 380 ? 21 : 23, C.terra);

    const pw = Math.min(W - 32, 360), px = (W - pw) / 2, ph = 178, py = Math.min(H * 0.62, H - ph - PAD);
    c.fillStyle = C.ink;
    rr(c, px - 3, py - 3, pw + 6, ph + 6, 20); c.fill();
    c.fillStyle = C.cream;
    rr(c, px, py, pw, ph, 17); c.fill();
    if (m.done) {
      text(c, m.done === 'good' ? t('Good girl!', 'כלבה טובה!') : trash ? t('She ate it!', 'היא אכלה את זה!') : t('WOOF! WOOF!', 'הב! הב!'), W / 2, py + 66, 40, m.done === 'good' ? C.teal : C.terra);
      if (m.done === 'bad') { c.fillStyle = C.terra; drawIcon(c, W / 2 - 22, py + 128, 42, 'paw'); text(c, '-1', W / 2 + 22, py + 130, 28, C.terra); }
      return;
    }
    // Rosie getting closer to it
    const tx = px + 34, tw = pw - 68, ty = py + 36;
    c.strokeStyle = 'rgba(31,47,70,.25)';
    c.lineWidth = 8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + tw, ty); c.stroke();
    c.strokeStyle = C.terra;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + tw * m.p, ty); c.stroke();
    drawIcon(c, tx + tw + 4, ty - 2, 46, trash ? 'trash' : 'kid');
    drawDog(c, tx + tw * m.p * 0.86, ty + 17, ROSIE_LOOK, 1, trash ? 'sniff' : 'bow', false, now, 0.5, 34);

    // the bar
    const bx = px + 22, bw = pw - 44, by = py + 72, bh = 46;
    c.fillStyle = C.ink;
    rr(c, bx - 3, by - 3, bw + 6, bh + 6, 12); c.fill();
    c.fillStyle = '#e8b9a6';
    rr(c, bx, by, bw, bh, 10); c.fill();
    c.fillStyle = '#4fae6a';
    c.fillRect(bx + bw * m.a, by, bw * (m.b - m.a), bh);
    c.fillStyle = 'rgba(255,255,255,.3)';
    c.fillRect(bx + bw * m.a, by, bw * (m.b - m.a), 8);
    if (trash) {
      const nx = bx + bw * m.needle;
      c.fillStyle = C.ink;
      rr(c, nx - 5, by - 9, 10, bh + 18, 5); c.fill();
      c.fillStyle = C.cream;
      rr(c, nx - 2, by - 6, 4, bh + 12, 2); c.fill();
    } else {
      c.fillStyle = 'rgba(31,47,70,.78)';
      rr(c, bx, by, Math.max(0, bw * m.needle), bh, 10); c.fill();
    }
    const on = m.needle >= m.a && m.needle <= m.b;
    text(c, trash ? t('Press A on the green', 'לוחצים על A כשזה בירוק') : m.holding ? (on ? t('LET GO!', 'משחררים!') : t('keep holding...', 'עוד קצת...')) : t('Hold A, let go on green', 'מחזיקים A, משחררים בירוק'), W / 2, py + 150, 25, m.t < BEAT ? '#8a8f98' : on ? '#2f8a4c' : C.ink);
    if (this.flash) {
      c.fillStyle = this.flash.good ? `rgba(79,174,106,${this.flash.t * 0.5})` : `rgba(210,74,50,${this.flash.t * 0.6})`;
      c.fillRect(0, 0, W, H);
    }
  }

  private drawNight(c: CanvasRenderingContext2D, x0: number, y0: number, vw: number, vh: number, st: Pt): void {
    const q = 10, m = this.dark; // pixels per tile in the light map
    m.width = Math.ceil(vw * q);
    m.height = Math.ceil(vh * q);
    const d = m.getContext('2d')!;
    d.fillStyle = 'rgba(16,24,58,.5)';
    d.fillRect(0, 0, m.width, m.height);
    d.globalCompositeOperation = 'destination-out';
    const light = (x: number, y: number, r: number, a: number) => {
      const X = (x - x0) * q, Y = (y - y0) * q, R = r * q;
      if (X < -R || Y < -R || X > m.width + R || Y > m.height + R) return;
      const g = d.createRadialGradient(X, Y, 0, X, Y, R);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.fillRect(X - R, Y - R, R * 2, R * 2);
    };
    light(this.walk.b.x, this.walk.b.y - 0.5, 4.6, 1);
    light(st.x, st.y - 0.4, 2.4, 0.9);
    for (const p of props) if (p.kind === 'lamp') light(p.x + 0.5, p.y - 0.4, 3.6, 0.9);
    for (const s of this.walk.scooters) light(s.x, s.y, 2.4, 0.9);
    c.imageSmoothingEnabled = true;
    c.drawImage(m, x0, y0, m.width / q, m.height / q);
  }

  private drawMini(c: CanvasRenderingContext2D): void {
    const w = this.walk, N = 62, m = (this.mini ??= miniMap());
    const z = 84, x = this.w - z - 10, y = 52, k = z / N;
    const ox = Math.max(0, Math.min(W - N, w.b.x - N / 2)), oy = Math.max(0, Math.min(H - N, w.b.y - N / 2));
    c.fillStyle = C.ink;
    rr(c, x - 3, y - 3, z + 6, z + 6, 8);
    c.fill();
    c.drawImage(m, ox * 2, oy * 2, N * 2, N * 2, x, y, z, z);
    const mark = (p: Pt, col: string, r: number, edge = false) => {
      let px = x + (p.x - ox) * k, py = y + (p.y - oy) * k;
      if (!edge && (px < x || py < y || px > x + z || py > y + z)) return;
      px = Math.max(x + 3, Math.min(x + z - 3, px));
      py = Math.max(y + 3, Math.min(y + z - 3, py));
      c.fillStyle = col;
      c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
    };
    for (const p of w.dots) if (!p.got && p.leg === w.leg) mark(p, '#b0721c', 1.1);
    for (const p of w.dots) if (!p.got && p.gold) mark(p, '#ffd24d', 2.4);
    const base = w.stops[w.stops.length - 1];
    mark(base, C.ink, 4); mark(base, '#3fb6a8', 2.8);
    mark(stop(w), C.ink, 5, true);
    mark(stop(w), C.terra, 3.6, true);
    mark(w.b, C.ink, 4.2);
    mark(w.b, '#fff', 2.8);
  }

  private drawParts(c: CanvasRenderingContext2D): void {
    for (const p of this.parts) {
      c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.age) * 3));
      if (p.kind === 'text') text(c, p.str!, p.x, p.y, p.size, p.color);
      else if (p.kind === 'heart') { c.fillStyle = p.color; drawIcon(c, p.x, p.y, 0.55, 'heart'); }
      else { c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------ play-date

  private renderPlay(c: CanvasRenderingContext2D, a: Play): void {
    const now = this.time, { p, o, gw: GW, gh: GH } = a;
    const T = { grass: ['#8fae62', '#b5cc85', '#a9c278'], sand: ['#dcc088', '#f3e2b5', '#ecd8a4'], stone: ['#b9a888', '#e0d2b6', '#d6c6a6'], dusk: ['#6f7fa3', '#b9c4d8', '#adb9d0'] }[a.theme];
    c.fillStyle = T[0];
    c.fillRect(0, 0, this.w, this.h);
    const top = 112, s = Math.min(this.w / (GW + 0.7), (this.h - top - PAD) / (GH + 0.9)), bw = GW * s;
    c.save();
    const sh = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.4 : 0;
    c.translate((this.w - bw) / 2, top + 0.45 * s + (this.h - top - PAD - (GH + 0.9) * s) / 2);
    c.scale(s, s);
    c.translate(0.5 + sh, 0.5 + sh); // now the middle of square (x, y) is at (x, y)
    // the garden: a checked lawn inside a low wall
    c.fillStyle = C.ink;
    rr(c, -0.85, -0.85, GW + 0.7, GH + 0.7, 0.4); c.fill();
    c.fillStyle = C.cream;
    rr(c, -0.78, -0.78, GW + 0.56, GH + 0.56, 0.35); c.fill();
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        c.fillStyle = (x + y) % 2 ? T[1] : T[2];
        c.fillRect(x - 0.5, y - 0.5, 1.02, 1.02);
        if (a.grid[y][x] === '~') {
          c.fillStyle = 'rgba(112,78,44,.75)'; c.beginPath(); c.ellipse(x, y, 0.5, 0.45, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(146,106,64,.8)'; c.beginPath(); c.ellipse(x - 0.08, y - 0.06, 0.32, 0.26, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(x - 0.16, y - 0.16, 0.1, 0.05, 0, 0, 7); c.fill();
        } else if (a.grid[y][x] === 'o') {
          c.fillStyle = '#8f6238'; c.beginPath(); c.ellipse(x, y, 0.47, 0.4, 0, 0, 7); c.fill();
          c.fillStyle = '#2a1b12'; c.beginPath(); c.ellipse(x, y + 0.04, 0.34, 0.27, 0, 0, 7); c.fill();
        }
      }
    const circle = (x: number, y: number, r: number, fill: string, line: string) => {
      c.save();
      c.beginPath(); c.rect(-0.5, -0.5, GW, GH); c.clip();
      c.fillStyle = fill; c.strokeStyle = line; c.lineWidth = 0.06;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
      c.restore();
    };
    // how far a bark reaches: Rosie's when it is ready, theirs while they breathe in
    if (a.phase === 'go' && p.wait <= 0 && p.stun <= 0) {
      const close = Math.hypot(p.x - o.x, p.y - o.y) <= BARK_R;
      c.setLineDash([0.2, 0.16]);
      circle(p.x, p.y, BARK_R, close ? 'rgba(47,143,134,.22)' : 'rgba(47,143,134,.06)', close ? 'rgba(47,143,134,1)' : 'rgba(47,143,134,.5)');
      c.setLineDash([]);
    }
    if (a.puff > 0) {
      const q = 1 - a.puff / puffTime(a);
      circle(o.x, o.y, a.dog.loud, 'rgba(214,60,40,.22)', '#c83c28');
      circle(o.x, o.y, a.dog.loud * q, 'rgba(214,60,40,.3)', 'rgba(214,60,40,0)');
    }
    for (const k of [p, o]) if (k.bark > 0) {
      const R = k === p ? BARK_R : a.dog.loud, q = 1 - k.bark / 0.4;
      circle(k.x, k.y, R * (0.4 + q * 0.6), 'rgba(255,255,255,.12)', k === p ? C.teal : C.terra);
    }
    for (const b of a.bones) if (b.age > -0.4) {
      const r = b.age < 0.2 ? Math.max(0.2, (b.age + 0.4) / 0.6) : 1 + Math.sin(now * 5 + b.x) * 0.06;
      c.fillStyle = C.shadow; c.beginPath(); c.ellipse(b.x, b.y + 0.28, 0.28, 0.1, 0, 0, 7); c.fill();
      drawBone(c, b.x, b.y, r * (b.gold ? 1.15 : 1), b.gold);
      if (b.gold) text(c, '2', b.x + 0.34, b.y - 0.3, 0.32, C.terra);
    }
    const list: { y: number; draw: () => void }[] = [];
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) if (a.grid[y][x] === '#') list.push({ y: y + 0.2, draw: () => {
        c.fillStyle = C.shadow; c.beginPath(); c.ellipse(x, y + 0.36, 0.46, 0.16, 0, 0, 7); c.fill();
        if (a.theme === 'stone' || a.theme === 'dusk') { // planters and crates
          c.fillStyle = a.theme === 'stone' ? '#8a5f38' : '#4a4f6e'; rr(c, x - 0.42, y - 0.36, 0.84, 0.76, 0.08); c.fill();
          c.fillStyle = a.theme === 'stone' ? '#b98c5d' : '#6d7396'; rr(c, x - 0.42, y - 0.46, 0.84, 0.5, 0.08); c.fill();
          c.strokeStyle = 'rgba(31,30,50,.5)'; c.lineWidth = 0.05;
          c.beginPath(); c.moveTo(x - 0.36, y - 0.4); c.lineTo(x + 0.36, y - 0.02); c.moveTo(x + 0.36, y - 0.4); c.lineTo(x - 0.36, y - 0.02); c.stroke();
          return;
        }
        if (a.theme === 'sand') { // rocks
          c.fillStyle = '#8f7f6c'; c.beginPath(); c.ellipse(x, y + 0.08, 0.46, 0.36, 0, 0, 7); c.fill();
          c.fillStyle = '#b3a38d'; c.beginPath(); c.ellipse(x - 0.06, y - 0.06, 0.36, 0.26, 0, 0, 7); c.fill();
          c.fillStyle = '#cdbfa8'; c.beginPath(); c.ellipse(x - 0.14, y - 0.14, 0.15, 0.09, 0, 0, 7); c.fill();
          return;
        }
        c.fillStyle = '#4f7843'; for (const [i, j, r] of [[-0.18, 0.1, 0.3], [0.2, 0.12, 0.29], [0, -0.16, 0.34]]) { c.beginPath(); c.arc(x + i, y + j, r, 0, 7); c.fill(); }
        c.fillStyle = '#6c9858'; c.beginPath(); c.arc(x - 0.1, y - 0.24, 0.17, 0, 7); c.fill();
        c.fillStyle = C.rose; for (const [i, j] of [[-0.22, 0.02], [0.2, 0.08], [0.05, -0.2]]) { c.beginPath(); c.arc(x + i, y + j, 0.06, 0, 7); c.fill(); }
      } });
    const end = a.phase === 'end';
    list.push({ y: o.y + 0.3, draw: () => {
      const pose: DogPose = end ? (a.won ? 'pant' : 'bow') : o.stun > 0 ? 'dizzy' : o.bark > 0 ? 'bark' : a.puff > 0 ? 'bow' : a.nap > 0 && !o.moving ? 'sniff' : 'run';
      drawDog(c, o.x, o.y + 0.32, a.dog.look, o.fx < 0 ? -1 : 1, pose, o.moving && !end, now, end ? 1 : 0.5, 0.78 * (1 - o.pop * 2));
      if (a.puff > 0) text(c, '!', o.x, o.y - 0.85, 0.75, C.terra);
    } });
    list.push({ y: p.y + 0.31, draw: () => {
      if (p.stun <= 0 && p.safe > 0 && Math.floor(now * 12) % 2) c.globalAlpha = 0.6;
      c.fillStyle = 'rgba(31,154,166,.5)';
      c.beginPath(); c.ellipse(p.x, p.y + 0.32, 0.46, 0.2, 0, 0, 7); c.fill();
      drawDog(c, p.x, p.y + 0.32, ROSIE_LOOK, p.fx < 0 ? -1 : 1, end ? (a.won ? 'pant' : 'dizzy') : p.stun > 0 ? 'dizzy' : p.bark > 0 ? 'bark' : 'run', p.moving && !end, now, end && a.won ? 1 : 0.3, 0.78 * (1 - p.pop * 2));
      c.globalAlpha = 1;
    } });
    list.sort((m, n) => m.y - n.y);
    for (const q of list) q.draw();
    if (a.phase === 'count' || a.phase === 'intro') {
      text(c, t('YOU', 'רוזי'), p.x, p.y - 0.95, 0.42, C.teal);
      text(c, a.dog.name, o.x, o.y + 0.85, 0.42, C.terra);
    }
    this.drawParts(c);
    c.restore();
    if (a.phase === 'count') text(c, String(Math.max(1, Math.ceil((a.count / COUNT) * 3))), this.w / 2, this.h * 0.55, 96, C.ochre);
    else if (a.phase === 'go' && this.banner && this.banner.age < 0.7) text(c, t('GO!', 'קדימה!'), this.w / 2, this.h * 0.55, 80, C.teal);
    if (end) text(c, a.won ? t('Rosie wins!', 'רוזי ניצחה!') : t('So close!', 'כמעט!'), this.w / 2, this.h * 0.55, 48, a.won ? C.teal : C.terra);
  }
}
