/**
 * Slugs on screen: menus, camera, touch aiming, the fight and its effects. Everything is drawn on one canvas and
 * always wide: on an upright phone index.tsx turns it a quarter turn. The rules live in sim.ts; this file only shows and steers them.
 */
import { extra, isClean } from '../../shared/extras';
import { isHebrew, t } from '../../shared/kidsMode';
import { isTestCopy } from '../../shared/testCopy';
import { load, save } from '../../shared/storage';
import { openSocialPost } from '../../shared/socialPost';
import type { SoloPlayControls } from '../../shared/PlayLimitGate';
import { renderStatic } from '../../map/art';
import { ROOM_BOXES, TILE } from '../../map/layout';
import { drawCrate, drawLettuce, drawMine, drawSlug, drawTurtle, drawWeapon, NAMES, paw, TEAMS, WEAPON_NAME, WEAPON_TIP, type Mood } from './actors';
import { Planner, type Skill } from './ai';
import { Sfx } from './audio';
import { Sender, Watch, type SlugsTable, type TurnRecord } from './online';
import { MAPS, type Liquid, type MapId } from './maps';
import { INK, PAD, PAD_TOP, TS, paintTerrain, paintWall, punch, rr, smear, type Ctx } from './scenery';
import { DT, H, MAX_SPEED, Match, R, SLIME, START_HP, ROCKET_FUEL, STEERS, TURN_TIME, TURTLE_NEAR, TURTLE_WARN, USE, W, WEAPONS, flyProj, heading, heave, muzzle, solid, type Ev, type ProjKind, type Setup, type Slug, type State, type WeaponId } from './sim';

export const FONT = "Fredoka, Rubik, 'Trebuchet MS', system-ui, sans-serif";
const PAPER = '#fbf6e6';
const RTL = isHebrew();
/** Only lines with Hebrew in them run right to left: a bare "-42" would come out as "42-". */
const flow = (s: string): CanvasDirection => (RTL && /[\u05d0-\u05ea]/.test(s) ? 'rtl' : 'ltr');
const P2 = Math.PI * 2;
type Screen = 'title' | 'setup' | 'help' | 'play';
type Mode = 'solo' | 'pass' | 'online';

interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; r: number; col: string; kind: 'dot' | 'puff' | 'bubble' | 'ring' | 'splat' | 'star' }
interface Pop { x: number; y: number; text: string; col: string; life: number }
interface Say { id: number; text: string; life: number }
interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Ghost { x: number; y: number; team: number; life: number }

const LINES = {
  hurt: [t('Oy!', 'אוי!'), t('My good slime!', 'הריר הטוב שלי!'), t('Rude.', 'איזו חוצפה.'), t('I felt that.', 'את זה הרגשתי.'), t('Not the face!', 'רק לא בפרצוף!')],
  salt: [t('SALT! SALT!', 'מלח! מלח!'), t('It burns!', 'זה שורף!'), t('Who brought salt?!', 'מי הביא מלח?!')],
  miss: [t('I meant to do that.', 'זה היה בכוונה.'), t('Warning shot.', 'יריית אזהרה.'), t('The breeze did it.', 'הרוח אשמה.'), t('Nobody saw that.', 'אף אחד לא ראה את זה.')],
  self: [t('That was mine.', 'אופס, זה היה שלי.'), t('Bad plan.', 'תוכנית לא משהו.')],
  last: [t('Tell my lettuce I loved her', 'תגידו לחסה שלי שאהבתי אותה'), t('So... dry...', 'כל כך... יבש...'), t('Bury me somewhere damp', 'תקברו אותי במקום לח'), t('I had two days to retirement', 'נשארו לי יומיים לפנסיה')],
  paw: [t('Good girl?', 'ילדה טובה?'), t('WHO LET THE DOG IN', 'מי הכניס לפה את הכלבה')],
  turtle: [t('That was a TURTLE?', 'רגע, זה היה צב?'), t('It looked so sweet.', 'הוא נראה כל כך חמוד.'), t('Who leaves a turtle there?', 'מי משאיר פה צב?')],
  parcel: [t('Mine!', 'שלי!'), t('Ooh, a parcel!', 'יש, חבילה!'), t('I ordered this.', 'אני הזמנתי את זה.')],
  up: [t('My turn.', 'התור שלי.'), t('Let me at them.', 'תחזיקו אותי!'), t('Slowly, slowly.', 'לאט לאט.'), t('Watch this.', 'תראו ותלמדו.')],
};
const LIQ: Record<Liquid, { top: string; deep: string; foam: string; rise: string }> = {
  suds: { top: 'rgba(150,212,226,0.86)', deep: 'rgba(70,146,178,0.95)', foam: '#ffffff', rise: t('The shower is still running! Water going up.', 'המקלחת עוד פתוחה! המים עולים.') },
  dishwater: { top: 'rgba(176,206,170,0.88)', deep: 'rgba(108,146,120,0.96)', foam: '#f4fbe8', rise: t('The sink is blocked! Dishwater going up.', 'הכיור סתום! המים עולים.') },
  lava: { top: 'rgba(255,146,50,0.94)', deep: 'rgba(206,52,26,0.97)', foam: '#ffe27a', rise: t('The floor is MORE lava now.', 'עכשיו הרצפה עוד יותר לבה.') },
  pond: { top: 'rgba(120,170,140,0.86)', deep: 'rgba(44,96,92,0.96)', foam: '#d8efc4', rise: t('Someone left the hose on! Pond going up.', 'מישהו השאיר את הצינור פתוח! הבריכה עולה.') },
};
const BLAST_COL: Record<string, string[]> = {
  lemon: ['#ffe14a', '#fff6a8', '#f2b632'], soap: ['#ffffff', '#fbc8da', '#bfe6f2'], tabasco: ['#ff5a2a', '#ffb03a', '#c03030'], drop: ['#ff7a2a', '#ffd84a'],
  roomba: ['#8a8a96', '#ffb03a', '#4a4a55'], paw: ['#f4f2ee', '#d8cdb8', '#a4a4a4'], pop: ['#8fcc58', '#c4e890', '#58a038'],
  rocket: ['#ffb03a', '#9a7ad6', '#e8453e'], melon: ['#e8453e', '#ff8a7a', '#58a038', '#2b1d16'], sock: ['#d8cf9a', '#a8b060', '#fbf6e6'], crate: ['#d2a066', '#f0dcae', '#ffb03a'], turtle: ['#ffb03a', '#a9c456', '#7a5a2c', '#e3cf8a'],
};

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Game {
  c: Ctx;
  vw = 390; vh = 780; dpr = 1;
  time = 0;
  screen: Screen = 'title';
  mode: Mode = load<Mode>('slugs', 'mode', 'solo');
  map: MapId = load<MapId>('slugs', 'map', 'bathroom');
  skill: Skill = load<Skill>('slugs', 'skill', 1);
  nTeams = load<number>('slugs', 'teams', 2);
  m: Match | null = null;
  sfx = new Sfx();
  /** Fixed seed for tests. */
  seed: number | null = null;

  private wall: HTMLCanvasElement | null = null;
  private terrain: HTMLCanvasElement | null = null;
  private painted: MapId | null = null;
  private plan: HTMLCanvasElement | null = null;
  private hits: Hit[] = [];
  private acc = 0;
  cam = { x: W / 2, y: H / 2, z: 0.5 };
  private free = 0; // seconds the player's own camera position is kept
  private wide = false;
  private shake = 0;
  private bits: Bit[] = [];
  private pops: Pop[] = [];
  private says: Say[] = [];
  private ghosts: Ghost[] = [];
  private banner = { text: '', sub: '', life: 0, team: -1 };
  private bot: Planner | null = null;
  private botWalk = 0;
  private botWait = 0;
  private botAim: { ang: number; pow: number } | null = null;
  private tray = false;
  private quit = false;
  private spot: { x: number; y: number } | null = null;
  private aim: { ang: number; pow: number } | null = null;
  private lastAng = new Map<number, { ang: number; pow: number }>();
  private keys = new Set<string>();
  private charge = -1;
  private turtle = { x: 0, t: -1 };
  private pressed = new Map<number, { id: string; x: number; y: number; sx: number; sy: number; moved: boolean }>();
  private pinch: { d: number; z: number } | null = null;
  private shown = new Map<number, number>(); // health shown, catching up with the real one
  private dealt = 0;
  private overT = 0;
  taught = load<number>('slugs', 'taught', 0);
  /** Set when this is a game against someone on another device. */
  private net: SlugsTable | null = null;
  private sender = new Sender();
  /** The other player's turn, while it is being shown or waited for. */
  private watch: Watch | null = null;
  private unlisten: (() => void) | null = null;
  private beat = 0;
  /** Leaves an online game. */
  onLeave: () => void = () => {};
  /** Another round of an online game, with the same friend. */
  onAgain: () => void = () => {};

  constructor(private cv: HTMLCanvasElement, private solo?: SoloPlayControls) { this.c = cv.getContext('2d')!; }

  resize(w: number, h: number, dpr: number) {
    this.vw = Math.max(200, w); this.vh = Math.max(200, h); this.dpr = dpr;
    this.cv.width = Math.round(this.vw * dpr); this.cv.height = Math.round(this.vh * dpr);
  }
  /** UI scale: bigger on tablets and desktops. */
  get u() { return clamp(Math.min(this.vw, this.vh) / 390, 0.82, 1.5); }
  private area() { return { w: this.vw, h: this.vh }; }

  // ---------------------------------------------------------------- flow

  private paint(id: MapId) {
    if (this.painted === id && !this.m) return;
    const map = MAPS.find((q) => q.id === id)!;
    if (this.painted !== id) this.wall = paintWall(map);
    this.terrain = paintTerrain(map);
    this.painted = id;
  }
  start() {
    if (this.solo && !this.solo.start(this.mode === 'solo', () => !!this.m && this.m.phase !== 'over' && !this.quit)) return;
    save('slugs', 'mode', this.mode); save('slugs', 'map', this.map); save('slugs', 'skill', this.skill); save('slugs', 'teams', this.nTeams);
    const teams = this.mode === 'solo' ? [{ cpu: false }, { cpu: true }] : Array.from({ length: this.nTeams }, () => ({ cpu: false }));
    this.begin({ map: this.map, seed: this.seed ?? Math.floor(Math.random() * 1e9), teams, perTeam: teams.length > 2 ? 2 : 3, hotseat: this.mode === 'pass' });
  }
  private begin(setup: Setup) {
    this.painted = this.painted === this.map ? this.painted : null;
    this.m = null;
    const map = MAPS.find((q) => q.id === this.map)!;
    if (this.painted !== this.map) this.wall = paintWall(map);
    this.terrain = paintTerrain(map);
    this.painted = this.map;
    this.m = new Match(setup);
    this.shown.clear(); this.lastAng.clear();
    for (const s of this.m.slugs) this.shown.set(s.id, s.hp);
    this.bits = []; this.pops = []; this.says = []; this.ghosts = [];
    this.bot = null; this.aim = null; this.spot = null; this.tray = false; this.quit = false; this.wide = false; this.overT = 0; this.acc = 0;
    const a = this.area();
    this.cam = { x: W / 2, y: H / 2, z: Math.min(a.w / (W + 60), a.h / 700) };
    this.free = 1.3;
    this.screen = 'play';
  }
  // ---------------------------------------------------------------- against another device

  /** Opens a game from the online table, showing the other player's latest turn first if there is one. */
  join(net: SlugsTable) {
    this.net = net; this.mode = 'online';
    this.map = MAPS.find((q) => q.id === net.options.map)?.id ?? 'bathroom';
    this.begin({ map: this.map, seed: net.seed, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false, clock: net.live });
    const { state, last } = net.start;
    if (last && last.seat !== net.seat) {
      if (last.before) this.restore(last.before);
      this.watch = new Watch(); this.watch.finish(last);
    } else {
      if (state) this.restore(state);
      this.nextWatch();
    }
    this.unlisten = net.listen({
      acts: (a) => { this.watch?.add(a); },
      turn: (r) => { if (r.seat === net.seat) return; if (this.watch) this.watch.finish(r); else this.settle(r); },
    });
  }
  /** Whose go it is decides whether this device plays or watches. */
  private nextWatch() {
    const m = this.m!;
    this.watch = m.phase !== 'over' && m.team !== this.net!.seat ? new Watch() : null;
    this.sender = new Sender(); this.beat = 0;
  }
  /** Puts the other device's match in place of this one, redrawing the room only if the ground differs. */
  private restore(q: State): boolean {
    const m = this.m!, was = JSON.stringify(m.holes);
    if (!m.load(q)) { console.error('Slugs: could not read the saved match'); return false; }
    if (JSON.stringify(m.holes) !== was) { this.terrain = paintTerrain(m.map); for (const [x, y, r, k] of m.holes) this.scar(x, y, r, k); }
    this.aim = null; this.spot = null;
    return true;
  }
  /** One tick of an online game. False when there is nothing to play yet. */
  private netTick(): boolean {
    const m = this.m!, net = this.net!, w = this.watch;
    if (w) {
      let n = 1;
      // time the other player spent thinking goes by quickly, and a live game catches up when it has fallen behind
      if (w.final && m.phase === 'aim') { const i = w.idle(m); if (i > 50) n = Math.min(40, i - 45); } else if (!w.final && w.upto - m.turnTick > 60) n = 2;
      while (n-- > 0 && !m.history.length) {
        const r = w.tick(m);
        if (r === 'wait') return false;
        if (r === 'done') break;
        this.consume(m.events); m.events.length = 0;
      }
      if (m.history.length || (w.final && m.turnTick >= w.upto)) {
        // through: the state that came with the turn settles any difference
        if (!w.final) return false;
        this.settle(w.final);
        return true;
      }
      this.hintAim(w);
      return true;
    }
    this.control();
    m.step();
    this.consume(m.events); m.events.length = 0;
    const log = m.history[0];
    if (log) {
      const state = m.save(), over = m.phase === 'over' ? { winner: m.winner as 0 | 1 | -1 } : undefined;
      m.history = [];
      net.endTurn({ acts: [...log.acts, { n: log.ticks, a: 'z' }], state, ...(over ? { over } : {}) });
      this.nextWatch();
    } else if (net.live && ++this.beat % 12 === 0 && m.phase !== 'over') net.stream(this.sender.next(m));
    return true;
  }
  private settle(r: TurnRecord) { this.watch = null; this.restore(r.state); this.nextWatch(); }
  /** Shows the other player's aim swinging round just before the shot, when it is known ahead of time. */
  private hintAim(w: Watch) {
    const m = this.m!, f = w.shot;
    if (!f || m.phase !== 'aim') { this.aim = null; this.spot = null; return; }
    const left = f.n - m.turnTick;
    if (left > 45 || left < 0) return;
    if (m.weapon !== f.w) m.select(f.w);
    if (f.x !== undefined) this.spot = { x: f.x, y: f.y! }; else if (USE[f.w] !== 'press') this.aim = { ang: f.ang, pow: f.pow * (1 - left / 60) };
  }
  private get waiting() { const w = this.watch; return !!w && !w.final && (!this.net!.live || !w.upto); }
  private teamName(i: number) { const n = this.net?.names[i as 0 | 1] || TEAMS[i].name; return n.length > 20 ? `${n.slice(0, 19)}…` : n; }

  /** Back button: true when it was used inside the game. */
  back(): boolean {
    if (this.net) return false; // the online page asks before leaving
    if (this.screen === 'play' && this.m && this.m.phase !== 'over' && !this.quit) { this.quit = true; return true; }
    if (this.screen === 'play' || this.screen === 'setup' || this.screen === 'help') { this.solo?.abandon(); this.quit = false; this.m = null; this.screen = 'title'; this.sfx.motor(null); return true; }
    return false;
  }

  frame(dt: number) {
    dt = Math.min(0.05, dt);
    this.time += dt;
    if (this.screen === 'play' && this.m) this.update(dt);
    this.draw();
  }

  private update(dt: number) {
    const m = this.m!;
    if (!this.quit) {
      this.acc += dt;
      while (this.acc >= DT) {
        this.acc -= DT;
        if (this.net && m.phase !== 'over') { if (!this.netTick()) this.acc = 0; continue; }
        this.control();
        m.step();
        this.consume(m.events);
        m.events.length = 0;
      }
    }
    this.sfx.motor(this.quit ? null : m.roomba ? 'vac' : m.rocket && m.rocket.fuse > 0 ? 'rocket' : null);
    if (m.phase === 'over') this.overT += dt;
    for (const s of m.slugs) { const v = this.shown.get(s.id) ?? s.hp; this.shown.set(s.id, Math.abs(v - s.hp) < 0.5 ? s.hp : ease(v, s.hp, 5, dt)); }
    // effects
    for (const b of this.bits) {
      b.life -= dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'puff' || b.kind === 'bubble') { b.vx *= 1 - 2.4 * dt; b.vy *= 1 - 2.4 * dt; }
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    if (this.bits.length > 420) this.bits.splice(0, this.bits.length - 420);
    for (const p of this.pops) { p.life -= dt; p.y -= 34 * dt; }
    this.pops = this.pops.filter((p) => p.life > 0);
    for (const s of this.says) s.life -= dt;
    this.says = this.says.filter((s) => s.life > 0);
    for (const g of this.ghosts) { g.life -= dt; g.y -= 40 * dt; }
    this.ghosts = this.ghosts.filter((g) => g.life > 0);
    this.banner.life -= dt;
    this.shake = Math.max(0, this.shake - dt * 2.6);
    if (this.turtle.t >= 0) { this.turtle.t += dt; if (this.turtle.t > 1.9) this.turtle.t = -1; }
    this.camera(dt);
  }

  // ---------------------------------------------------------------- steering

  private human() { const m = this.m!; return this.net ? !this.watch && m.team === this.net.seat && m.phase !== 'over' : !m.cpu; }

  private control() {
    const m = this.m!;
    if (m.phase === 'over' || m.phase === 'pass') return;
    if (!this.human()) { if (!this.net) this.think(); return; }
    if (m.rocket) { this.fly(); return; }
    let dir: -1 | 0 | 1 = 0;
    for (const p of this.pressed.values()) { if (p.id === 'left') dir = -1; if (p.id === 'right') dir = 1; }
    if (this.keys.has('ArrowLeft') || this.keys.has('a')) dir = -1;
    if (this.keys.has('ArrowRight') || this.keys.has('d')) dir = 1;
    if (dir && m.canMove) { if (m.slug.stuck && m.slime > 0) this.sfx.squish(); m.move(dir); this.free = 0; this.wide = false; }
    // keyboard aiming
    if (m.phase === 'aim' && USE[m.weapon] !== 'place') {
      const up = this.keys.has('ArrowUp') || this.keys.has('w'), dn = this.keys.has('ArrowDown') || this.keys.has('s');
      if (up || dn || this.charge >= 0) {
        const a = this.kbAim();
        const right = Math.cos(a.ang) >= 0;
        if (up) a.ang += right ? -0.022 : 0.022;
        if (dn) a.ang += right ? 0.022 : -0.022;
        if (this.charge >= 0) { this.charge = Math.min(1, this.charge + DT / 1.3); a.pow = this.charge; if (this.charge >= 1) this.release(); }
      }
    }
  }
  /** Steers the rocket: it turns towards a finger held anywhere on the screen, or with the arrow keys. */
  private fly() {
    const m = this.m!, p = m.rocket!;
    const left = this.keys.has('ArrowLeft') || this.keys.has('a'), right = this.keys.has('ArrowRight') || this.keys.has('d');
    if (left || right) { m.steer((heading(Math.cos(p.ang), Math.sin(p.ang)) + (left ? -6 : 6) + STEERS) % STEERS); return; }
    const f = [...this.pressed.values()].find((q) => q.id === 'steer');
    if (!f) { m.steer(-1); return; }
    const [sx, sy] = this.toScreen(p.x, p.y), dx = f.x - sx, dy = f.y - sy;
    if (Math.hypot(dx, dy) > 22 * this.u) m.steer(heading(dx, dy));
  }
  private kbAim() {
    if (!this.aim) { const l = this.lastAng.get(this.m!.cur); this.aim = { ang: l?.ang ?? (this.m!.slug.face > 0 ? -0.7 : -Math.PI + 0.7), pow: 0.5 }; }
    return this.aim;
  }
  private release() {
    const a = this.aim;
    this.charge = -1;
    if (a) this.shoot(a.ang, a.pow);
  }
  private shoot(ang: number, pow: number, at?: { x: number; y: number }) {
    const m = this.m!;
    if (m.fire(ang, pow, at)) {
      if (USE[m.weapon] === 'throw') this.lastAng.set(m.cur, { ang, pow });
      this.taught++; save('slugs', 'taught', this.taught);
      this.dealt = 0;
    }
    this.aim = null; this.spot = null; this.tray = false; this.wide = false; this.free = 0;
  }

  private think() {
    const m = this.m!;
    if (m.rocket) this.bot?.drive();
    if (m.phase !== 'aim' || m.fired) return;
    if (!this.bot) { this.bot = new Planner(m, this.skill); this.botWalk = 0; this.botWait = 1.1; this.botAim = null; }
    // a computer turn takes a few seconds; if this one is going nowhere, throw something or give the turn up
    if (m.phaseT > 14) { m.weapon = 'lemon'; const b = this.bot.best; this.shoot(b.at ? -1.2 : b.ang, b.at ? 0.5 : b.pow); if (!m.fired) m.skip(); return; }
    if (!this.bot.done) { this.bot.work(2); this.botWait -= DT; return; }
    this.botWait -= DT;
    if (this.botWait > 0) return;
    const b = this.bot.best;
    if (this.botWalk < b.steps && m.slime > 0) { m.move(b.dir); this.botWalk++; this.sfx.squish(); if (this.botWalk >= b.steps) this.botWait = 0.3; return; }
    if (m.weapon !== b.weapon) { m.select(b.weapon); this.sfx.click(); this.botWait = 0.5; return; }
    if (b.at) { if (!this.spot) { this.spot = { ...b.at }; this.botWait = 0.9; return; } this.shoot(0, 1, b.at); return; }
    // swing the aim round where everyone can see it
    if (!this.botAim) { this.botAim = { ang: m.slug.face > 0 ? -0.6 : -Math.PI + 0.6, pow: 0.1 }; }
    const a = this.botAim, da = Math.atan2(Math.sin(b.ang - a.ang), Math.cos(b.ang - a.ang));
    a.ang += clamp(da, -0.05, 0.05); a.pow += clamp(b.pow - a.pow, -0.016, 0.016);
    this.aim = a;
    if (Math.abs(da) < 0.002 && Math.abs(b.pow - a.pow) < 0.002) { this.shoot(b.ang, b.pow); if (!m.fired) { m.weapon = 'lemon'; this.shoot(-1.2, 0.5); } }
  }

  // ---------------------------------------------------------------- events from the rules

  private say(id: number, text: string) { this.says = this.says.filter((s) => s.id !== id); if (this.says.length < 3) this.says.push({ id, text, life: 2.1 }); }
  private burst(x: number, y: number, n: number, cols: string[], sp: number, kind: Bit['kind'] = 'dot', g = 500) {
    for (let i = 0; i < n; i++) { const a = Math.random() * P2, v = sp * (0.3 + Math.random() * 0.7), l = 0.4 + Math.random() * 0.6; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, g, life: l, max: l, r: 2 + Math.random() * 4, col: pick(cols), kind }); }
  }

  private scar(x: number, y: number, r: number, k: string) { punch(this.terrain!, x, y, r, k === 'soap' ? '#6d8f9a' : '#2b1d16'); }
  private consume(evs: Ev[]) {
    const m = this.m!;
    for (const e of evs) switch (e.e) {
      case 'turn': {
        const s = m.slugs[e.slug], cpu = m.teams[e.team].cpu;
        this.bot = null; this.aim = null; this.spot = null; this.tray = false; this.charge = -1; this.free = m.turn === 0 ? this.free : 0;
        this.banner = { text: NAMES[s.name], sub: cpu ? t('computer', 'מחשב') : this.mode === 'solo' || (this.net && e.team === this.net.seat) ? t('your slug', 'החשופית שלכם') : this.teamName(e.team), life: 2.2, team: e.team };
        if (m.crates.some((q) => q.age === 0)) this.banner.sub += ` · ${t('special delivery!', 'משלוח מיוחד!')}`;
        if (Math.random() < 0.5) this.say(s.id, pick(LINES.up));
        this.sfx.turn();
        break;
      }
      case 'fire':
        if (this.watch) { this.aim = null; this.spot = null; }
        if (e.w === 'salt') this.sfx.salt(); else if (e.w === 'dryer') this.sfx.dryer(); else if (e.w === 'paw') this.sfx.clip('bark'); else if (e.w === 'socks') this.sfx.clip('squeak'); else if (e.w === 'drain') this.sfx.gulp(); else this.sfx.toss(0.6);
        if (e.w === 'dryer') for (let i = 0; i < 46; i++) { const a = e.ang + (Math.random() - 0.5) * 0.8, v = 300 + Math.random() * 400; this.bits.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0.5, max: 0.5, r: 3 + Math.random() * 5, col: 'rgba(255,255,255,0.8)', kind: 'puff' }); }
        break;
      case 'boom': {
        this.scar(e.x, e.y, e.r, e.k);
        const cols = BLAST_COL[e.k] ?? BLAST_COL.lemon;
        this.bits.push({ x: e.x, y: e.y, vx: 0, vy: 0, g: 0, life: 0.32, max: 0.32, r: e.r * 1.25, col: cols[0], kind: 'ring' });
        this.burst(e.x, e.y, Math.round(e.r * 0.5), cols, e.r * 6);
        this.burst(e.x, e.y, Math.round(e.r * 0.16), e.k === 'soap' ? ['rgba(255,255,255,0.8)'] : ['rgba(245,238,220,0.85)', 'rgba(200,190,170,0.75)'], e.r * 2.4, e.k === 'soap' ? 'bubble' : 'puff', -40);
        this.shake = Math.min(1, this.shake + e.r / 90);
        this.sfx.boom(e.r);
        if (e.k === 'paw') this.sfx.clip('bark', 0);
        break;
      }
      case 'hit': {
        const s = m.slugs[e.id];
        const last = this.pops.find((p) => p.life > 0.75 && Math.abs(p.x - e.x) < 30 && Math.abs(p.y - (e.y - 44)) < 40 && /^-\d+$/.test(p.text));
        if (last) { last.text = String(Number(last.text) - e.dmg); last.life = 1.2; } else this.pops.push({ x: e.x, y: e.y - 44, text: String(-e.dmg), col: '#ff5a4a', life: 1.2 });
        this.burst(e.x, e.y, 5, [TEAMS[s.team].body, TEAMS[s.team].belly], 160);
        this.dealt += e.dmg;
        this.sfx.clip('slug', 0.7, 0.92 + Math.random() * 0.2);
        if (Math.random() < 0.7) this.say(s.id, pick(e.k === 'salt' ? LINES.salt : e.k === 'turtle' ? LINES.turtle : e.k === 'paw' ? LINES.paw : s.id === m.cur && m.phase === 'shot' ? LINES.self : LINES.hurt));
        break;
      }
      case 'bounce': if (e.k === 'soap') { this.sfx.boing(0.8); this.bits.push({ x: e.x, y: e.y, vx: 0, vy: -20, g: -30, life: 0.8, max: 0.8, r: 5, col: 'rgba(255,255,255,0.8)', kind: 'bubble' }); } else if (e.k === 'slug') this.sfx.boing(1); else if (e.k === 'turtle') this.sfx.stick(); break;
      case 'splash': {
        this.sfx.splash(e.big);
        const q = LIQ[m.map.liquid];
        for (let i = 0; i < (e.big ? 34 : 12); i++) { const v = 120 + Math.random() * (e.big ? 420 : 200); this.bits.push({ x: e.x + (Math.random() - 0.5) * 24, y: e.y, vx: (Math.random() - 0.5) * 180, vy: -v, g: 760, life: 0.9, max: 0.9, r: 3 + Math.random() * 4, col: Math.random() < 0.5 ? q.foam : q.top, kind: 'dot' }); }
        if (e.slug >= 0) { const s = m.slugs[e.slug]; this.pops.push({ x: e.x, y: e.y - 40, text: m.map.liquid === 'lava' ? t('SIZZLE', 'פססס') : t('PLOP', 'פלופ'), col: '#ffffff', life: 1.6 }); this.ghosts.push({ x: e.x, y: e.y - 20, team: s.team, life: 2.4 }); if (m.map.liquid === 'pond') this.turtle = { x: e.x, t: 0 }; }
        break;
      }
      case 'slime': smear(this.terrain!, e.x, e.y, TEAMS[e.team].belly); break;
      case 'die': { const s = m.slugs[e.id]; this.ghosts.push({ x: e.x, y: e.y - 20, team: s.team, life: 2.6 }); if (!this.sfx.clip('fart', 0)) this.sfx.boing(); break; }
      case 'hop': this.sfx.hop(); break;
      case 'stick': this.sfx.stick(); this.burst(e.x, e.y, 4, ['rgba(210,235,200,0.9)'], 80); break;
      case 'eat': this.sfx.yum(); this.pops.push({ x: e.x, y: e.y - 44, text: '+25', col: '#8fe06a', life: 1.4 }); break;
      case 'teleport': this.burst(e.x0, e.y0, 16, ['#bfe6f2', '#ffffff'], 160, 'bubble', -40); this.burst(e.x, e.y, 16, ['#bfe6f2', '#ffffff'], 160, 'bubble', -40); break;
      case 'rise': this.banner = { text: t('Uh oh', 'אוי ואבוי'), sub: LIQ[m.map.liquid].rise, life: 2.6, team: -1 }; this.sfx.splash(true); break;
      case 'leaf': this.pops.push({ x: this.cam.x, y: this.cam.y - 120, text: t('Lettuce!', 'חסה!'), col: '#c4e890', life: 1.4 }); break;
      case 'crate': this.sfx.bell(); break;
      case 'tuck': this.sfx.stick(); this.burst(e.x, e.y + 8, 5, ['rgba(240,230,200,0.85)'], 60, 'puff', -20); break;
      case 'wake': this.sfx.wake(); this.pops.push({ x: e.x, y: e.y - 34, text: '!', col: '#ff5a4a', life: 0.9 }); break;
      case 'swim': this.sfx.splash(false); this.burst(e.x, e.y, 9, [LIQ[m.map.liquid].foam], 170); this.pops.push({ x: e.x, y: e.y - 34, text: t('Off for a swim', 'הלך לשחות'), col: '#d8f0a0', life: 1.6 }); break;
      case 'open': {
        this.sfx.clip('pop', 0); this.sfx.yum();
        this.burst(e.x, e.y, 14, ['#d2a066', '#f0dcae', '#ffe14a'], 200);
        this.pops.push({ x: e.x, y: e.y - 56, text: `${WEAPON_NAME[e.w]}${e.n > 1 ? ` \u200e×${e.n}` : ''}`, col: '#ffe14a', life: 2.2 });
        this.say(e.id, pick(LINES.parcel));
        break;
      }
      case 'timeout': this.pops.push({ x: m.slug.x, y: m.slug.y - 50, text: t('Too slow!', 'לאט מדי!'), col: '#ffffff', life: 1.6 }); this.aim = null; this.charge = -1; break;
      case 'over': {
        this.sfx.motor(null);
        const won = m.winner >= 0 && (this.net ? m.winner === this.net.seat : !m.teams[m.winner].cpu);
        if (won) this.sfx.clip('win', 0); else this.sfx.clip('bark', 0);
        if (!this.net) {
          const st = load('slugs', 'stats', { played: 0, won: 0 });
          save('slugs', 'stats', { played: st.played + 1, won: st.won + (this.mode === 'solo' && won ? 1 : 0) });
          // The result card appears after 1.4 s; give it a beat, and the share button a tap, before asking.
          if (this.mode === 'solo') this.solo?.finish(won ? 3200 : 2300);
        }
        break;
      }
    }
    if (m.phase === 'settle' && m.phaseT < DT * 1.5 && m.fired && this.dealt === 0 && !['drain', 'turtle'].includes(m.weapon) && m.slug.alive && Math.random() < 0.6) this.say(m.slug.id, pick(LINES.miss));
    if (m.phase === 'dying' && m.phaseT < DT * 1.5) this.say(m.slug.id, pick(LINES.last));
  }

  // ---------------------------------------------------------------- camera

  private restZoom() { const a = this.area(); return clamp(Math.min(a.w / 1250, a.h / 560), 0.5, 1.3); }
  private minZoom() { const a = this.area(); return Math.min(a.w / (W + 40), a.h / (H + 20)); }

  private camera(dt: number) {
    const m = this.m!, a = this.area();
    const dragging = [...this.pressed.values()].some((p) => p.id === 'pan') || this.pinch;
    if (dragging) this.free = 2.6;
    this.free -= dt;
    let x = m.slug.x, y = m.slug.y - 40, z = this.restZoom(), k = 4;
    const lead = m.projs.length ? m.projs.reduce((p, q) => (q.k === 'grain' ? p : !p || p.k === 'grain' || q.id < p.id ? q : p), m.projs[0]) : null;
    if (m.phase === 'over') { const w = m.slugs.find((s) => s.team === m.winner && s.alive); if (w) { x = w.x; y = w.y - 20; z *= 1.25; } }
    else if (lead?.k === 'rocket') { x = lead.x + lead.vx * 0.3; y = clamp(lead.y + lead.vy * 0.25, -120, H); k = 5; z = Math.max(this.minZoom(), z * 0.72); }
    else if (lead) { x = lead.x + lead.vx * 0.12; y = clamp(lead.y, -160, H) + clamp(lead.vy * 0.06, -60, 60); k = 7; z *= lead.k === 'paw' ? 0.92 : 0.95; if (lead.k === 'paw') y = clamp(lead.y + 200, 200, 600); }
    else if (m.phase !== 'aim' && m.turtles.some((q) => q.t >= 0)) { const q = m.turtles.find((o) => o.t >= 0)!; x = q.x; y = q.y - 20; k = 6; }
    else if (m.phase === 'shot' || m.phase === 'settle') { const f = m.slugs.find((s) => s.alive && !s.stuck) ?? m.slugs.filter((s) => s.hurt < 1.6).sort((p, q) => p.hurt - q.hurt)[0]; if (f) { x = f.x; y = f.y - 20; k = 5; } else if (m.phase === 'settle') { x = this.cam.x; y = this.cam.y; } }
    // a glance at a parcel as it comes in
    else if (m.phase === 'aim' && !this.aim && m.phaseT < 1.7 && m.slime === SLIME && m.crates.some((q) => q.age < 1.7)) { const q = m.crates.find((o) => o.age < 1.7)!; x = q.x; y = q.y + 120; k = 6; z *= 0.85; }
    else if (this.aim) { const q = this.aim.pow * a.w * 0.24 / this.cam.z; x += Math.cos(this.aim.ang) * q; y += Math.sin(this.aim.ang) * q * 0.7; z *= 1 - this.aim.pow * 0.12; }
    if (this.wide && !lead) { x = W / 2; y = H / 2; z = this.minZoom(); }
    if (this.free <= 0 || lead) { this.cam.x = ease(this.cam.x, x, k, dt); this.cam.y = ease(this.cam.y, y, k, dt); this.cam.z = ease(this.cam.z, z, 3, dt); }
    this.clampCam();
  }
  private clampCam() {
    const a = this.area(), c = this.cam;
    c.z = clamp(c.z, Math.min(this.minZoom(), this.restZoom()), 2.4);
    const hw = a.w / 2 / c.z, hh = a.h / 2 / c.z, side = 170, floor = H + 14 + (44 * this.u) / c.z;
    c.x = hw * 2 > W + side * 2 ? W / 2 : clamp(c.x, hw - side, W + side - hw);
    c.y = Math.min(c.y, floor - hh);
    if (floor - hh * 2 > -260) c.y = Math.max(c.y, hh - 260);
  }
  private toScreen(x: number, y: number): [number, number] { const a = this.area(); return [a.w / 2 + (x - this.cam.x) * this.cam.z, a.h / 2 + (y - this.cam.y) * this.cam.z]; }
  private toWorld(x: number, y: number): [number, number] { const a = this.area(); return [this.cam.x + (x - a.w / 2) / this.cam.z, this.cam.y + (y - a.h / 2) / this.cam.z]; }

  // ---------------------------------------------------------------- touch and keys

  private hitAt(x: number, y: number) { for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h) return h.id; } return ''; }

  down(pid: number, x: number, y: number) {
    this.sfx.unlock();
    let id = this.hitAt(x, y);
    const m = this.m;
    if (this.screen === 'play' && m && !id) {
      if (m.phase === 'pass') { m.ready(); this.sfx.click(); return; }
      const [sx, sy] = this.toScreen(m.slug.x, m.slug.y);
      const near = Math.hypot(x - sx, y - sy) < 92 * this.u;
      if (this.tray) { this.tray = false; id = 'none'; }
      else if (m.rocket && this.human()) id = 'steer';
      else if (m.phase === 'aim' && this.human() && USE[m.weapon] !== 'place' && USE[m.weapon] !== 'press' && near && m.slug.stuck && ![...this.pressed.values()].some((p) => p.id === 'aim')) id = 'aim';
      else id = 'pan';
    }
    this.pressed.set(pid, { id, x, y, sx: x, sy: y, moved: false });
    const pans = [...this.pressed.values()].filter((p) => p.id === 'pan' || p.id === 'aim');
    if (pans.length === 2) { this.pinch = { d: Math.hypot(pans[0].x - pans[1].x, pans[0].y - pans[1].y), z: this.cam.z }; for (const p of pans) { p.id = 'pan'; p.moved = true; } this.aim = null; }
    if (id === 'hop') m?.hop();
  }
  moveTo(pid: number, x: number, y: number) {
    const p = this.pressed.get(pid);
    if (!p) return;
    const dx = x - p.x, dy = y - p.y;
    p.x = x; p.y = y;
    if (Math.hypot(x - p.sx, y - p.sy) > 9) p.moved = true;
    if (this.pinch) {
      const q = [...this.pressed.values()].filter((o) => o.id === 'pan');
      if (q.length >= 2) { this.cam.z = this.pinch.z * Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) / Math.max(20, this.pinch.d); this.cam.x -= dx / 2 / this.cam.z; this.cam.y -= dy / 2 / this.cam.z; this.free = 2.6; this.wide = false; this.clampCam(); }
      return;
    }
    if (p.id === 'pan' && p.moved && this.screen === 'play') { this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.free = 2.6; this.wide = false; this.clampCam(); }
    if (p.id === 'aim' && this.m) {
      // pull back like a catapult: the shot leaves the other way
      const ax = p.sx - x, ay = p.sy - y, d = Math.hypot(ax, ay), dead = 16 * this.u;
      this.aim = d < dead ? null : { ang: Math.atan2(ay, ax), pow: clamp((d - dead) / (118 * this.u), 0.05, 1) };
      if (this.aim && Math.abs(ax) > 4) this.m.face(ax > 0 ? 1 : -1);
    }
  }
  up(pid: number, x: number, y: number, cancel = false) {
    this.sfx.unlock(); // on touch screens sound is only allowed once a finger lifts
    const p = this.pressed.get(pid);
    this.pressed.delete(pid);
    if (!p) return;
    if (this.pinch) { if ([...this.pressed.values()].filter((o) => o.id === 'pan').length < 2) this.pinch = null; return; }
    const m = this.m;
    if (p.id === 'aim') { const a = this.aim; this.aim = null; if (a && !cancel && m?.phase === 'aim') this.shoot(a.ang, a.pow); return; }
    if (cancel) return;
    if (p.id === 'pan') {
      if (p.moved || !m) return;
      if (m.roomba && this.human()) { m.detonate(); return; }
      if (m.phase === 'aim' && this.human() && USE[m.weapon] === 'place') { const [wx, wy] = this.toWorld(x, y); this.spot = { x: clamp(wx, 8, W - 8), y: wy }; this.sfx.click(); }
      return;
    }
    if (p.id && this.hitAt(x, y) === p.id) this.tap(p.id);
  }
  cancelAll() { this.pressed.clear(); this.pinch = null; this.aim = null; this.keys.clear(); this.charge = -1; }

  key(k: string, on: boolean): boolean {
    const name = k.length === 1 ? k.toLowerCase() : k;
    if (on) this.sfx.unlock();
    if (!on) {
      this.keys.delete(name);
      if (name === ' ' && this.charge >= 0) this.release();
      return false;
    }
    const m = this.m;
    if (this.screen !== 'play' || !m) { if (name === 'Enter' || name === ' ') { if (this.screen === 'title') this.tap(`mode-${this.mode}`); else if (this.screen === 'setup') this.tap('start'); else this.tap('home'); return true; } return false; }
    if (m.phase === 'pass' && (name === ' ' || name === 'Enter')) { m.ready(); return true; }
    if (m.phase === 'over' && name === 'Enter') { this.tap('again'); return true; }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(name)) { this.keys.add(name); return true; }
    if (name === ' ') {
      if ((m.roomba || m.rocket) && this.human()) m.detonate();
      else if (m.phase === 'aim' && this.human()) {
        if (USE[m.weapon] === 'press') this.shoot(0, 1);
        else if (USE[m.weapon] === 'place') this.tap('place');
        else if (USE[m.weapon] === 'point') { const a = this.kbAim(); this.shoot(a.ang, 1); }
        else if (this.charge < 0 && !this.keys.has(' ')) { this.kbAim(); this.charge = 0.08; }
      }
      this.keys.add(' ');
      return true;
    }
    if (name === 'Enter' || name === 'h') { if (this.human()) m.hop(); return true; }
    if (name === 'm') { this.tap('wide'); return true; }
    const nth = '1234567890-='.indexOf(name);
    if (name.length === 1 && nth >= 0 && WEAPONS[nth]) { this.tap(`w-${WEAPONS[nth]}`); return true; }
    return false;
  }

  tap(id: string) {
    if (this.solo?.blocked()) return;
    const m = this.m;
    this.sfx.click();
    if (id === 'mode-solo' || id === 'mode-pass') { this.mode = id === 'mode-solo' ? 'solo' : 'pass'; this.screen = 'setup'; }
    else if (id === 'online') window.location.hash = '#/online/slugs';
    else if (id === 'help') this.screen = 'help';
    else if (id === 'home' && this.net) this.onLeave();
    else if (id === 'again' && this.net) this.onAgain();
    else if (id === 'skip' && this.watch?.final) this.settle(this.watch.final);
    else if (id === 'social') openSocialPost();
    else if (id === 'home') { this.solo?.abandon(); this.m = null; this.quit = false; this.screen = 'title'; }
    else if (id === 'sound') this.sfx.toggle();
    else if (id.startsWith('map-')) this.map = id.slice(4) as MapId;
    else if (id.startsWith('skill-')) this.skill = Number(id.slice(6)) as Skill;
    else if (id.startsWith('teams-')) this.nTeams = Number(id.slice(6));
    else if (id === 'start' || id === 'again') this.start();
    else if (id === 'setup') { this.m = null; this.screen = 'setup'; }
    else if (id === 'stay') this.quit = false;
    else if (!m) return;
    else if (id === 'wide') { this.wide = !this.wide; this.free = 0; }
    else if (id === 'weapon') { if (m.phase === 'aim' && this.human()) this.tray = !this.tray; }
    else if (id.startsWith('w-')) { const w = id.slice(2) as WeaponId; if (m.phase === 'aim' && this.human() && m.ammo(w) > 0) { m.select(w); this.tray = false; this.spot = null; this.aim = null; } }
    else if (id === 'go') this.shoot(0, 1);
    else if (id === 'boom') m.detonate();
    else if (id === 'place' && this.spot) { if (m.canPlace(this.spot.x, this.spot.y)) this.shoot(0, 1, this.spot); }
  }

  // ---------------------------------------------------------------- drawing: shared bits

  private text(s: string, x: number, y: number, size: number, col = INK, align: CanvasTextAlign = 'center', weight = 700, outline = '') {
    const c = this.c;
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = align; c.textBaseline = 'middle'; c.direction = flow(s);
    if (outline) { c.strokeStyle = outline; c.lineWidth = Math.max(3, size * 0.24); c.lineJoin = 'round'; c.strokeText(s, x, y); }
    c.fillStyle = col;
    c.fillText(s, x, y);
  }
  /** One line, made smaller if it would be wider than `w`; people choose their own names. */
  private fitted(s: string, x: number, y: number, size: number, w: number, col = INK, outline = '') {
    this.c.font = `700 ${size}px ${FONT}`;
    this.text(s, x, y, Math.max(size * 0.6, Math.min(size, (size * w) / Math.max(1, this.c.measureText(s).width))), col, 'center', 700, outline);
  }
  /** Wrapped, centred or left text; returns the y below it. */
  private para(s: string, x: number, y: number, w: number, size: number, col = INK, align: CanvasTextAlign = 'center', weight = 600) {
    const c = this.c;
    c.font = `${weight} ${size}px ${FONT}`;
    let line = '';
    const out: string[] = [];
    for (const word of s.split(' ')) { const n = line ? `${line} ${word}` : word; if (c.measureText(n).width > w && line) { out.push(line); line = word; } else line = n; }
    out.push(line);
    for (const l of out) { this.text(l, x, y, size, col, align, weight); y += size * 1.28; }
    return y;
  }
  private button(id: string, x: number, y: number, w: number, h: number, fill: string, on = true) {
    const c = this.c, held = on && [...this.pressed.values()].some((p) => p.id === id);
    const r = Math.min(18 * this.u, h * 0.34), d = held ? 3 : 0;
    c.globalAlpha = on ? 1 : 0.5;
    rr(c, x, y + 4, w, h, r); c.fillStyle = INK; c.fill();
    rr(c, x, y + d, w, h, r); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)'; rr(c, x + 7, y + d + 4, w - 14, Math.min(6, h * 0.12), 3); c.fill();
    c.globalAlpha = 1;
    if (on) this.hits.push({ id, x: x - 4, y: y - 4, w: w + 8, h: h + 12 });
    return y + d;
  }
  private card(x: number, y: number, w: number, h: number, fill = PAPER) {
    const c = this.c;
    rr(c, x, y + 6, w, h, 20 * this.u); c.fillStyle = 'rgba(43,29,22,0.45)'; c.fill();
    rr(c, x, y, w, h, 20 * this.u); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
  }
  private slugArt(x: number, y: number, k: number, team: number, face: 1 | -1, mood: Mood, seed = 0, look: [number, number] = [0.8, 0]) {
    const c = this.c;
    c.save(); c.translate(x, y); c.scale(k * face, k);
    drawSlug(c, team, { t: this.time, crawl: mood === 'ok' ? this.time * 16 : 0, mood, look, hp: 80, seed });
    c.restore();
  }

  draw() {
    const c = this.c;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.imageSmoothingEnabled = true;
    this.hits = [];
    if (this.screen === 'play' && this.m) this.drawPlay();
    else if (this.screen === 'setup') this.drawSetup();
    else if (this.screen === 'help') this.drawHelp();
    else this.drawTitle();
  }

  /** The chosen battlefield, slowly drifting, behind the menus. */
  private backdrop(dim: number) {
    this.paint(this.screen === 'title' ? this.painted ?? 'bathroom' : this.map);
    const c = this.c, z = Math.max(this.vh / 900, this.vw / 1500), sway = Math.sin(this.time * 0.12) * Math.max(0, (W * z - this.vw) / 2) * 0.85;
    c.save();
    c.translate(this.vw / 2 - (W * z) / 2 + sway, this.vh - H * z); c.scale(z, z);
    c.drawImage(this.wall!, -PAD, -PAD_TOP);
    c.drawImage(this.terrain!, 0, 0, W, H);
    this.liquid(MAPS.find((q) => q.id === this.painted)!.liquid, 838, -PAD, W + PAD);
    c.restore();
    if (dim) { c.fillStyle = `rgba(43,29,22,${dim})`; c.fillRect(0, 0, this.vw, this.vh); }
  }

  private logo(x: number, y: number, size: number, max: number) {
    const c = this.c, word = t('SLUGS', 'חשופיות');
    c.save();
    c.translate(x, y); c.rotate(-0.04);
    c.font = `700 ${size}px ${FONT}`;
    size = Math.min(size, (size * max) / (c.measureText(word).width * 1.14)); // some fonts and languages run wide
    c.font = `700 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.direction = flow(word);
    c.strokeStyle = INK; c.lineWidth = size * 0.3; c.strokeText(word, 0, size * 0.05);
    c.strokeStyle = '#4c8a34'; c.lineWidth = size * 0.15; c.strokeText(word, 0, size * 0.03);
    // slime running off the letters
    const w = c.measureText(word).width;
    for (let i = 0; i < 6; i++) {
      const dx = -w * 0.44 + (i + 0.4) * (w / 6), l = size * (0.16 + 0.1 * Math.sin(i * 2.3)) + Math.sin(this.time * 1.3 + i) * size * 0.05;
      for (const [col, lw] of [[INK, 0.15], ['#4c8a34', 0.09]] as const) { c.strokeStyle = col; c.lineWidth = size * lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(dx, size * 0.3); c.lineTo(dx, size * 0.42 + l); c.stroke(); }
    }
    c.fillStyle = '#c9f07a'; c.fillText(word, 0, 0);
    c.save(); c.beginPath(); c.rect(-w, -size * 0.42, w * 2, size * 0.32); c.clip(); c.fillStyle = '#eaffb8'; c.fillText(word, 0, 0); c.restore();
    c.restore();
  }

  private drawTitle() {
    const u = this.u, w = this.vw, h = this.vh;
    this.backdrop(0.12);
    const cx = w * 0.3, size = Math.min(w * 0.15, h * 0.24);
    this.logo(cx, h * 0.3, size, w * 0.48);
    const sub = t('Slow. Slimy. Heavily armed.', 'איטיות. ריריות. חמושות עד המחושים.');
    this.text(sub, cx, h * 0.3 + size * 0.98, 17 * u, '#ffffff', 'center', 700, INK);
    const sy = h * 0.79, k = Math.min(w / 390, h / 390) * 1.7;
    this.slugArt(cx - 62 * k / 2, sy, k, 0, 1, 'aim'); this.slugArt(cx + 66 * k / 2, sy, k, 1, -1, 'ok', 2);
    const bw = Math.min(300 * u, w * 0.4), bh = 62 * u, bx = w * 0.78 - bw / 2;
    const online = !isTestCopy();
    let y = online ? Math.max(8, h / 2 - 145 * u) : h / 2 - 101 * u;
    const st = load('slugs', 'stats', { played: 0, won: 0 });
    let by = this.button('mode-solo', bx, y, bw, bh, '#f2b632');
    this.text(t('1 player', 'שחקן אחד'), bx + bw / 2, by + bh * 0.36, 22 * u); this.text(st.won ? t(`against the computer · ${st.won} won`, `נגד המחשב · ${st.won === 1 ? 'ניצחון אחד' : `${st.won} ניצחונות`}`) : t('against the computer', 'נגד המחשב'), bx + bw / 2, by + bh * 0.72, 13 * u, INK, 'center', 500);
    y += bh + 16 * u;
    by = this.button('mode-pass', bx, y, bw, bh, '#e8739a');
    this.text(t('2 to 4 players', '2 עד 4 שחקנים'), bx + bw / 2, by + bh * 0.36, 22 * u); this.text(t('one phone, passed around', 'טלפון אחד, עובר מיד ליד'), bx + bw / 2, by + bh * 0.72, 13 * u, INK, 'center', 500);
    y += bh + 16 * u;
    if (online) {
      by = this.button('online', bx, y, bw, bh, '#4fb6b0');
      this.text(t('Play a friend online', 'משחקים ברשת עם חברים'), bx + bw / 2, by + bh * 0.36, 22 * u); this.text(t('each on your own phone', 'כל אחד בטלפון שלו'), bx + bw / 2, by + bh * 0.72, 13 * u, INK, 'center', 500);
      y += bh + 16 * u;
    }
    const hw = (bw - 12 * u) * 0.66;
    by = this.button('help', bx, y, hw, 46 * u, PAPER); this.text(t('How to play', 'איך משחקים'), bx + hw / 2, by + 23 * u, 16 * u);
    by = this.button('sound', bx + hw + 12 * u, y, bw - hw - 12 * u, 46 * u, PAPER); this.speaker(bx + hw + 12 * u + (bw - hw - 12 * u) / 2, by + 23 * u, u);
  }
  private speaker(x: number, y: number, k: number) {
    const c = this.c;
    c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = INK; c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-10, -4); c.lineTo(-5, -4); c.lineTo(1, -9); c.lineTo(1, 9); c.lineTo(-5, 4); c.lineTo(-10, 4); c.closePath(); c.fill();
    if (this.sfx.muted) { c.beginPath(); c.moveTo(6, -4); c.lineTo(13, 4); c.moveTo(13, -4); c.lineTo(6, 4); c.stroke(); } else { c.beginPath(); c.arc(2, 0, 7, -0.8, 0.8); c.stroke(); c.beginPath(); c.arc(2, 0, 12, -0.8, 0.8); c.stroke(); }
    c.restore();
  }

  private drawHelp() {
    const u = this.u, w = this.vw, h = this.vh;
    this.backdrop(0.5);
    const cw = Math.min(w - 20, 690 * u), ch = h - 54 * u, x = (w - cw) / 2, y = 46 * u;
    this.card(x, y, cw, ch - 8);
    const rows: [string, string][] = [
      [t('Crawl', 'זוחלים'), t('Hold the arrows. Slugs stick to walls and ceilings until the slime runs out.', 'מחזיקים אצבע על החיצים. חשופיות נדבקות לקירות ולתקרות עד שנגמר הריר.')],
      [t('Hop', 'קופצים'), t('Lets go of the wall. Handy for getting down.', 'עוזבים את הקיר. ככה נוח לרדת.')],
      [t('Throw', 'זורקים'), t('Pull back from your slug and let go, like a catapult. Watch the breeze arrow.', 'מושכים אחורה מהחשופית ומשחררים, כמו רוגטקה. שימו לב לחץ הרוח.')],
      [t('Look around', 'מסתכלים'), t('Drag anywhere else to look, pinch to zoom.', 'גוררים בכל מקום אחר כדי להסתכל, וצובטים כדי להתקרב.')],
      [t('Win', 'מנצחים'), t('Be the last team left. Water, lava and turtles all count.', 'הקבוצה האחרונה שנשארת מנצחת. גם מים, לבה וצבים עוזרים.')],
    ];
    const al: CanvasTextAlign = RTL ? 'right' : 'left', colw = (cw - 60 * u) / 2, colX = (i: number) => x + 22 * u + ((i % 2 === 1) !== RTL ? colw + 16 * u : 0);
    let yy = y + 26 * u, low = 0;
    this.text(t('How to play', 'איך משחקים'), w / 2, yy, 22 * u);
    yy += 24 * u;
    rows.forEach(([a, b], i) => {
      const tx = RTL ? colX(i) + colw : colX(i);
      this.text(a, tx, yy, 16 * u, '#a8436a', al);
      low = Math.max(i % 2 ? low : 0, this.para(b, tx, yy + 19 * u, colw, 13.5 * u, INK, al, 500));
      if (i % 2) yy = low + 5 * u;
    });
    // the weapons fill the last cell
    const step = colw / 6;
    WEAPONS.forEach((q, i) => { const px = colX(1) + step * (i % 6) + step / 2, py = yy + 6 * u + Math.floor(i / 6) * 36 * u; this.c.save(); this.c.translate(px, py); this.c.scale(0.95 * u, 0.95 * u); drawWeapon(this.c, q, this.time); this.c.restore(); });
    this.para(t('Parcels bring more of these. Touch one to open it.', 'חבילות מביאות עוד כאלה. נוגעים בחבילה כדי לפתוח.'), RTL ? colX(1) + colw : colX(1), yy + 66 * u, colw, 12.5 * u, INK, al, 500);
    const bw = 150 * u, by = this.button('home', w / 2 - bw / 2, y + ch - 70 * u, bw, 38 * u, '#f2b632');
    this.text(t('Sounds: Ben, Mike Koenig, Daniel Simon, John Stracke (CC BY 3.0)', 'צלילים: בן, Mike Koenig, Daniel Simon, John Stracke (CC BY 3.0)'), w / 2, y + ch - 18 * u, 9 * u, '#8a7466', 'center', 500);
    this.text(t('Got it', 'הבנתי'), w / 2, by + 19 * u, 17 * u);
  }

  private drawSetup() {
    const c = this.c, u = this.u, w = this.vw, h = this.vh;
    this.backdrop(0.45);
    if (!this.plan) this.plan = renderStatic();
    // the real house plan is the battlefield picker
    const sx = 3.4 * TILE, sy = 0, sw = 53 * TILE - sx + 3 * TILE, sh = 35.4 * TILE;
    const mw = Math.min(w * 0.52, (h - 110 * u) * (sw / sh)), mh = mw * (sh / sw);
    const x = w * 0.29 - mw / 2 + 6, y = 66 * u;
    this.text(t('Where will they fight?', 'איפה נלחמים?'), x + mw / 2, y - 26 * u, 22 * u, '#ffffff', 'center', 700, INK);
    this.card(x - 6, y - 6, mw + 12, mh + 12, '#24203c');
    c.save(); rr(c, x, y, mw, mh, 12); c.clip(); c.imageSmoothingEnabled = mw / sw < 1; c.drawImage(this.plan, sx, sy, sw, sh, x, y, mw, mh); c.fillStyle = 'rgba(20,14,30,0.34)'; c.fillRect(x, y, mw, mh); c.imageSmoothingEnabled = true;
    const k = mw / sw;
    for (const m of MAPS) {
      const b = ROOM_BOXES[m.id][0], rx = x + (b.x * TILE - sx) * k, ry = y + (b.y * TILE - sy) * k, rw = b.w * TILE * k, rh = b.h * TILE * k, on = this.map === m.id;
      c.drawImage(this.plan, b.x * TILE, (b.y - 1) * TILE, b.w * TILE, (b.h + 1) * TILE, rx, ry - TILE * k, rw, rh + TILE * k);
      rr(c, rx - 2, ry - TILE * k, rw + 4, rh + TILE * k + 2, 6); c.strokeStyle = INK; c.lineWidth = on ? 8 : 4; c.stroke(); c.strokeStyle = on ? '#ffe14a' : 'rgba(255,255,255,0.7)'; c.lineWidth = on ? 4 + Math.sin(this.time * 5) : 1.6; c.stroke();
      this.hits.push({ id: `map-${m.id}`, x: rx - 8, y: ry - 16, w: rw + 16, h: rh + 26 });
      if (on) { c.save(); c.translate(rx + rw / 2, ry + rh / 2 - 1 * u); c.scale(0.7 * u, 0.7 * u); drawSlug(c, 0, { t: this.time, crawl: this.time * 20, mood: 'happy', look: [0.6, -0.2], hp: 80, seed: 0 }); c.restore(); }
      this.text(m.name, clamp(rx + rw / 2, x + 34 * u, x + mw - 34 * u), ry + rh - 9 * u, 11.5 * u, '#ffffff', 'center', 700, INK);
    }
    c.restore();
    const px = w * 0.6, pw = w * 0.38, map = MAPS.find((q) => q.id === this.map)!;
        const ph = 214 * u, yy = Math.max(60 * u, (h - ph) / 2);
    this.card(px, yy, pw, ph);
    this.text(map.name, px + pw / 2, yy + 26 * u, 22 * u);
    this.fitted(map.line, px + pw / 2, yy + 51 * u, 13.5 * u, pw - 26 * u, '#6b5548');
    const opts: [string, string, boolean][] = this.mode === 'solo'
      ? [[t('Sleepy', 'ישנוני'), 'skill-0', this.skill === 0], [t('Sly', 'ערמומי'), 'skill-1', this.skill === 1], [t('Nasty', 'מרושע'), 'skill-2', this.skill === 2]]
      : [2, 3, 4].map((n) => [t(`${n} teams`, `${n} קבוצות`), `teams-${n}`, this.nTeams === n] as [string, string, boolean]);
    const ow = (pw - 28 * u - 16 * u) / 3;
    this.text(this.mode === 'solo' ? t('The computer is feeling', 'המחשב היום') : t('How many are playing?', 'כמה אתם?'), px + pw / 2, yy + 80 * u, 13.5 * u, INK, 'center', 600);
    opts.forEach(([a, id, on], i) => { const bx = px + 14 * u + (RTL ? 2 - i : i) * (ow + 8 * u), by = this.button(id, bx, yy + 94 * u, ow, 42 * u, on ? '#8fcc58' : '#eee4c8'); this.text(a, bx + ow / 2, by + 21 * u, 15 * u, INK, 'center', on ? 700 : 500); });
    const by = this.button('start', px + 14 * u, yy + 152 * u, pw - 28 * u, 48 * u, this.mode === 'solo' ? '#f2b632' : '#e8739a');
    this.text(t('Fight!', 'קרב!'), px + pw / 2, by + 24 * u, 22 * u);
  }

  // ---------------------------------------------------------------- drawing: the fight

  private liquid(kind: Liquid, y: number, x0: number, x1: number) {
    const c = this.c, q = LIQ[kind], tt = this.time;
    const wave = (x: number, o: number) => y + Math.sin(x * 0.016 + tt * 1.5 + o) * 5 + Math.sin(x * 0.041 - tt * 2.1 + o) * 2.4;
    const g = c.createLinearGradient(0, y, 0, y + 120);
    g.addColorStop(0, q.top); g.addColorStop(1, q.deep);
    c.beginPath(); c.moveTo(x0, H + 400);
    for (let x = x0; x <= x1; x += 20) c.lineTo(x, wave(x, 0));
    c.lineTo(x1, H + 400); c.closePath(); c.fillStyle = g; c.fill();
    c.beginPath(); for (let x = x0; x <= x1; x += 20) (x === x0 ? c.moveTo(x, wave(x, 0)) : c.lineTo(x, wave(x, 0)));
    c.strokeStyle = INK; c.lineWidth = 7; c.stroke(); c.strokeStyle = q.foam; c.lineWidth = 3.4; c.stroke();
    const n = Math.floor((x1 - x0) / 46);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i * 46 + Math.sin(i * 7.7) * 30 + tt * 9) % (x1 - x0)), r = 5 + (Math.sin(i * 3.1) + 1) * 6;
      if (kind === 'suds' || kind === 'dishwater') { c.beginPath(); c.arc(x, wave(x, 0) + 1, r, 0, P2); c.fillStyle = 'rgba(255,255,255,0.72)'; c.fill(); c.strokeStyle = 'rgba(43,29,22,0.45)'; c.lineWidth = 1.6; c.stroke(); }
      else if (kind === 'lava') { const p = (tt * 0.5 + i * 0.37) % 1; c.beginPath(); c.arc(x, wave(x, 0) + 34 - p * 34, r * (0.4 + p * 0.6), 0, P2); c.fillStyle = `rgba(255,226,122,${0.9 - p * 0.6})`; c.fill(); }
      else if (i % 3 === 0) { c.beginPath(); c.ellipse(x, wave(x, 0) + 6, r * 2.4, r * 0.7, 0, 0.3, P2 - 0.2); c.lineTo(x, wave(x, 0) + 6); c.closePath(); c.fillStyle = '#7ab050'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); }
    }
  }

  private drawPlay() {
    const c = this.c, m = this.m!, a = this.area(), cam = this.cam;
    c.fillStyle = INK; c.fillRect(0, 0, this.vw, this.vh);
    c.save();
    c.beginPath(); c.rect(0, 0, a.w, a.h); c.clip();
    const sh = this.shake * 9;
    c.translate(a.w / 2 + (Math.random() - 0.5) * sh, a.h / 2 + (Math.random() - 0.5) * sh);
    c.scale(cam.z, cam.z);
    c.translate(-cam.x, -cam.y);
    // the wall moves a little less than the furniture, for depth
    const px = (cam.x - W / 2) * 0.1, py = (cam.y - H / 2) * 0.06;
    c.drawImage(this.wall!, 0, 0, W + PAD * 2, 2, -PAD + px, -PAD_TOP + py - 2600, W + PAD * 2, 2602);
    c.drawImage(this.wall!, -PAD + px, -PAD_TOP + py);
    if (this.turtle.t >= 0) { const q = Math.sin(Math.min(1, this.turtle.t / 1.9) * Math.PI); drawTurtle(c, this.turtle.x - 20, m.level + 34 - q * 46, 1.2, (Math.sin(this.turtle.t * 16) + 1) / 2); }
    c.drawImage(this.terrain!, 0, 0, W, H);
    for (const l of m.leaves) drawLettuce(c, l.x, l.y, this.time, !l.landed);
    for (const q of m.crates) drawCrate(c, q.x, q.y, this.time, q.chute, q.id);
    this.turtles(false);
    const order = m.slugs.filter((s) => s.alive).sort((p, q) => Number(p.id === m.cur) - Number(q.id === m.cur));
    for (const s of order) this.drawOne(s);
    this.turtles(true);
    for (const p of m.projs) {
      c.save(); c.translate(p.x, p.y);
      if (p.k === 'paw') { c.restore(); paw(c, p.x, p.y, 1.5, true); continue; }
      if (p.k === 'turtle') { const slow = Math.hypot(p.vx, p.vy) < 40; if (!slow) c.rotate(p.rot * 1.6); this.mine(0, 0, slow ? clamp(p.fuse - 0.3, 0, 0.75) : 0, p.dir, false); c.restore(); continue; }
      if (p.k !== 'roomba' && p.k !== 'grain' && p.k !== 'drop') c.rotate(p.rot);
      if (p.k === 'roomba') { c.translate(0, 2); c.scale(p.dir * 1.25, 1.25); }
      if (p.k === 'rocket') {
        c.scale(1.3, 1.3); if (Math.cos(p.rot) < 0) c.scale(1, -1);
        if (p.fuse > 0) { const f = 16 + Math.random() * 12; c.beginPath(); c.moveTo(-17, -5); c.quadraticCurveTo(-24, -7, -18 - f, 0); c.quadraticCurveTo(-24, 7, -17, 5); c.closePath(); c.fillStyle = '#ffb03a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.beginPath(); c.ellipse(-21, 0, 5, 2.4, 0, 0, P2); c.fillStyle = '#fff6a8'; c.fill(); }
      }
      if (p.k === 'melon') c.scale(1.25, 1.25);
      drawWeapon(c, p.k as ProjKind, this.time);
      c.restore();
      if (p.k === 'rocket') {
        if (p.fuse > 0) {
          this.bits.push({ x: p.x - Math.cos(p.ang) * 34, y: p.y - Math.sin(p.ang) * 34, vx: -p.vx * 0.2, vy: -p.vy * 0.2, g: 0, life: 0.55, max: 0.55, r: 4 + Math.random() * 3, col: 'rgba(245,238,250,0.8)', kind: 'puff' });
          // what is left in the can, as a ring
          for (const [cc, lw, f] of [[INK, 8, 1], ['#8fe06a', 4, clamp(p.fuse / ROCKET_FUEL, 0, 1)]] as const) { c.strokeStyle = p.fuse < 1.5 && cc !== INK ? '#ff5a4a' : cc; c.lineWidth = lw; c.beginPath(); c.arc(p.x, p.y, 40, -Math.PI / 2, -Math.PI / 2 + P2 * f); c.stroke(); }
          if (p.want >= 0 && this.human()) { const a = (p.want / STEERS) * P2; c.save(); c.translate(p.x, p.y); c.rotate(a); c.beginPath(); c.moveTo(68, 0); c.lineTo(50, -10); c.lineTo(50, 10); c.closePath(); c.fillStyle = '#ffe14a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.restore(); }
        }
      }
      if (p.k === 'soap' || p.k === 'roomba') this.text(String(Math.ceil(p.fuse)), p.x, p.y - 24, 17, '#ffffff', 'center', 700, INK);
      if (p.k === 'tabasco' || p.k === 'drop') this.bits.push({ x: p.x, y: p.y, vx: 0, vy: -20, g: 0, life: 0.3, max: 0.3, r: 4, col: '#ffb03a', kind: 'puff' });
      if (p.k === 'soap' && Math.random() < 0.3) this.bits.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 30, vy: -30, g: -20, life: 0.9, max: 0.9, r: 3 + Math.random() * 3, col: 'rgba(255,255,255,0.8)', kind: 'bubble' });
      // where it is when it flies off the top
      if (p.y < cam.y - a.h / 2 / cam.z) { c.save(); c.translate(p.x, cam.y - a.h / 2 / cam.z + 90 * this.u / cam.z); c.scale(1 / cam.z, 1 / cam.z); c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(11, 4); c.lineTo(-11, 4); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    }
    this.liquid(m.map.liquid, m.level, -PAD, W + PAD);
    this.drawAim();
    for (const b of this.bits) this.drawBit(b);
    for (const g of this.ghosts) this.drawGhost(g);
    for (const s of order) this.tag(s);
    for (const p of this.pops) { const k = Math.min(1, p.life / 0.4); c.globalAlpha = k; this.text(p.text, p.x, p.y, 26 / Math.max(0.7, cam.z), p.col, 'center', 700, INK); c.globalAlpha = 1; }
    for (const s of this.says) this.bubble(s);
    c.restore();
    this.pointers();
    this.hud();
  }

  /** A turtle out on the battlefield, a bit larger than life and standing where its small self stands. */
  private mine(x: number, y: number, out: number, dir: number, cross: boolean) {
    const c = this.c, k = cross ? 1.55 : 1.35;
    c.save(); c.translate(x, y + 10); c.scale(k, k); drawMine(c, 0, -9, this.time, out, dir, cross && Math.sin(this.time * 34) > -0.4); c.restore();
  }

  /** Sleeping turtles go behind the slugs and waking ones in front, so that nobody misses the head coming out. */
  private turtles(awake: boolean) {
    const c = this.c, m = this.m!;
    for (const q of m.turtles) {
      const up = q.t >= 0;
      if (up !== awake) continue;
      const k = up ? Math.min(1, (TURTLE_WARN - q.t) * 9) : 0, far = Math.hypot(q.x - m.slug.x, q.y - m.slug.y);
      // how close is too close, for whoever is crawling towards it
      if (!up && m.phase === 'aim' && far < 170) { c.globalAlpha = clamp((170 - far) / 70, 0, 0.8); c.setLineDash([7, 8]); c.lineDashOffset = -this.time * 14; c.beginPath(); c.arc(q.x, q.y, TURTLE_NEAR - R, 0, P2); c.strokeStyle = '#ff5a4a'; c.lineWidth = 3; c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
      this.mine(q.x + (up ? Math.sin(this.time * 70) * 1.2 : 0), q.y, k, q.dir, up);
    }
  }

  private drawOne(s: Slug) {
    const c = this.c, m = this.m!, cur = s.id === m.cur && (m.phase === 'aim' || m.phase === 'pass');
    let ang = Math.atan2(s.uy, s.ux) + Math.PI / 2;
    if (!s.stuck) ang = Math.abs(s.vx) + Math.abs(s.vy) > 200 ? s.spin * 1.4 : 0;
    // on a wall or ceiling "forward" still means the way it crawls
    const ax = this.aim && cur ? this.aim.ang : null;
    let face: number = s.face, look: [number, number] = [0.8, 0];
    const cs = Math.cos(-ang), sn = Math.sin(-ang);
    if (ax !== null) { const lx = Math.cos(ax) * cs - Math.sin(ax) * sn, ly = Math.cos(ax) * sn + Math.sin(ax) * cs; face = lx >= 0 ? 1 : -1; look = [Math.abs(lx), ly]; }
    else {
      const danger = m.projs.find((p) => p.k !== 'grain' && Math.hypot(p.x - s.x, p.y - s.y) < 420) ?? (cur ? null : m.slug.alive ? m.slug : null);
      if (danger && danger !== (s as unknown)) { const d = Math.hypot(danger.x - s.x, danger.y - s.y) || 1, dx = (danger.x - s.x) / d, dy = (danger.y - s.y) / d; look = [(dx * cs - dy * sn) * face, dx * sn + dy * cs]; }
    }
    const scared = m.projs.some((p) => p.k !== 'grain' && p.by !== s.id && Math.hypot(p.x - s.x, p.y - s.y) < 170);
    const mood: Mood = m.phase === 'dying' && s.hp <= 0 ? 'dead' : s.hurt < 0.9 || (!s.stuck && s.hurt < 3) ? 'ouch' : scared ? 'scared' : m.phase === 'over' ? 'happy' : ax !== null ? 'aim' : 'ok';
    c.save();
    c.translate(s.x, s.y); c.rotate(ang);
    if (m.phase === 'dying' && s.hp <= 0) { const q = 1 + m.phaseT * 0.35 + Math.sin(m.phaseT * 30) * 0.06; c.translate(0, 13); c.scale(q, q); c.translate(0, -13); }
    c.scale(face, 1);
    drawSlug(c, s.team, { t: this.time, crawl: s.crawl * 0.9, mood, look, hp: s.hp, seed: s.id * 1.7 });
    c.restore();
    if (cur && !m.fired && s.stuck && USE[m.weapon] !== 'place') {
      const g = ax ?? this.lastAng.get(s.id)?.ang ?? (s.face > 0 ? -0.4 : -Math.PI + 0.4);
      const [hx, hy] = muzzle(s, g);
      c.save(); c.translate(hx, hy + 1);
      if (USE[m.weapon] === 'point') { c.rotate(g); if (Math.cos(g) < 0) c.scale(1, -1); }
      if (m.weapon === 'melon') c.translate(0, -4);
      if (m.weapon === 'roomba') { c.translate(0, -16); c.scale(s.face, 1); }
      c.scale(0.86, 0.86); drawWeapon(c, m.weapon, this.time); c.restore();
    }
  }

  private tag(s: Slug) {
    const c = this.c, m = this.m!, hp = Math.round(this.shown.get(s.id) ?? s.hp), k = clamp(0.92 / this.cam.z, 0.75, 1.9);
    if (m.phase === 'over' || this.says.some((q) => q.id === s.id)) return;
    const cur = s.id === m.cur && (m.phase === 'aim' || m.phase === 'pass');
    c.save(); c.translate(s.x, s.y - (s.uy > 0.3 ? 32 : 46) - 9 * k); c.scale(k, k);
    if (this.cam.z > 0.42 || cur) this.text(NAMES[s.name], 0, -15, 13.5, '#ffffff', 'center', 700, INK);
    rr(c, -24, -6, 48, 12, 6); c.fillStyle = INK; c.fill();
    const f = clamp(hp / START_HP, 0, 1);
    if (f > 0) { rr(c, -22, -4, Math.max(8, 44 * f), 8, 4); c.fillStyle = TEAMS[s.team].body; c.fill(); }
    this.text(String(hp), 0, 0.6, 11.5, '#ffffff', 'center', 700, INK);
    if (cur && !this.aim) { const b = Math.sin(this.time * 6) * 4; c.beginPath(); c.moveTo(0, -26 + b); c.lineTo(-10, -40 + b); c.lineTo(10, -40 + b); c.closePath(); c.fillStyle = TEAMS[s.team].body; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); }
    c.restore();
  }

  private bubble(q: Say) {
    const m = this.m!, s = m.slugs[q.id], c = this.c, k = clamp(0.9 / this.cam.z, 0.8, 1.7);
    c.save(); c.translate(s.x, Math.min(s.y, m.level) - 46); c.scale(k, k);
    const g = Math.min(1, (2.1 - q.life) * 7, q.life * 5); c.scale(g, g);
    c.font = `700 15px ${FONT}`; const w = c.measureText(q.text).width + 24;
    rr(c, -w / 2, -42, w, 30, 13); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.moveTo(-6, -13.5); c.lineTo(1, -2); c.lineTo(8, -13.5); c.closePath(); c.fillStyle = '#ffffff'; c.fill(); c.beginPath(); c.moveTo(-6, -12); c.lineTo(1, -2); c.lineTo(8, -12); c.stroke();
    this.text(q.text, 0, -26.5, 15);
    c.restore();
  }

  private drawAim() {
    const c = this.c, m = this.m!, s = m.slug;
    if (m.phase !== 'aim' || !s.alive) return;
    const w = m.weapon;
    if (this.spot && USE[w] === 'place') {
      const ok = m.canPlace(this.spot.x, this.spot.y), { x, y } = this.spot, r = 24 + Math.sin(this.time * 6) * 3, col = ok ? '#8fe06a' : '#ff5a4a';
      if (w === 'socks') {
        for (let i = -2; i <= 2; i++) { const sx = x + i * 46; let y = 0; while (y < m.level && !solid(m.mask, sx, y)) y += 6; for (const [cc, lw] of [[INK, 6], ['#ffffff', 2.6]] as const) { c.strokeStyle = cc; c.lineWidth = lw; c.setLineDash([14, 14]); c.lineDashOffset = -this.time * 60; c.beginPath(); c.moveTo(sx, -PAD_TOP); c.lineTo(sx, y); c.stroke(); } c.setLineDash([]); c.save(); c.translate(sx, y); drawWeapon(c, 'sock', this.time); c.restore(); }
        return;
      }
      if (w === 'paw') { for (const [cc, lw] of [[INK, 7], ['#ffffff', 3]] as const) { c.strokeStyle = cc; c.lineWidth = lw; c.setLineDash([16, 14]); c.lineDashOffset = -this.time * 60; c.beginPath(); c.moveTo(x, -PAD_TOP); c.lineTo(x, y); c.stroke(); } c.setLineDash([]); c.globalAlpha = 0.6; paw(c, x, y, 1, false); c.globalAlpha = 1; }
      else { c.save(); c.translate(x, y); c.globalAlpha = 0.65; drawSlug(c, s.team, { t: this.time, crawl: 0, mood: 'ok', look: [0.7, 0], hp: 80, seed: 1 }); c.restore(); }
      for (const [cc, lw] of [[INK, 8], [col, 4]] as const) { c.strokeStyle = cc; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r + 10, 0, P2); c.stroke(); }
      return;
    }
    if (!this.aim) return;
    const { ang, pow } = this.aim, [mx, my] = muzzle(s, ang);
    if (w === 'rocket') {
      for (let i = 1; i <= 9; i++) { const d = i * 22, r = 6 - i * 0.4; c.beginPath(); c.arc(mx + Math.cos(ang) * d, my + Math.sin(ang) * d, r, 0, P2); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke(); }
      return;
    }
    if (USE[w] === 'point') {
      const len = w === 'salt' ? 200 : 210, half = w === 'salt' ? 0.25 : 0.42;
      c.beginPath(); c.moveTo(mx, my); c.arc(mx, my, len, ang - half, ang + half); c.closePath();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.setLineDash([9, 8]); c.stroke(); c.setLineDash([]);
      return;
    }
    // the first part of the flight only: judging the rest is the game
    const v0 = MAX_SPEED * Math.max(0.12, pow) * heave(w), p = { k: w as ProjKind, x: mx, y: my, vx: Math.cos(ang) * v0, vy: Math.sin(ang) * v0 };
    const show = this.taught < 3 ? 44 : 30;
    for (let i = 1; i <= show; i++) {
      flyProj(p, m.wind, DT * 1.4); p.x += p.vx * DT * 1.4; p.y += p.vy * DT * 1.4;
      if (solid(m.mask, p.x, p.y)) break;
      if (i % 4 === 0) { const r = 5.4 * (1 - i / show) + 2; c.beginPath(); c.arc(p.x, p.y, r, 0, P2); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke(); }
    }
    // power, as slime squeezed out behind the slug
    const n = 9;
    for (let i = 0; i < n; i++) { if (i / n > pow) break; const d = 34 + i * 12, r = 3 + i * 0.9; c.beginPath(); c.arc(s.x - Math.cos(ang) * d, s.y - Math.sin(ang) * d, r, 0, P2); c.fillStyle = i > 6 ? '#ff5a4a' : i > 3 ? '#ffb03a' : '#8fe06a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke(); }
  }

  private drawBit(b: Bit) {
    const c = this.c, k = b.life / b.max;
    c.globalAlpha = Math.min(1, k * 1.6);
    if (b.kind === 'ring') { const r = b.r * (1.1 - k * 0.6); c.beginPath(); for (let i = 0; i < 20; i++) { const a = (i / 20) * P2, q = r * (i % 2 ? 0.74 : 1.04); c.lineTo(b.x + Math.cos(a) * q, b.y + Math.sin(a) * q); } c.closePath(); c.fillStyle = b.col; c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke(); c.beginPath(); c.arc(b.x, b.y, r * 0.5, 0, P2); c.fillStyle = '#ffffff'; c.fill(); }
    else if (b.kind === 'puff') { c.beginPath(); c.arc(b.x, b.y, b.r * (2.4 - k * 1.2), 0, P2); c.fillStyle = b.col; c.fill(); }
    else if (b.kind === 'bubble') { c.beginPath(); c.arc(b.x, b.y, b.r * 1.4, 0, P2); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill(); c.strokeStyle = 'rgba(43,29,22,0.6)'; c.lineWidth = 1.4; c.stroke(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(b.x - b.r * 0.4, b.y - b.r * 0.5, b.r * 0.35, 0, P2); c.fill(); }
    else { c.beginPath(); c.arc(b.x, b.y, b.r * (0.5 + k * 0.5), 0, P2); c.fillStyle = b.col; c.fill(); c.strokeStyle = 'rgba(43,29,22,0.75)'; c.lineWidth = 1.4; c.stroke(); }
    c.globalAlpha = 1;
  }
  private drawGhost(g: Ghost) {
    const c = this.c;
    c.save(); c.globalAlpha = Math.min(0.75, g.life * 0.6); c.translate(g.x + Math.sin(g.life * 5) * 8, g.y);
    drawSlug(c, g.team, { t: this.time, crawl: 0, mood: 'happy', look: [0, -0.9], hp: 80, seed: 1 });
    c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.ellipse(8, -45, 14, 4.6, 0, 0, P2); c.stroke(); c.strokeStyle = '#ffe14a'; c.lineWidth = 3; c.stroke();
    c.restore();
  }

  /** Little arrows at the edge for slugs that are out of sight. */
  private pointers() {
    const m = this.m!, a = this.area(), c = this.c, u = this.u;
    if (m.phase === 'over' || m.phase === 'pass') return;
    const top = 74 * u, bot = 100 * u, side = 20 * u;
    for (const s of [...m.slugs, ...m.crates]) {
      if ('alive' in s && !s.alive) continue;
      const [x, y] = this.toScreen(s.x, s.y);
      if (x > -8 && x < a.w + 8 && y > 0 && y < a.h) continue;
      const ex = clamp(x, side, a.w - side), ey = clamp(y, top, a.h - bot), an = Math.atan2(y - ey, x - ex);
      c.save(); c.translate(ex, ey); c.rotate(an); c.scale(u, u); c.beginPath(); c.moveTo(13, 0); c.lineTo(-7, -9); c.lineTo(-7, 9); c.closePath(); c.fillStyle = 'team' in s ? TEAMS[s.team].body : '#d2a066'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
      if (!('team' in s)) { c.rotate(-an); c.translate(-Math.cos(an) * 20, -Math.sin(an) * 20); c.scale(0.7, 0.7); drawCrate(c, 0, 0, this.time, false, s.id); }
      c.restore();
    }
  }

  private hud() {
    const c = this.c, m = this.m!, u = this.u, w = this.vw, h = this.vh;
    const mine = this.human(), aim = m.phase === 'aim';
    // team health along the top
    const n = m.teams.length, tw = Math.min(n > 2 ? 62 * u : 86 * u, (w / 2 - 26 * u - 80) / Math.ceil(n / 2) - 6 * u), full = m.slugs.filter((s) => s.team === 0).length * START_HP;
    const ty = 11 * u, half = Math.ceil(n / 2), step = tw + 6 * u;
    m.teams.forEach((_, i) => {
      // half the teams on each side of the clock
      const x = i < half ? w / 2 - 26 * u - (half - i) * step + 3 * u : w / 2 + 26 * u + (i - half) * step + 3 * u;
      const f = clamp(m.slugs.filter((s) => s.team === i).reduce((p, s) => p + (s.alive ? this.shown.get(s.id) ?? 0 : 0), 0) / full, 0, 1);
      rr(c, x, ty, tw, 17 * u, 8 * u); c.fillStyle = INK; c.fill();
      if (f > 0.02) { rr(c, x + 3, ty + 3, Math.max(9, (tw - 6) * f), 17 * u - 6, 6 * u); c.fillStyle = TEAMS[i].body; c.fill(); }
      if (i === m.team && m.phase !== 'over') { rr(c, x - 1, ty - 1, tw + 2, 17 * u + 2, 9 * u); c.strokeStyle = '#ffffff'; c.lineWidth = 2.4; c.stroke(); }
      const nm = this.mode === 'solo' ? (i ? t('Computer', 'מחשב') : t('You', 'אתם')) : this.net?.seat === i ? t('You', 'אתם') : this.teamName(i);
      if (tw > 56 * u) this.fitted(nm, x + tw / 2, ty + 28 * u, 11 * u, tw + 4, '#ffffff', INK);
    });
    // clock
    const kx = w / 2, ky = 25 * u;
    c.beginPath(); c.arc(kx, ky, 20 * u, 0, P2); c.fillStyle = PAPER; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke();
    if (aim && m.setup.clock !== false) { const f = m.timer / TURN_TIME; c.beginPath(); c.moveTo(kx, ky); c.arc(kx, ky, 17 * u, -Math.PI / 2, -Math.PI / 2 + P2 * f); c.closePath(); c.fillStyle = m.timer < 8 ? '#ff8a7a' : '#c4e890'; c.fill(); if (mine && m.timer < 6) this.sfx.tick(); }
    this.text(aim && m.setup.clock !== false ? String(Math.max(0, Math.ceil(m.timer))) : '·', kx, ky + 1, 18 * u);
    // breeze
    if (m.phase !== 'over') {
      const wy = 60 * u, f = m.wind / 150, bw = 92 * u;
      rr(c, kx - bw / 2, wy - 10 * u, bw, 20 * u, 10 * u); c.fillStyle = 'rgba(251,246,230,0.92)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
      if (Math.abs(f) < 0.05) this.text(t('no breeze', 'אין רוח'), kx, wy + 0.5, 11.5 * u, INK, 'center', 600);
      else { const k = Math.max(1, Math.round(Math.abs(f) * 5)), d = f > 0 ? 1 : -1; for (let i = 0; i < 5; i++) { const ax = kx + d * (i - 2) * 16 * u + d * Math.sin(this.time * 5 - i * 0.7) * 1.6; c.beginPath(); c.moveTo(ax - d * 4 * u, wy - 5.4 * u); c.lineTo(ax + d * 4 * u, wy); c.lineTo(ax - d * 4 * u, wy + 5.4 * u); c.strokeStyle = i < k ? '#2f86c0' : 'rgba(43,29,22,0.18)'; c.lineWidth = 3.6 * u; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); } }
    }
    // sound and whole-room buttons
    const sb = 38 * u, sx = w - sb - 10;
    let by = this.button('sound', sx, 8, sb, sb, PAPER); this.speaker(sx + sb / 2, by + sb / 2, 0.86 * u);
    by = this.button('wide', sx, 8 + sb + 12, sb, sb, this.wide ? '#8fcc58' : PAPER);
    c.save(); c.translate(sx + sb / 2, by + sb / 2); c.scale(u, u); c.strokeStyle = INK; c.lineWidth = 2.8; c.lineCap = 'round'; c.lineJoin = 'round'; for (const [ix, iy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(ix * 10, iy * 4); c.lineTo(ix * 10, iy * 9); c.lineTo(ix * 4, iy * 9); c.stroke(); } c.restore();

    const bot = h - 14 * u;
    const bs = 62 * u;
    const showMove = mine && (aim || m.canMove) && m.phase !== 'pass';
    if (showMove) {
      const lx = 12 * u, ly = bot - bs, live = m.slime > 0 && m.canMove;
      for (const [id, d, ax] of [['left', -1, lx], ['right', 1, lx + bs + 10 * u]] as const) { const q = this.button(id, ax, ly, bs, bs, live ? '#c4e890' : '#d8d0bc'); c.beginPath(); c.moveTo(ax + bs / 2 + d * 13 * u, q + bs / 2); c.lineTo(ax + bs / 2 - d * 9 * u, q + bs / 2 - 13 * u); c.lineTo(ax + bs / 2 - d * 9 * u, q + bs / 2 + 13 * u); c.closePath(); c.fillStyle = INK; c.fill(); }
      const hx = lx + (bs + 10 * u) * 2, hw = 56 * u, hh = 46 * u, q = this.button('hop', hx, bot - hh, hw, hh, m.slime >= 30 ? '#a8d2f8' : '#d8d0bc'); this.text(t('Hop', 'הופ'), hx + hw / 2, q + hh / 2, 16 * u);
      // slime left
      const mw = bs * 2 + 10 * u, my = ly - 22 * u, f = clamp(m.slime / SLIME, 0, 1);
      rr(c, lx, my, mw, 14 * u, 7 * u); c.fillStyle = INK; c.fill(); if (f > 0.03) { rr(c, lx + 3, my + 3, Math.max(8, (mw - 6) * f), 14 * u - 6, 4 * u); c.fillStyle = '#8fe06a'; c.fill(); }
      this.text(t('slime', 'ריר'), lx + mw / 2, my + 7 * u, 10.5 * u, '#ffffff', 'center', 700, INK);
    }
    if (mine && aim) {
      const ws = 82 * u, wx = w - ws - 12 * u, wy = bot - ws, q = this.button('weapon', wx, wy, ws, ws, PAPER);
      c.save(); c.translate(wx + ws / 2, q + ws * 0.42); c.scale(1.65 * u, 1.65 * u); drawWeapon(c, m.weapon, this.time); c.restore();
      const am = m.ammo(); c.font = `700 11px ${FONT}`; this.text(WEAPON_NAME[m.weapon], wx + ws / 2, q + ws - 12 * u, Math.min(11 * u, (11 * (ws - 12)) / c.measureText(WEAPON_NAME[m.weapon]).width), INK, 'center', 700);
      if (Number.isFinite(am)) { c.beginPath(); c.arc(wx + ws - 8 * u, q + 8 * u, 11 * u, 0, P2); c.fillStyle = '#c0386a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke(); this.text(String(am), wx + ws - 8 * u, q + 9 * u, 13 * u, '#ffffff'); }
      const use = USE[m.weapon], gw = 96 * u, gh = 54 * u, gx = wx - gw - 14 * u, gy = bot - gh;
      if (use === 'press') { const p = this.button('go', gx, gy, gw, gh, '#ff8a5a'); this.text(t('Go!', 'יוצאים!'), gx + gw / 2, p + gh / 2, 22 * u); }
      if (use === 'place' && this.spot) { const ok = m.canPlace(this.spot.x, this.spot.y), p = this.button('place', gx, gy, gw, gh, ok ? '#ff8a5a' : '#d8d0bc', ok); this.text(ok ? (m.weapon === 'socks' ? t('Drop!', 'מפילים!') : m.weapon === 'paw' ? t('Rosie!', 'רוזי!') : t('Go there', 'לשם!')) : t('No room', 'אין מקום'), gx + gw / 2, p + gh / 2, 17 * u); }
      this.hint(use);
      if (this.tray) this.drawTray(wx + ws, wy - 12 * u);
    }
    if (m.rocket && mine && m.rocket.fuse > 0 && ![...this.pressed.values()].some((q) => q.id === 'steer')) this.text(t('Hold the screen where it should fly', 'מחזיקים אצבע על המסך בכיוון הטיסה'), w / 2, h - 22 * u, 17 * u, '#ffffff', 'center', 700, INK);
    if (mine && m.phase === 'shot' && m.canMove && m.projs.some((p) => p.k === 'turtle' && Math.hypot(p.x - m.slug.x, p.y - m.slug.y) < 170)) this.text(t('Crawl away!', 'זוחלים משם!'), w / 2, h - 22 * u, 20 * u, '#ffffff', 'center', 700, INK);
    if ((m.roomba || (m.rocket && m.rocket.fuse > 0)) && mine) { const gw = 118 * u, gh = 60 * u, gx = w - gw - 12 * u, gy = bot - gh, p = this.button('boom', gx, gy, gw, gh, '#ff5a4a'); this.text(t('Boom!', 'בום!'), gx + gw / 2, p + gh / 2, 24 * u, '#ffffff', 'center', 700, INK); }
    if (!mine && m.phase !== 'over') {
      const who = this.net ? this.teamName(m.team) : '';
      const txt = m.phase !== 'aim' ? t('Watch out!', 'זהירות!') : !this.net ? t('The computer is thinking…', 'המחשב חושב…') : this.waiting ? t(`Waiting for ${who}`, `מחכים לתור של ${who}`) : t(`${who}'s turn`, `התור של ${who}`);
      this.fitted(txt, w / 2, h - 22 * u, 17 * u, w * 0.6, '#ffffff', INK);
      if (this.watch?.final && !this.net?.live) { const bw = 84 * u, bh = 42 * u, q = this.button('skip', w - bw - 12 * u, bot - bh, bw, bh, PAPER); this.text(t('Skip', 'דילוג'), w - 12 * u - bw / 2, q + bh / 2, 16 * u); }
      else if (this.waiting && !this.net?.live) { const bw = 130 * u, bh = 42 * u, q = this.button('home', w - bw - 12 * u, bot - bh, bw, bh, PAPER); this.text(t('Come back later', 'חוזרים אחר כך'), w - 12 * u - bw / 2, q + bh / 2, 13.5 * u); }
    }

    if (this.banner.life > 0 && !this.tray && m.phase !== 'pass' && m.phase !== 'over') {
      const k = Math.min(1, this.banner.life * 4, (2.6 - this.banner.life) * 6 + 0.2), yy = 108 * u;
      c.globalAlpha = clamp(k, 0, 1);
      this.text(this.banner.text, w / 2, yy, 30 * u, this.banner.team >= 0 ? TEAMS[this.banner.team].body : '#ffffff', 'center', 700, INK);
      this.text(this.banner.sub, w / 2, yy + 26 * u, 14 * u, '#ffffff', 'center', 700, INK);
      c.globalAlpha = 1;
    }
    if (m.phase === 'pass') this.drawPass();
    if (m.phase === 'over' && this.overT > 1.4) this.drawOver();
    if (this.quit) this.drawQuit();
  }

  private hint(use: string) {
    const m = this.m!, u = this.u;
    if (this.aim || this.tray) return;
    let s = '';
    if (use === 'place' && !this.spot) s = m.weapon === 'socks' ? t('Tap where the socks should land', 'נוגעים במקום שבו ינחתו הגרביים') : m.weapon === 'paw' ? t('Tap where Rosie should stamp', 'נוגעים במקום שבו רוזי תדרוך') : t('Tap where to pop up', 'נוגעים במקום שרוצים לצאת בו');
    else if (this.taught < 3 && (use === 'throw' || use === 'point')) s = t('Pull back from your slug, then let go', 'מושכים אחורה מהחשופית ומשחררים');
    if (s) this.text(s, this.vw / 2, this.vh - 18 * u, 15 * u, '#ffffff', 'center', 700, INK);
    if (this.taught < 2 && use === 'throw' && m.slug.stuck) {
      // a ghost finger shows the pull
      const c = this.c, [sx, sy] = this.toScreen(m.slug.x, m.slug.y), k = (this.time * 0.55) % 1, d = Math.min(1, k * 1.7) * 62 * u, f = m.slug.face;
      c.save(); c.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 0.9; c.translate(sx - f * d * 0.8, sy + d * 0.55);
      c.beginPath(); c.arc(0, 0, 15 * u, 0, P2); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.restore();
    }
  }

  private drawTray(right: number, bottom: number) {
    const m = this.m!, c = this.c, u = this.u, cols = 6, gap = 7 * u, cell = Math.min(80 * u, (this.vw - 24) / cols - gap - 2), rows = Math.ceil(WEAPONS.length / cols);
    const w = cols * cell + (cols + 1) * gap, tipH = 44 * u, h = rows * (cell * 1.04 + gap) + gap + tipH, x = Math.max(8, right - w), y = Math.max(6, bottom - h);
    this.card(x, y, w, h, '#f4ead0');
    this.hits.push({ id: 'none', x, y, w, h });
    WEAPONS.forEach((q, i) => {
      const cx = x + gap + (i % cols) * (cell + gap), cy = y + gap + Math.floor(i / cols) * (cell * 1.04 + gap), am = m.ammo(q), on = am > 0;
      const p = this.button(`w-${q}`, cx, cy, cell, cell * 0.98, q === m.weapon ? '#8fcc58' : '#ffffff', on);
      c.save(); c.globalAlpha = on ? 1 : 0.35; c.translate(cx + cell / 2, p + cell * 0.4); c.scale(1.35 * u, 1.35 * u); drawWeapon(c, q, this.time); c.restore();
      c.font = `700 10.5px ${FONT}`; const size = Math.min(10.5 * u, (10.5 * (cell - 8)) / Math.max(1, c.measureText(WEAPON_NAME[q]).width));
      this.text(WEAPON_NAME[q], cx + cell / 2, p + cell * 0.84, size, INK, 'center', 700);
      if (Number.isFinite(am)) this.text(`×${am}`, cx + cell - 12 * u, p + 13 * u, 12 * u, '#a8436a');
    });
    this.para(WEAPON_TIP[m.weapon], x + w / 2, y + h - tipH + 14 * u, w - 20 * u, 12.5 * u, INK, 'center', 600);
  }

  private drawPass() {
    const m = this.m!, u = this.u, w = this.vw, h = this.vh, L = TEAMS[m.team], s = m.slug;
    this.c.fillStyle = 'rgba(43,29,22,0.55)'; this.c.fillRect(0, 0, w, h);
    const cw = Math.min(330 * u, w - 30), ch = 236 * u, x = (w - cw) / 2, y = Math.max(8, (h - ch) / 2 - 10);
    this.card(x, y, cw, ch, L.belly);
    this.text(t('Pass the phone to', 'מעבירים את הטלפון אל'), w / 2, y + 30 * u, 16 * u, INK, 'center', 600);
    this.text(L.name, w / 2, y + 62 * u, 30 * u);
    this.slugArt(w / 2 + 3 * u, y + 142 * u, 1.45 * u, m.team, 1, 'happy');
    this.text(t(`${NAMES[s.name]} is up`, `התור של ${NAMES[s.name]}`), w / 2, y + 182 * u, 16 * u, INK, 'center', 600);
    this.text(t('Tap to start your turn', 'נוגעים כדי להתחיל'), w / 2, y + 210 * u, 16 * u, '#a8436a');
  }

  private drawOver() {
    const m = this.m!, u = this.u, w = this.vw, h = this.vh;
    const win = m.winner;
    const solo = this.mode === 'solo';
    /** For the household, a human win carries the fake share button; the online table never does. */
    const social = !isClean() && !!this.solo && win >= 0 && !m.teams[win].cpu;
    const cw = Math.min(340 * u, w - 30), ch = (social ? 320 : 268) * u, x = (w - cw) / 2, y = Math.max(6, (h - ch) / 2);
    this.card(x, y, cw, ch, win >= 0 ? TEAMS[win].belly : PAPER);
    const head = win < 0 ? t('Nobody left!', 'לא נשאר אף אחד!') : solo ? (m.teams[win].cpu ? t('The computer wins', 'המחשב ניצח') : t('You win!', 'ניצחתם!')) : this.net ? (win === this.net.seat ? t('You win!', 'ניצחתם!') : t(`${this.teamName(win)} wins`, `הניצחון של ${this.teamName(win)}`)) : t(`${TEAMS[win].name} win!`, `${TEAMS[win].name} ניצחו!`);
    this.fitted(head, w / 2, y + 36 * u, 27 * u, cw - 40 * u);
    const left = win >= 0 ? m.alive(win).length : 0;
    this.text(win < 0 ? t('The house is quiet again.', 'הבית שוב שקט.') : t(`${left} still slimy after ${m.turn + 1} turns`, `${left === 1 ? 'נשארה חשופית אחת' : `נשארו ${left} חשופיות`} אחרי ${m.turn ? `${m.turn + 1} תורות` : 'תור אחד'}`), w / 2, y + 64 * u, 14 * u, INK, 'center', 500);
    if (win >= 0) for (let i = 0; i < left; i++) this.slugArt(w / 2 + (i - (left - 1) / 2) * 76 * u, y + 130 * u, 1.15 * u, win, 1, 'happy', i * 2);
    if (social) {
      const p = this.button('social', x + 20 * u, y + 158 * u, cw - 40 * u, 42 * u, '#8fcc58');
      this.fitted(extra('social', ''), w / 2, p + 21 * u, 15 * u, cw - 56 * u);
    }
    let by = this.button('again', x + 20 * u, y + (social ? 208 : 158) * u, cw - 40 * u, 48 * u, '#f2b632'); this.text(this.net ? t('Another round', 'עוד סיבוב') : t('Again!', 'עוד פעם!'), w / 2, by + 24 * u, 21 * u);
    if (this.net) { by = this.button('home', x + 20 * u, y + 216 * u, cw - 40 * u, 38 * u, '#ffffff'); this.text(t('Done', 'סיימנו'), w / 2, by + 19 * u, 14.5 * u); return; }
    const rowY = y + (social ? 262 : 216) * u, hw = (cw - 50 * u) / 2;
    by = this.button('setup', x + 20 * u, rowY, hw, 38 * u, '#ffffff'); this.text(t('Another room', 'חדר אחר'), x + 20 * u + hw / 2, by + 19 * u, 14.5 * u);
    by = this.button('home', x + 30 * u + hw, rowY, hw, 38 * u, '#ffffff'); this.text(t('Menu', 'תפריט'), x + 30 * u + hw * 1.5, by + 19 * u, 14.5 * u);
  }

  private drawQuit() {
    const u = this.u, w = this.vw, h = this.vh;
    this.c.fillStyle = 'rgba(43,29,22,0.6)'; this.c.fillRect(0, 0, w, h);
    this.hits = [];
    const cw = Math.min(300 * u, w - 30), ch = 150 * u, x = (w - cw) / 2, y = (h - ch) / 2;
    this.card(x, y, cw, ch);
    this.text(t('Leave this fight?', 'לעזוב את הקרב?'), w / 2, y + 36 * u, 21 * u);
    const hw = (cw - 50 * u) / 2;
    let by = this.button('stay', x + 20 * u, y + 76 * u, hw, 48 * u, '#8fcc58'); this.text(t('Stay', 'נשארים'), x + 20 * u + hw / 2, by + 24 * u, 17 * u);
    by = this.button('home', x + 30 * u + hw, y + 76 * u, hw, 48 * u, '#ff8a7a'); this.text(t('Leave', 'עוזבים'), x + 30 * u + hw * 1.5, by + 24 * u, 17 * u);
  }

  dispose() { this.unlisten?.(); this.unlisten = null; this.sfx.close(); }
}
