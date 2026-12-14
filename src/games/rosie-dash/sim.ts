/** Rosie Dash physics: a heightfield with momentum, slope speed, loops, springs, bones and cats. */
import type { Level } from './levels';

export interface Input { dir: number; jump: boolean; spin: boolean }
export const G = 30, ACC = 14, TOP = 11, JUMP_V = 10.5, SLOPE_G = 24;

export class Run {
  x = 3; y = 0; vx = 0; vy = 0; grounded = true; rolling = false; face = 1;
  t = 0; dead = false; won = false; bones = 0; total = 0; hurt = 0; got = new Set<number>();
  inLoop = -1; loopA = 0; loopS = 0; loopDir = 1; checkpoint = -1;
  killed = new Set<number>(); catX: number[]; catDir: number[]; scatter: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  events: string[] = []; jumpHeld = false; spinCool = 0; springCool = 0; combo = 0; deadAt = 0;
  constructor(public lv: Level, startX = 3, got?: Set<number>, bones = 0) {
    this.x = startX; this.y = this.h(startX); this.bones = bones; if (got) this.got = new Set(got);
    this.catX = lv.cats.map((c) => c.ox); this.catDir = lv.cats.map(() => -1);
    this.total = lv.bones.length;
  }
  h(px: number): number {
    const lv = this.lv;
    for (const [a, b] of lv.gaps) if (px > a + 0.05 && px < b - 0.05) return -99;
    const f = px / lv.step, i = Math.floor(f);
    const a = lv.ground[Math.max(0, Math.min(lv.ground.length - 1, i))], b = lv.ground[Math.max(0, Math.min(lv.ground.length - 1, i + 1))];
    return a + (b - a) * (f - i);
  }
  slope(px: number) { const a = this.h(px - 0.2), b = this.h(px + 0.2); return a < -50 || b < -50 ? 0 : (b - a) / 0.4; }
  get spinning() { return this.rolling || !this.grounded; }
  get speed() { return this.inLoop >= 0 ? this.loopS : Math.hypot(this.vx, this.vy); }
  die() { if (this.dead) return; this.dead = true; this.deadAt = this.t; this.events.push('die'); }
  hit() {
    if (this.hurt > 0 || this.dead) return;
    if (this.bones === 0) { this.die(); return; }
    const n = Math.min(this.bones, 10);
    for (let i = 0; i < n; i++) this.scatter.push({ x: this.x, y: this.y + 1, vx: (Math.random() - 0.5) * 12, vy: 6 + Math.random() * 6, t: 3 });
    this.bones = 0; this.hurt = 1.6; this.vy = 7; this.vx = -this.face * 4; this.grounded = false; this.inLoop = -1; this.events.push('hurt');
  }
  step(dt: number, inp: Input) {
    if (this.dead || this.won) return;
    this.t += dt; if (this.hurt > 0) this.hurt -= dt; if (this.spinCool > 0) this.spinCool -= dt; if (this.springCool > 0) this.springCool -= dt;
    const lv = this.lv;
    if (inp.dir) this.face = inp.dir;
    if (this.inLoop >= 0) this.stepLoop(dt); else this.stepFree(dt, inp);
    // pickups
    const cy = this.y + 0.6;
    lv.bones.forEach((b, i) => { if (!this.got.has(i) && Math.abs(b.x - this.x) < 1.05 && Math.abs(b.y - cy) < 1.2) { this.got.add(i); this.bones++; this.events.push('bone'); } });
    for (const s of this.scatter) { s.vy -= G * dt; s.x += s.vx * dt; s.y += s.vy * dt; const gy = this.h(s.x); if (s.y < gy && gy > -50) { s.y = gy; s.vy = Math.abs(s.vy) * 0.55; } s.t -= dt;
      if (s.t > 2.2 && s.t < 2.9 && Math.hypot(s.x - this.x, s.y - cy) < 1.1 && this.hurt <= 0) { s.t = 0; this.bones++; this.events.push('bone'); } }
    this.scatter = this.scatter.filter((s) => s.t > 0);
    // springs
    for (const s of lv.springs) if (this.springCool <= 0 && Math.abs(this.x - s.x) < 0.8 && this.y - this.h(s.x) < 1.2 && this.y - this.h(s.x) > -0.5 && this.inLoop < 0) {
      if (s.kind === 'up') { this.vy = 17; this.grounded = false; this.rolling = false; } else { this.vx = Math.max(this.vx, 17); this.vy = Math.max(this.vy, 0); }
      this.events.push('spring'); this.springCool = 0.4;
    }
    // cats
    lv.cats.forEach((c, i) => {
      if (this.killed.has(i)) return;
      this.catX[i] += this.catDir[i] * 1.6 * dt;
      if (this.catX[i] < c.ox - c.range) this.catDir[i] = 1; else if (this.catX[i] > c.ox + c.range) this.catDir[i] = -1;
      const dx = this.x - this.catX[i], dy = (this.y + 0.6) - (this.h(this.catX[i]) + 0.55);
      if (Math.hypot(dx, dy) < 1.15) {
        if (this.spinning) { this.killed.add(i); this.events.push('cat'); if (!this.grounded) { this.vy = Math.max(8, this.vy * -0.4); this.combo++; } }
        else this.hit();
      }
    });
    if (this.grounded) this.combo = 0;
    if (this.y < -12) this.die();
    if (this.x > lv.length && !this.won) { this.won = true; this.events.push('win'); }
    if (this.x < 1) { this.x = 1; if (this.vx < 0) this.vx = 0; }
  }
  stepLoop(dt: number) {
    const L = this.lv.loops.find((l) => Math.abs(l.x - this.loopX) < 0.01)!;
    this.loopS = Math.max(6, this.loopS - 0.5 * dt);
    this.loopA += (this.loopS / L.r) * dt;
    const gy = this.h(L.x);
    this.x = L.x + Math.sin(this.loopA) * L.r; this.y = gy + L.r - Math.cos(this.loopA) * L.r;
    this.rolling = true;
    if (this.loopA >= Math.PI * 2) { this.inLoop = -1; this.x = L.x + 0.02; this.y = gy; this.vx = this.loopS; this.vy = 0; this.loopX = -1; this.rolling = false; this.events.push('loop'); }
  }
  loopX = -1;
  stepFree(dt: number, inp: Input) {
    const lv = this.lv;
    if (Math.abs(this.vx) > 15.5) this.vx = Math.sign(this.vx) * (Math.abs(this.vx) - 10 * dt);
    if (this.grounded) {
      const s = this.slope(this.x), sn = s / Math.sqrt(1 + s * s);
      this.vx -= sn * SLOPE_G * dt * (this.rolling ? 1.25 : 1);
      if (inp.spin && this.spinCool <= 0 && Math.abs(this.vx) < 6) { this.vx += this.face * 7; this.spinCool = 0.5; }
      this.rolling = inp.spin && Math.abs(this.vx) > 1.2;
      if (inp.dir && !this.rolling) {
        if (Math.sign(this.vx) === inp.dir || Math.abs(this.vx) < 0.1) { if (Math.abs(this.vx) < TOP) this.vx += inp.dir * ACC * dt; }
        else this.vx += inp.dir * ACC * 2.4 * dt;
      } else { const fr = (this.rolling ? 1.5 : 5.5) * dt; this.vx = Math.abs(this.vx) <= fr ? 0 : this.vx - Math.sign(this.vx) * fr; }
      if (inp.jump && !this.jumpHeld) { this.vy = JUMP_V + Math.abs(sn) * 0; this.grounded = false; this.rolling = false; this.events.push('jump'); }
      else {
        const ox = this.x, os = s;
        this.x += this.vx * dt;
        for (const l of lv.loops) if (this.vx >= 8.5 && ox < l.x && this.x >= l.x && Math.abs(this.y - this.h(l.x)) < 0.4) { this.inLoop = 0; this.loopX = l.x; this.loopA = 0; this.loopS = Math.abs(this.vx); this.x = l.x; this.events.push('loopin'); return; }
        const ny = this.h(this.x), ns = this.slope(this.x);
        const curv = (ns - os) / Math.max(1e-3, Math.abs(this.vx * dt));
        if (ny < this.y - 0.5 || (curv < 0 && this.vx * this.vx * -curv > G * 1.1 && ns < os - 0.02)) { this.grounded = false; this.vy = ny < -50 ? 0 : ns * this.vx; this.rolling = false; }
        else this.y = ny;
      }
    } else {
      if (inp.dir) this.vx += inp.dir * 9 * dt * (Math.abs(this.vx) < TOP || Math.sign(this.vx) !== inp.dir ? 1 : 0);
      if (!inp.jump && this.vy > 4 && this.jumpHeld) this.vy = 4;
      this.vy -= G * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      const gy = this.h(this.x);
      if (this.vy <= 0 && this.y <= gy && gy > -50 && this.y > gy - 1.2) { this.y = gy; this.grounded = true; this.vy = 0; this.events.push('land'); }
    }
    this.jumpHeld = inp.jump;
  }
}

/** Simple bot: run right, jump gaps and cats, hold spin on downhills. */
export function bot(r: Run): Input {
  const lv = r.lv;
  let jump = false;
  const look = Math.max(1.5, Math.abs(r.vx) * 0.33);
  if (r.grounded && r.inLoop < 0) {
    for (const [a] of lv.gaps) if (a - r.x > 0 && a - r.x < look + 0.4) jump = true;
    lv.cats.forEach((c, i) => { if (!r.killed.has(i)) { const d = r.catX[i] - r.x; if (d > 0 && d < 2.6 + Math.abs(r.vx) * 0.12) jump = true; } });
  }
  // keep the jump held while rising so it is a full jump
  if (!r.grounded && r.vy > 0 && r.jumpHeld) jump = true;
  return { dir: 1, jump, spin: false };
}