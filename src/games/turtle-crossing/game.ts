/**
 * One level being played: what a tap does, the trips made so far, and the clock for what is moving.
 * No DOM and no drawing (scene.ts draws it), so the check script can play it too.
 */
import { LEVELS, starsFor, type Level } from './levels';
import { SIZE } from './logic';
import { dangers, idsAt, paddle, refuse, sizeOf, solve, solved, start, type Move, type Place, type State, type Trouble } from './logic';

export type Phase = 'idle' | 'paddle' | 'oops' | 'lost' | 'won';
export type Event = 'board' | 'leave' | 'no' | 'go' | 'land' | 'chase' | 'munch' | 'lost' | 'won' | 'undo';
/** Why a tap did nothing, for the line under the picture. */
export type Note = 'other-side' | 'stone-full' | 'hint' | null;

export const TIMES = { near: 1.15, stone: 0.8, oops: 0.55, act: 2.3 };

export interface Saved { level: number; states: State[]; hinted: boolean }

export class Game {
  readonly lv: Level;
  readonly level: number;
  /** Every state so far; the last one is now. */
  states: State[];
  aboard: number[] = [];
  phase: Phase = 'idle';
  /** Seconds into the phase. */
  time = 0;
  move: Move | null = null;
  trouble: Trouble | null = null;
  hinted = false;
  hint: Move | null = null;
  note: Note = null;
  /** Someone who was tapped and can't come, for a little shake. */
  shook = { who: -1, at: -9 };
  clock = 0;
  onEvent: (e: Event) => void = () => {};

  constructor(level: number, saved?: Saved | null) {
    this.level = level; this.lv = LEVELS[level];
    this.states = [start(this.lv)];
    if (saved && saved.level === level) { this.states = saved.states; this.hinted = saved.hinted; }
  }

  get now(): State { return this.states[this.states.length - 1]; }
  get trips() { return this.states.length - 1; }
  get stars() { return starsFor(this.lv, this.trips, this.hinted); }
  /** Who would get whom if he paddled off now. */
  get dangers(): Trouble[] {
    if (this.phase !== 'idle') return [];
    return dangers(this.lv, idsAt(this.now, this.now.float).filter((i) => !this.aboard.includes(i)), this.now.float);
  }

  /** Someone was tapped: on or off the float. The float makes room by putting ashore whoever boarded first. */
  tap(i: number) {
    if (this.phase !== 'idle') return;
    this.note = null;
    if (this.now.at[i] !== this.now.float) { this.note = 'other-side'; this.shook = { who: i, at: this.clock }; this.onEvent('no'); return; }
    if (this.aboard.includes(i)) { this.aboard = this.aboard.filter((x) => x !== i); this.onEvent('leave'); return; }
    const next = [...this.aboard];
    while (next.length && sizeOf(this.lv, next) + SIZE[this.lv.cast[i]] > this.lv.seats) next.shift();
    this.aboard = [...next, i];
    this.onEvent('board');
  }

  can(to: Place) { return this.phase === 'idle' ? refuse(this.lv, this.now, { load: this.aboard, to }) : 'same'; }

  go(to: Place) {
    if (this.phase !== 'idle') return;
    const no = this.can(to);
    if (no) { if (no === 'stone') this.note = 'stone-full'; this.onEvent('no'); return; }
    this.note = null; this.hint = null;
    this.move = { load: [...this.aboard], to };
    this.trouble = paddle(this.lv, this.now, this.move).trouble;
    this.phase = 'paddle'; this.time = 0;
    this.onEvent('go');
  }

  /** One trip back; after a mishap, back to just before it. */
  undo() {
    if (this.phase === 'oops' || this.phase === 'lost') { this.settle(this.move?.load ?? []); this.onEvent('undo'); return; }
    if (this.phase !== 'idle' || (!this.trips && !this.aboard.length)) return;
    if (this.trips) this.states = this.states.slice(0, -1);
    this.settle([]);
    this.onEvent('undo');
  }

  restart() {
    if (this.phase === 'paddle') return;
    this.states = [start(this.lv)]; this.hinted = false;
    this.settle([]);
    this.onEvent('undo');
  }

  private settle(aboard: number[]) { this.aboard = [...aboard]; this.phase = 'idle'; this.time = 0; this.move = null; this.trouble = null; this.hint = null; this.note = null; }

  /** Shows the next trip on the shortest way from here. */
  help() {
    if (this.phase !== 'idle') return;
    const way = solve(this.lv, this.now);
    if (!way?.length) return;
    this.hinted = true; this.hint = way[0]; this.note = 'hint'; this.aboard = [];
    this.onEvent('leave');
  }

  /** Seconds the paddle under way takes. */
  get span() { return this.move && (this.move.to === 'stone' || this.now.float === 'stone') ? TIMES.stone : TIMES.near; }

  tick(dt: number) {
    this.clock += dt; this.time += dt;
    if (this.phase === 'paddle' && this.move) {
      if (this.trouble && this.time >= TIMES.oops) { this.phase = 'oops'; this.time = 0; this.onEvent(this.trouble.eater === 'rosie' ? 'chase' : 'munch'); }
      else if (!this.trouble && this.time >= this.span) {
        this.states = [...this.states, paddle(this.lv, this.now, this.move).state];
        this.settle([]);
        if (solved(this.now)) { this.phase = 'won'; this.onEvent('won'); } else this.onEvent('land');
      }
    } else if (this.phase === 'oops' && this.time >= TIMES.act) { this.phase = 'lost'; this.time = 0; this.onEvent('lost'); }
  }

  save(): Saved | null { return this.phase === 'won' || !this.trips ? null : { level: this.level, states: this.states, hinted: this.hinted }; }
}

/** A saved game is only trusted if it can be played again, trip by trip. */
export function readSaved(x: unknown): Saved | null {
  const s = x as Saved | null;
  if (!s || typeof s !== 'object' || !Number.isInteger(s.level) || !LEVELS[s.level] || !Array.isArray(s.states) || s.states.length < 2 || s.states.length > 999) return null;
  const lv = LEVELS[s.level];
  let now = start(lv);
  const states = [now];
  for (const raw of s.states.slice(1)) {
    if (!raw || !Array.isArray(raw.at) || raw.at.length !== lv.cast.length) return null;
    const m: Move = { load: now.at.flatMap((p, i) => (raw.at[i] !== p ? [i] : [])), to: raw.float };
    if (refuse(lv, now, m)) return null;
    const p = paddle(lv, now, m);
    if (p.trouble || p.state.at.some((v, i) => v !== raw.at[i])) return null;
    now = p.state; states.push(now);
  }
  return solved(now) ? null : { level: s.level, states, hinted: s.hinted === true };
}
