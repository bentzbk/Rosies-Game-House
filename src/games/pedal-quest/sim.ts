/**
 * Bike physics for Shay's Bike Errands: a rigid frame on two spring-loaded wheels over a smooth heightfield,
 * a driven rear wheel with a traction limit, lean torque, and a head that must not touch the ground.
 * y points down (screen coordinates); a positive angle turns the bike clockwise (nose down).
 */
import type { Level } from './levels';

export const WHEEL_R = 0.36;
export const WHEEL_BASE = 0.62; // each wheel this far in front of / behind the frame centre
const WHEEL_DROP = 0.46;
const HEAD: [number, number] = [0.12, -1.02];
export const HEAD_R = 0.24;
const G = 20;
const K = 1500;
const C = 46;
const INERTIA = 0.55;
const DRIVE = 15;
const VMAX = 13;
const MU = 1.3;
const PICKUP_R = 1.25;

export interface Input { gas: number; lean: number; jump?: boolean } // gas -1..1 (down = brake/reverse), lean -1..1 (+ = nose down)

export class Ride {
  x = 0; y = 0; vx = 0; vy = 0; a = 0; w = 0;
  wheelRot = 0; crank = 0;
  dead = false; won = false; t = 0;
  got = new Set<number>();
  grounded = [false, false];
  airTime = 0;
  jumpCd = 0;
  boost = 0;
  flipAcc = 0;
  flips = 0;
  /** latest event for the UI: 'star' | 'crash' | 'win' | 'checkpoint' | 'land' */
  events: string[] = [];
  checkpoint = 0;

  constructor(public lv: Level, startX = 0, got?: Set<number>) {
    this.x = startX;
    this.y = lv.h(startX) - WHEEL_R - WHEEL_DROP;
    if (got) this.got = new Set(got);
  }

  private world(lx: number, ly: number): [number, number] {
    const c = Math.cos(this.a), s = Math.sin(this.a);
    return [this.x + lx * c - ly * s, this.y + lx * s + ly * c];
  }
  wheelPos(i: number): [number, number] { return this.world(i === 0 ? -WHEEL_BASE : WHEEL_BASE, WHEEL_DROP); }
  headPos(): [number, number] { return this.world(HEAD[0], HEAD[1]); }

  step(dt: number, inp: Input) {
    if (this.dead || this.won) return;
    const lv = this.lv;
    let fx = 0, fy = G, tau = 0;
    let anyGround = false;
    for (let i = 0; i < 2; i++) {
      const [cx, cy] = this.wheelPos(i);
      const s = lv.slope(cx);
      const kk = Math.sqrt(1 + s * s);
      let pen = cy + WHEEL_R * kk - lv.h(cx);
      this.grounded[i] = pen > 0;
      if (pen <= 0) continue;
      anyGround = true;
      pen = Math.min(pen, 0.42);
      const nx = s / kk, ny = -1 / kk;
      const tx = 1 / kk, ty = s / kk;
      const rx = cx - this.x, ry = cy - this.y;
      const vpx = this.vx - this.w * ry, vpy = this.vy + this.w * rx;
      const vn = vpx * nx + vpy * ny;
      const vt = vpx * tx + vpy * ty;
      const Fn = Math.max(0, K * pen - C * vn);
      let Ft = -0.35 * vt;
      if (i === 0) {
        if (inp.gas > 0) Ft += inp.gas * DRIVE * Math.max(0, 1 - vt / VMAX);
        else if (inp.gas < 0) Ft += vt > 0.8 ? -Math.min(vt * 9, 16) * -inp.gas : inp.gas * 7 * Math.max(0, 1 + vt / 4);
      } else if (inp.gas < 0 && vt > 0.8) Ft += -Math.min(vt * 9, 16) * -inp.gas;
      const lim = MU * Fn;
      Ft = Math.max(-lim, Math.min(lim, Ft));
      const Fx = Fn * nx + Ft * tx, Fy = Fn * ny + Ft * ty;
      fx += Fx; fy += Fy;
      tau += rx * Fy - ry * Fx;
      if (i === 0) this.wheelRot += (vt / WHEEL_R) * dt;
    }
    if (this.grounded[1] && !this.grounded[0]) this.wheelRot += 0;
    this.jumpCd = Math.max(0, this.jumpCd - dt);
    if (inp.jump && anyGround && this.jumpCd <= 0) {
      // bunny hop / launch: straight up from the frame's own up direction
      this.vy -= 8.5 * Math.cos(this.a); this.vx += 8.5 * Math.sin(this.a) * 0.6; this.jumpCd = 0.45; this.events.push('jump');
    }
    tau += inp.lean * 10;
    if (!anyGround) tau -= this.w * 0.7; // a little air damping so flips are controllable
    this.vx += fx * dt;
    this.vy += fy * dt;
    this.w += (tau / INERTIA) * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.a += this.w * dt;
    this.t += dt;
    this.crank += (Math.hypot(this.vx, this.vy) * dt) / 1.4;
    if (anyGround) {
      if (this.airTime > 0.7) this.events.push('land');
      if (this.boost > 0 && this.airTime > 0) { this.vx = Math.min(this.vx + this.boost * 2, 20); this.events.push('boost'); this.boost = 0; }
      this.airTime = 0; this.flipAcc = 0;
    } else {
      this.airTime += dt;
      if (this.airTime > 0.25) {
        this.flipAcc += this.w * dt;
        if (Math.abs(this.flipAcc) >= Math.PI * 2 * 0.92) { this.flipAcc -= Math.sign(this.flipAcc) * Math.PI * 2; this.flips++; this.boost++; this.events.push('flip'); }
      }
    }

    // head touching the ground: crash
    const [hx, hy] = this.headPos();
    if (hy + HEAD_R > lv.h(hx) + 0.02) { this.dead = true; this.events.push('crash'); return; }
    if (this.y > 40) { this.dead = true; this.events.push('crash'); return; }
    // stars
    for (let i = 0; i < lv.stars.length; i++) {
      if (this.got.has(i)) continue;
      const st = lv.stars[i];
      if (Math.hypot(st.x - this.x, st.y - this.y) < PICKUP_R) { this.got.add(i); this.events.push('star'); }
    }
    // checkpoints
    for (let i = 0; i < lv.checkpoints.length; i++) {
      if (i + 1 > this.checkpoint && this.x >= lv.checkpoints[i]) { this.checkpoint = i + 1; this.events.push('checkpoint'); }
    }
    if (this.x >= lv.length) { this.won = true; this.events.push('win'); }
  }
}

/** Simple autopilot used by the check script: gas on, hold the bike parallel to the ground. */
export function autopilot(r: Ride): Input {
  const lv = r.lv;
  const target = Math.atan(lv.slope(r.x + (r.grounded[0] || r.grounded[1] ? 0.3 : r.vx * 0.35)));
  let err = target - r.a;
  err = Math.atan2(Math.sin(err), Math.cos(err));
  const lean = Math.max(-1, Math.min(1, err * 2.2 - r.w * 0.45));
  return { gas: 1, lean };
}