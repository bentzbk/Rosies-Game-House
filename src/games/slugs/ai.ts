/** The computer player: tries lots of throws in its head on the real physics, then aims a bit worse on purpose. */
import {
  BLAST, DT, MAX_SPEED, Match, R, ROCKET_FUEL, SLIME, W, blastAt, bounceSoap, crawl, flyProj, flyRocket, free, heading, heave, mulberry, muzzle, sits, slideTurtle, solid, TURTLE_NEAR, TURTLE_SETTLE,
  type Body, type ProjKind, type Slug, type WeaponId,
} from './sim';

export type Skill = 0 | 1 | 2;
export interface Plan { dir: 1 | -1; steps: number; weapon: WeaponId; ang: number; pow: number; at?: { x: number; y: number }; score: number;
  /** places the rocket is steered through, the last one being the target */
  route?: { x: number; y: number }[] }

const AIM_ERR = [0.13, 0.05, 0.014];
const TRIES = [70, 130, 200];

export class Planner {
  best: Plan = { dir: 1, steps: 0, weapon: 'lemon', ang: -Math.PI / 3, pow: 0.6, score: -1e9 };
  done = false;
  private jobs: (() => void)[] = [];
  private rng: () => number;
  private foes: Slug[];
  private me: Slug;
  private leg = 0;
  /** Worth of what lies on the way to the spot being thought about. */
  private bonus = 0;

  constructor(private m: Match, private skill: Skill) {
    this.rng = mulberry(m.setup.seed * 31 + m.turn * 977 + 5);
    this.me = m.slug;
    this.foes = m.slugs.filter((s) => s.alive && s.team !== this.me.team);
    // places to shoot from: here, and up to four crawls away
    const spots: { b: Body; dir: 1 | -1; steps: number; bonus: number }[] = [{ b: { ...this.me }, dir: this.me.face, steps: 0, bonus: 0 }];
    if (skill > 0) for (const dir of [1, -1] as const) {
      const b: Body = { x: this.me.x, y: this.me.y, ux: this.me.ux, uy: this.me.uy };
      let bonus = 0;
      for (let i = 1; i <= SLIME / 2 - 6; i++) {
        if (!crawl(m.mask, b, dir)) break;
        if (b.y > m.level - 40) break;
        // not past a turtle
        if (m.turtles.some((q) => Math.hypot(q.x - b.x, q.y - b.y) < TURTLE_NEAR + 12)) break;
        // a parcel or some lettuce on the way is worth a walk
        const treat = !bonus && (m.crates.some((c) => c.landed && Math.hypot(c.x - b.x, c.y - b.y) < R + 15) || m.leaves.some((l) => l.landed && Math.hypot(l.x - b.x, l.y - b.y) < R + 13));
        if (treat) bonus = 16;
        if (treat || ((i === 60 || i === 135) && b.uy < -0.3)) spots.push({ b: { ...b }, dir, steps: i, bonus });
      }
    }
    for (const s of spots) {
      const n = Math.round(TRIES[skill] / (s.steps ? 2 : 1));
      const at = (f: () => void) => this.jobs.push(() => { this.bonus = s.bonus; f(); this.bonus = 0; });
      for (let k = 0; k < n; k += 10) at(() => this.throws(s.b, s.dir, s.steps, 10));
      if (skill > 0) at(() => this.close(s.b, s.dir, s.steps));
      // nobody gets a rocket up the shell on the very first turns
      if (this.has('rocket') && m.turn >= (skill ? 2 : 5)) for (let k = 0; k < (s.steps ? 4 : 4 + skill * 4); k++) at(() => this.rocket(s.b, s.dir, s.steps, 3));
    }
    this.jobs.push(() => this.special());
    for (let k = 0; k < 6; k++) this.jobs.push(() => this.refine());
  }

  /** Does some thinking; call once per frame. */
  work(jobs = 3) {
    for (let i = 0; i < jobs && this.jobs.length; i++) this.jobs.shift()!();
    if (!this.jobs.length && !this.done) this.finish();
  }

  private offer(p: Plan) { p.score += this.bonus; if (p.score > this.best.score) this.best = p; }
  private has(w: WeaponId) { return this.m.teams[this.me.team].ammo[w] > 0; }

  private value(x: number, y: number, k: string, me: Body): number {
    let v = 0;
    // turtles close to it go off as well
    if (k !== 'turtle') for (const q of this.m.turtles) if (Math.hypot(q.x - x, q.y - y) < BLAST[k].r + 12) v += this.value(q.x, q.y, 'turtle', me) * 0.8;
    for (const s of this.m.slugs) {
      if (!s.alive) continue;
      const at = s === this.me ? me : s;
      const d = Math.min(s.hp, blastAt(at, x, y, k));
      if (!d) continue;
      const kill = d >= s.hp ? 26 : 0;
      if (s === this.me) v -= d * 1.7 + kill * 2;
      else if (s.team === this.me.team) v -= d * 1.3 + kill;
      else v += d + kill + (at.y > this.m.level - 90 ? 8 : 0);
    }
    let near = 1e9;
    for (const f of this.foes) near = Math.min(near, Math.hypot(f.x - x, f.y - y));
    return v - near * 0.012;
  }

  private shot(b: Body, w: WeaponId, ang: number, pow: number): number {
    const k = w as ProjKind;
    const [x, y] = muzzle(b, ang);
    const v = MAX_SPEED * Math.max(0.12, pow) * heave(w);
    const p = { k, x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, r: 7 };
    const dt = DT * 1.0, m = this.m;
    if (!free(m.mask, x, y, 6)) return -60;
    if (w === 'turtle') {
      p.r = 9;
      for (let t = 0; t < TURTLE_SETTLE; t += dt) { slideTurtle(m.mask, p, dt); if (p.y > m.level || p.x < 0 || p.x > W) return -40; }
      while (!sits(m.mask, p.x, p.y)) if ((p.y += 5) > m.level) return -40;
      const near = (s: Body) => Math.hypot(s.x - p.x, s.y - p.y), mine = m.slugs.filter((s) => s.alive && s.team === this.me.team);
      if (near(b) < TURTLE_NEAR + 8 || mine.some((s) => s !== this.me && near(s) < TURTLE_NEAR + 8)) return -50;
      if (this.foes.some((f) => near(f) < TURTLE_NEAR)) return this.value(p.x, p.y, 'turtle', b) - 4;
      // otherwise somewhere a neighbour will want to crawl
      return this.foes.some((f) => near(f) < 130) && near(b) > 150 ? 11 : -10;
    }
    if (w === 'soap') {
      for (let t = 0; t < 3.4; t += dt) {
        flyProj(p, 0, dt); bounceSoap(m.mask, p, dt);
        if (p.y > m.level || p.x < -100 || p.x > W + 100) return -40;
      }
      return this.value(p.x, p.y, 'soap', b) - 3;
    }
    for (let i = 0; i < 420; i++) {
      flyProj(p, m.wind, dt);
      const n = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 8));
      for (let j = 0; j < n; j++) {
        p.x += (p.vx * dt) / n; p.y += (p.vy * dt) / n;
        if (solid(m.mask, p.x, p.y) || this.foes.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < R + 7)) {
          const val = this.value(p.x, p.y, w, b);
          return w === 'tabasco' ? val * 1.5 - 4 : val;
        }
      }
      if (p.y > m.level || p.x < -400 || p.x > W + 400) return -40 - Math.min(20, Math.abs(p.x) / 200);
    }
    return -40;
  }

  private throws(b: Body, dir: 1 | -1, steps: number, n: number) {
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI * (this.rng() * 1.24 - 0.12), pow = 0.25 + this.rng() * 0.75;
      const r = this.rng();
      const w: WeaponId = r > 0.75 && this.has('melon') ? 'melon' : r > 0.64 && r <= 0.75 && this.has('turtle') ? 'turtle' : r < 0.22 && this.has('soap') ? 'soap' : r < 0.36 && this.skill > 0 && this.has('tabasco') ? 'tabasco' : 'lemon';
      this.offer({ dir, steps, weapon: w, ang, pow, score: this.shot(b, w, ang, pow) - steps * 0.02 });
    }
  }

  /** Rocket flights: straight for a slug, or over some point in the open first. */
  private rocket(b: Body, dir: 1 | -1, steps: number, n: number) {
    const m = this.m;
    for (let i = 0; i < n; i++) {
      const f = this.foes[Math.floor(this.rng() * this.foes.length)];
      const route = [{ x: f.x, y: f.y }];
      if (this.rng() < 0.75) {
        const x = b.x + (f.x - b.x) * (0.2 + this.rng() * 0.9), y = 40 + this.rng() * Math.max(80, f.y - 60);
        if (!free(m.mask, x, y, 20)) continue;
        route.unshift({ x, y });
      }
      const ang = Math.atan2(route[0].y - b.y, route[0].x - b.x) + (this.rng() - 0.5) * 1.2, [mx, my] = muzzle(b, ang);
      if (!free(m.mask, mx, my, 7)) continue;
      const p = { x: mx, y: my, vx: Math.cos(ang) * 170, vy: Math.sin(ang) * 170, ang, want: -1, fuse: ROCKET_FUEL };
      let leg = 0, hit = false;
      for (let q = 0; q < 460 && !hit && p.y < m.level && p.x > -200 && p.x < W + 200; q++) {
        if (leg < route.length - 1 && Math.hypot(route[leg].x - p.x, route[leg].y - p.y) < 45) leg++;
        p.want = heading(route[leg].x - p.x, route[leg].y - p.y);
        flyRocket(p, DT);
        for (let j = 0; j < 2 && !hit; j++) { p.x += (p.vx * DT) / 2; p.y += (p.vy * DT) / 2; hit = solid(m.mask, p.x, p.y) || this.foes.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < R + 6); }
      }
      if (hit) this.offer({ dir, steps, weapon: 'rocket', ang, pow: 1, route, score: this.value(p.x, p.y, 'rocket', b) - 10 - steps * 0.02 });
    }
  }
  /** Steers the flying rocket; call before every step while it is up. */
  drive() {
    const p = this.m.rocket, r = this.best.route;
    if (!p || !r) return;
    if (this.leg < r.length - 1 && Math.hypot(r[this.leg].x - p.x, r[this.leg].y - p.y) < 45) this.leg++;
    this.m.steer(heading(r[this.leg].x - p.x, r[this.leg].y - p.y));
  }

  /** Salt and the hair dryer, for neighbours. */
  private close(b: Body, dir: 1 | -1, steps: number) {
    for (const f of this.foes) {
      const dx = f.x - b.x, dy = f.y - b.y, d = Math.hypot(dx, dy);
      if (d > 200) continue;
      let clear = true;
      for (let q = R + 6; q < d - R - 4; q += 5) if (solid(this.m.mask, b.x + (dx / d) * q, b.y + (dy / d) * q)) clear = false;
      if (!clear) continue;
      const ang = Math.atan2(dy, dx);
      if (this.has('salt')) this.offer({ dir, steps, weapon: 'salt', ang, pow: 1, score: Math.min(f.hp, 50 - d * 0.16) + (f.hp < 38 ? 24 : 0) });
      if (this.has('dryer')) {
        // is there water where the slug would land?
        let x = f.x, y = f.y, vx = Math.cos(ang) * 640, vy = Math.sin(ang) * 640 - 200, wet = false;
        for (let t = 0; t < 3; t += 1 / 30) {
          vy += 620 / 30; x += vx / 30; y += vy / 30;
          if (y > this.m.level) { wet = true; break; }
          if (solid(this.m.mask, x, y)) break;
        }
        this.offer({ dir, steps, weapon: 'dryer', ang, pow: 1, score: wet ? f.hp + 30 : 9 });
      }
    }
  }

  private special() {
    if (this.has('socks')) for (const f of this.foes) {
      let v = 0;
      for (let i = -2; i <= 2; i++) {
        const x = f.x + i * 46;
        let y = -60;
        while (y < this.m.level && !solid(this.m.mask, x, y) && !this.m.slugs.some((s) => s.alive && Math.hypot(s.x - x, s.y - y) < R + 8)) y += 6;
        if (y < this.m.level) v += this.value(x, y, 'sock', this.me);
      }
      this.offer({ dir: 1, steps: 0, weapon: 'socks', ang: 0, pow: 1, at: { x: f.x, y: f.y }, score: v - 6 });
    }
    if (this.skill > 0 && this.has('paw')) for (const f of this.foes) {
      let y = f.y - 46;
      while (y < this.m.level && !solid(this.m.mask, f.x, y + 24) && !solid(this.m.mask, f.x - 22, y + 18) && !solid(this.m.mask, f.x + 22, y + 18) && Math.abs(y - f.y) > 34) y += 6;
      this.offer({ dir: 1, steps: 0, weapon: 'paw', ang: 0, pow: 1, at: { x: f.x, y: f.y }, score: this.value(f.x, y + 14, 'paw', this.me) - 14 });
    }
  }

  private refine() {
    const b0 = this.best;
    if (!['lemon', 'soap', 'tabasco', 'melon', 'turtle'].includes(b0.weapon) || b0.at) return;
    const b: Body = { x: this.me.x, y: this.me.y, ux: this.me.ux, uy: this.me.uy };
    for (let i = 0; i < b0.steps; i++) crawl(this.m.mask, b, b0.dir);
    for (let i = 0; i < 12; i++) {
      const ang = b0.ang + (this.rng() - 0.5) * 0.16, pow = Math.min(1, b0.pow + (this.rng() - 0.5) * 0.1);
      this.offer({ ...b0, ang, pow, score: this.shot(b, b0.weapon, ang, pow) - b0.steps * 0.02 });
    }
  }

  private finish() {
    this.done = true;
    const e = AIM_ERR[this.skill];
    const g = () => (this.rng() + this.rng() + this.rng() - 1.5) / 0.75; // roughly bell-shaped, within ±2
    const b = this.best;
    // a friendly computer does not pull off its very best shot right away
    const calm = this.m.turn < 2 ? 1.6 : 1;
    if (!b.at) { b.ang += g() * e * calm; if (b.route) { const off = [70, 26, 5][this.skill] * calm; b.route = b.route.map((q) => ({ x: q.x + g() * off, y: q.y + g() * off })); } else if (b.weapon !== 'salt' && b.weapon !== 'dryer') b.pow = Math.max(0.15, Math.min(1, b.pow + g() * e * 0.7 * calm)); }
    else if (this.skill < 2) b.at.x += g() * 26;
  }
}
export const blastRadius = (k: string) => BLAST[k].r;
