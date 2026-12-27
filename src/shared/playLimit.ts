/**
 * Play-time limit (used by Tidy the Closet). Counts continuous play inside the game (screen visible). When a round ends
 * (fail or level passed) after more than LIMIT_MS of play, the shell shows a trivia question:
 * a right answer buys another LIMIT_MS, a wrong one starts a BREAK_MS break.
 * Time outside the game or with the screen off doesn't count; IDLE_RESET_MS without play resets it.
 *
 * The game reports a finished round with roundEnded(). The state lives in this browser only
 * (not the score sync), so a refresh can't skip a break.
 */
export const LIMIT_MS = 3 * 60_000;
export const BREAK_MS = 150_000;
export const IDLE_RESET_MS = 5 * 60_000;
/** Longest gap one tick may add, so a sleeping tab or a frozen timer can't jump the clock. */
const MAX_STEP_MS = 2_000;

export interface PlayLimitState {
  /** Continuous play counted so far, in ms. */
  played: number;
  /** Last time play was counted (epoch ms). */
  lastActive: number;
  /** A break runs until this time (epoch ms); 0 = no break. */
  breakUntil: number;
  /** Question ids already asked in this cycle; resets when all were asked. */
  asked: string[];
}

export const INITIAL: PlayLimitState = { played: 0, lastActive: 0, breakUntil: 0, asked: [] };

/** Adds play time for a tick at `now`. */
export function addPlay(s: PlayLimitState, now: number): PlayLimitState {
  const gap = s.lastActive ? now - s.lastActive : 0;
  if (gap > IDLE_RESET_MS) return { ...s, played: 0, lastActive: now };
  return { ...s, played: s.played + Math.max(0, Math.min(gap, MAX_STEP_MS)), lastActive: now };
}

/** Called when time passes without play (map, hidden tab): only resets after a long gap. */
export function idleCheck(s: PlayLimitState, now: number): PlayLimitState {
  return s.lastActive && now - s.lastActive > IDLE_RESET_MS ? { ...s, played: 0, lastActive: 0 } : s;
}

export const onBreak = (s: PlayLimitState, now: number) => s.breakUntil > now;
export const shouldAsk = (s: PlayLimitState, now: number) => !onBreak(s, now) && idleCheck(s, now).played > LIMIT_MS;

/** Two completed solo rounds include two wins in a row, so overlapping reasons only ask once. */
export function shouldAskSolo(s: PlayLimitState, now: number, completedRounds: number) {
  return !onBreak(s, now) && (completedRounds >= 2 || shouldAsk(s, now));
}

export function answeredRight(s: PlayLimitState, now: number): PlayLimitState {
  return { ...s, played: 0, lastActive: now };
}

export function answeredWrong(s: PlayLimitState, now: number): PlayLimitState {
  return { ...s, played: 0, lastActive: 0, breakUntil: now + BREAK_MS };
}

/** Picks the next question id with no repeats until every id was asked. */
export function pickQuestion(s: PlayLimitState, ids: string[], rand = Math.random): { id: string; state: PlayLimitState } {
  let asked = s.asked.filter((a) => ids.includes(a));
  let left = ids.filter((i) => !asked.includes(i));
  if (!left.length) { asked = []; left = ids; }
  const id = left[Math.floor(rand() * left.length)];
  return { id, state: { ...s, asked: [...asked, id] } };
}

// ---- Browser store -------------------------------------------------------------------------

const KEY = 'rgh-local:play-limit:v1';

export function readState(scope?: string): PlayLimitState {
  try {
    const raw = JSON.parse(localStorage.getItem(scope ? `${KEY}:${scope}` : KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
      return { played: num(raw.played), lastActive: num(raw.lastActive), breakUntil: num(raw.breakUntil), asked: Array.isArray(raw.asked) ? raw.asked.filter((a: unknown) => typeof a === 'string') : [] };
    }
  } catch { /* Storage may be blocked. */ }
  return INITIAL;
}

export function writeState(s: PlayLimitState, scope?: string) {
  try { localStorage.setItem(scope ? `${KEY}:${scope}` : KEY, JSON.stringify(s)); } catch { /* Storage may be blocked. */ }
}

export const ROUND_END_EVENT = 'rgh:round-end';

/** Games call this when a round ends (fail or level passed), never mid-round. */
export function roundEnded() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ROUND_END_EVENT));
}
