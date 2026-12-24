/**
 * Slugs between two devices. Each device runs the whole match itself; only what a player did in a turn travels,
 * plus the state it left behind. This file says what the shared online table looks like to Slugs, cuts a turn into
 * pieces to send while it is being played (live games), and keeps track of the other player's turn being shown.
 */
import { playActs, type Act, type Match, type State } from './sim';

export interface TurnRecord { seat: 0 | 1; acts: Act[]; state: State }
/** Same shape as OnlineTable in src/online/table.ts. */
export interface SlugsTable {
  seat: 0 | 1;
  names: [string, string];
  live: boolean;
  seed: number;
  options: { map: string };
  start: { turn: number; state: State | null; last: (TurnRecord & { before: State | null }) | null };
  stream(acts: Act[]): void;
  endTurn(t: { acts: Act[]; state: State; over?: { winner: 0 | 1 | -1 } }): void;
  listen(h: { acts(a: Act[]): void; turn(t: TurnRecord): void }): () => void;
}

/** Hands out what has been done since the last call, ending with how far the turn has got. */
export class Sender {
  private i = 0;
  private k = 0;
  next(m: Match): Act[] {
    const out: Act[] = [];
    for (; this.i < m.acts.length; this.i++, this.k = 0) {
      const a = m.acts[this.i];
      if (a.a !== 'm') { out.push(a); continue; }
      if (a.k > this.k) out.push({ ...a, n: a.n + this.k, k: a.k - this.k });
      if (this.i === m.acts.length - 1) { this.k = a.k; break; } // still being held, perhaps
    }
    out.push({ n: m.turnTick, a: 'z' });
    return out;
  }
}

/** The other player's turn, as far as it has reached this device. */
export class Watch {
  acts: Act[] = [];
  /** Ticks before this one are known. */
  upto = 0;
  final: TurnRecord | null = null;
  /** Live only: a short run-up is kept in hand, so that an uneven connection doesn't show as stutter. */
  private filling = true;

  add(acts: Act[]) {
    if (!Array.isArray(acts) || this.final) return;
    for (const a of acts) if (a && typeof a === 'object' && Number.isFinite(a.n)) { if (a.a === 'z') this.upto = Math.max(this.upto, a.n); else if (this.acts.length < 20000) this.acts.push(a); }
  }
  finish(t: TurnRecord) {
    this.acts = []; this.upto = 0;
    this.add(t.acts);
    this.final = t;
  }
  /** Plays one tick if it is known. 'wait' = nothing more has come in, 'done' = the turn is through (or went astray). */
  tick(m: Match): 'played' | 'wait' | 'done' {
    if (!this.final) {
      if (m.turnTick >= this.upto) this.filling = true; else if (this.upto - m.turnTick >= 24) this.filling = false;
      if (this.filling) return 'wait';
    } else if (m.turnTick >= this.upto) return 'done';
    playActs(m, this.acts);
    m.step();
    return 'played';
  }
  /** Ticks until the next thing happens. */
  idle(m: Match) {
    let n = this.upto;
    for (const a of this.acts) if (a.n >= m.turnTick && a.n < n) n = a.n; else if (a.a === 'm' && a.n + a.k > m.turnTick && a.n < m.turnTick) return 0;
    return n - m.turnTick;
  }
  get shot() { return this.acts.find((a) => a.a === 'f') as Extract<Act, { a: 'f' }> | undefined; }
}
