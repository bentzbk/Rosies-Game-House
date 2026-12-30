/** What the site and the game server (server/src) say to each other. Shared by both, so it has no imports from either. */
import type { Pos } from '../games/chess/rules';

export type Kind = 'chess' | 'slugs';
export type SeatNo = 0 | 1;
/** Chess: seat 0 is White. Slugs: seat 0 is team 0. Seat 0 always moves first. */
export const other = (s: SeatNo): SeatNo => (s === 0 ? 1 : 0);

export const MINUTES = [5, 10, 30];
export const SLUG_MAPS = ['bathroom', 'kitchen', 'living-room', 'yard'];
/** A live Slugs player whose turn it is may be gone this long before the other can claim the win. */
export const AWAY_MS = 60_000;

export const NAME_RULE = /^[\p{L}\p{M}\p{N}](?:[\p{L}\p{M}\p{N} ._'-]{0,18}[\p{L}\p{M}\p{N}])$/u;
export const cleanName = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

export interface NewTable { kind: Kind; live: boolean; minutes?: number; seat?: SeatNo; map?: string }
/** A player as others see them: never their email or Google name. */
export interface Me { id: string; name: string }
/** new: waiting for a yes. ok: allowed in. no: blocked. */
export type Standing = 'new' | 'ok' | 'no';
/** The signed-in player as their own device sees them. Admins decide who gets in. The owners, Ben and Shay, are admins who can all do the same: they also choose the other admins, and nobody can change an owner. */
export interface Mine extends Me { standing: Standing; admin: boolean; owner: boolean; /** The language this person chose, or null if they never did. */ lang?: 'en' | 'he' | null }
/** One line of the admins' list, which nobody else can load. */
export interface Account { id: string; name: string; google: string; email: string; standing: Standing; admin: boolean; owner: boolean; asked: number; seen: number; /** Who said yes or no last, and when. */ decider: string | null; decided: number | null }
/** ok allows, no blocks, forget erases the account; admin and player make and unmake an admin. */
export type Decision = 'ok' | 'no' | 'forget' | 'admin' | 'player';

export type How = 'checkmate' | 'stalemate' | 'draw' | 'agreed' | 'resigned' | 'time' | 'left' | 'won';
export interface Result { winner: SeatNo | -1; how: How }
/** open: waiting for a friend to take the invite. wait: a live rematch, until the other one comes in too. */
export type Phase = 'open' | 'wait' | 'play' | 'over';

export interface TurnRecord<S = unknown, A = unknown> { seat: SeatNo; acts: A[]; state: S }

export interface TableView {
  id: string; kind: Kind; live: boolean; phase: Phase;
  seats: [string | null, string | null];
  here: [boolean, boolean];
  /** How long each player has been gone, in ms (0 when here). */
  away: [number, number];
  turn: number; toMove: SeatNo;
  result: Result | null;
  options: { minutes?: number; map?: string }; seed: number;
  chess?: { pos: Pos; from: number; to: number; moves: string[] };
  /** Live chess: ms left when this was sent. */
  clock?: { left: [number, number]; running: boolean };
  /** Who is offering a draw. */
  draw: SeatNo | null;
  rematch: string | null;
  /** False while a live game has started but the two haven't been in it together yet, so no clock runs. */
  met?: boolean;
}

/** What anyone holding an invite link can see. */
export interface Invite { id: string; kind: Kind; live: boolean; minutes?: number; phase: Phase; from: string; /** They have the game open right now. */ fromHere?: boolean; mySeat: SeatNo | null }

export interface GameRow { id: string; kind: Kind; live: boolean; phase: Phase; opponent: string | null; myTurn: boolean; won: boolean | null; at: number }

export type ToServer =
  | { t: 'hi'; token: string; lang?: 'en' | 'he' }
  /** The phone shows something else now; a new `hi` takes it back. */
  | { t: 'away' }
  | { t: 'move'; n: number; from: number; to: number; promo?: string }
  | { t: 'act'; n: number; acts: unknown[] }
  | { t: 'turn'; n: number; acts: unknown[]; state: unknown; over?: { winner: SeatNo | -1 } }
  | { t: 'resign' } | { t: 'draw'; yes: boolean } | { t: 'claim' } | { t: 'rematch' };

export type ToClient =
  | { t: 'table'; seat: SeatNo; table: TableView; slugs?: SlugsStart }
  | { t: 'act'; acts: unknown[] }
  | { t: 'turn'; turn: TurnRecord; table: TableView }
  | { t: 'no'; why: string }
  | { t: 'gone' };

/** Where a Slugs game stands: the state now, and the latest turn with the state before it, so it can be played back. */
export interface SlugsStart { turn: number; state: unknown; last: (TurnRecord & { before: unknown }) | null }
