/** Two test players for check-rosie-walk.ts: `skill` 1 is sharp, 0 is a distracted person on a phone. */
import { BARK_R, apart, bark, burrowAt, bushAt, go, land, mudAt, newPlay, stepPlay, steps, type Play } from '../src/games/rosie-walk/bones';
import { AURA, newWalk, playDone, press, release, stepWalk, stop, type Moment, type Walk } from '../src/games/rosie-walk/walk';
import { H, W, blocked, mulberry32, walkCost } from '../src/games/rosie-walk/world';

const FOUR = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function playDog(id: number, seed: number, skill: number): Play {
  const a = newPlay(id, seed), rnd = mulberry32(seed + 5), dt = 1 / 60;
  let think = 0, mx = 0, my = 0, see = 0, goal = -1;
  go(a);
  while (a.phase !== 'end' && a.t < 180) {
    think -= dt;
    see = a.puff > 0 ? see + dt : 0;
    if (a.phase === 'go' && think <= 0) {
      think = skill ? 0.06 : 0.22;
      const { p, o } = a, x = Math.round(p.tx), y = Math.round(p.ty), GW = a.gw;
      let best = 1e9;
      // stays with a bone until it is gone
      if (goal >= 0 && (!a.bones.some((b) => b.y * GW + b.x === goal))) goal = -1;
      if (goal < 0) for (const b of a.bones) {
        const k = b.y * GW + b.x, way = steps(a, b.x, b.y), mine = way[y * GW + x], s = mine + (skill && way[o.ty * GW + o.tx] * 1.1 < mine ? 3 : 0) - (skill && b.gold ? 2 : 0);
        if (s < best) { best = s; goal = k; }
      }
      const mx0 = mx, my0 = my, flee = see > (skill ? 0.2 : 0.6) && apart(a) < a.dog.loud + 0.3;
      const to = goal >= 0 ? steps(a, goal % GW, Math.floor(goal / GW)) : null;
      let bd = 1e9;
      mx = my = 0;
      for (const [i, j] of FOUR) {
        if (bushAt(a, x + i, y + j)) continue;
        const v = flee ? -Math.hypot(x + i - o.x, y + j - o.y) : to ? to[land(a, x + i, y + j).y * GW + land(a, x + i, y + j).x] + (mudAt(a, x + i, y + j) ? 1 : 0) : 9;
        if (v < bd || (v === bd && i === mx0 && j === my0)) { bd = v; mx = i; my = j; }
      }
      if (!flee && y * GW + x === goal) { mx = mx0; my = my0; } // already stepping onto it
      if ((p.x !== p.tx || p.y !== p.ty) && burrowAt(a, p.tx, p.ty)) { mx = p.fx; my = p.fy; } // going down a burrow
      if (!skill && rnd() < 0.2) { const [i, j] = FOUR[Math.floor(rnd() * 4)]; mx = i; my = j; }
      if (!skill && rnd() < 0.1) mx = my = 0;
      if (apart(a) < BARK_R - 0.2 && p.wait <= 0 && o.bones > 0 && o.safe <= 0 && (skill || rnd() < 0.08)) bark(a);
    }
    stepPlay(a, dt, mx, my);
  }
  return a;
}

export interface Run { w: Walk; moments: number; bad: number; time: number }
export function playWalk(i: number, seed: number, skill: number): Run {
  const w = newWalk(i, seed), rnd = mulberry32(seed * 3 + 11), dt = 1 / 60;
  const gauss = () => rnd() + rnd() + rnd() - 1.5;
  let map: Int32Array | null = null, leg = -1, plays = 0, time = 0, moments = 0, bad = 0, cur: Moment | null = null, at = 0, aim = 0, dir: readonly [number, number] = [0, 0], tile = -1, idle = 0, seen = new Map<number, number>();
  for (; w.status === 'play' && time < 400; time += dt) {
    if (w.meet) {
      const a = playDog(w.meet.id, seed * 7 + ++plays, skill);
      playDone(w, a.won ? 'won' : 'lost');
      continue;
    }
    const m = w.moment;
    if (m && !m.done) {
      if (m !== cur) { cur = m; moments++; at = 0.35 + (skill ? 0.35 : 0.6) + rnd() * 0.3; aim = gauss() * (skill ? 0.05 : 0.16); }
      const mid = (m.a + m.b) / 2, sp = w.def.needle;
      if (m.kind === 'trash') {
        if (m.t >= at && Math.abs(m.needle + aim * sp - mid) < 0.02 * sp) { press(w); at = m.t + 0.3; aim = gauss() * (skill ? 0.05 : 0.16); }
      } else if (!m.holding && m.t >= at) press(w);
      else if (m.holding && m.needle >= mid + aim * sp) { release(w); at = m.t + 0.25; aim = gauss() * (skill ? 0.05 : 0.16); }
    }
    let go: readonly [number, number] = [0, 0];
    if (!m) {
      if (leg !== w.leg || !map) { leg = w.leg; map = walkCost(stop(w)); tile = -1; seen = new Map(); }
      const x = Math.floor(w.b.tx), y = Math.floor(w.b.ty), k = y * W + x;
      if (k !== tile && Math.abs(w.b.tx - w.b.x) + Math.abs(w.b.ty - w.b.y) < 0.35) { // as a person turns: on reaching the corner
        tile = k;
        seen.set(k, (seen.get(k) ?? 0) + 1);
        let best = 1e12;
        for (const d of FOUR) {
          const n = (y + d[1]) * W + x + d[0];
          if (blocked(x + d[0], y + d[1]) || y + d[1] >= H) continue;
          let c = map[n] * 10 - (d === dir ? 1 : 0) + (seen.get(n) ?? 0) * 25;
          // the sharp bot prefers to walk round the red circles
          if (skill) for (const z of [...w.trash, ...w.kids]) if (!z.gone && Math.hypot(z.x - x - d[0] - 0.5, z.y - y - d[1] - 0.5) < AURA.kid + 0.4) c += 18;
          if (c < best) { best = c; dir = d; }
        }
        idle = skill ? 0 : rnd() < 0.2 ? 0.25 : 0;
      }
      idle -= dt;
      if (idle <= 0) go = dir;
    }
    for (const e of stepWalk(w, dt, go[0], go[1])) if (e.k === 'bad') bad++;
  }
  return { w, moments, bad, time };
}