import type { Players } from './players';
import type { Table } from './table';

export interface Env {
  PLAYERS: DurableObjectNamespace<Players>;
  TABLES: DurableObjectNamespace<Table>;
  /** Where the site is. Anyone who opens a page at this server's own address is sent there, so links from the trial keep working. */
  HOME?: string;
  /** The site's Google sign-in client. It is public by nature: Google puts it in the address of its sign-in page. */
  GOOGLE_CLIENT?: string;
  /** Google addresses that own the site, separated by commas; `:he` after one starts that person in Hebrew. A secret, so it is never in the repository. */
  OWNERS?: string;
  /** The home lists' Firebase project. Whoever its own rules let read the lists can get alerts about new shopping items. */
  LISTS_PROJECT?: string;
  /** Tests only: how often, in milliseconds, the line to the phone at home gets a word. */
  LINE_MS?: string;
  /** Tests only: the address of a pretend Google (server/test/fake-google.mjs). */
  FAKE_GOOGLE?: string;
}

/** A refusal the player should read. */
export class Refuse extends Error { constructor(public status: number, message: string) { super(message); } }
export type Answer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };
/** Errors lose their type on the way out of a Durable Object, so refusals travel as plain values. */
export async function answer<T>(f: () => T | Promise<T>): Promise<Answer<T>> {
  try { return { ok: true, value: await f() }; } catch (e) {
    if (e instanceof Refuse) return { ok: false, status: e.status, error: e.message };
    throw e;
  }
}
export function open<T>(a: Answer<T>): T { if (a.ok === false) throw new Refuse(a.status, a.error); return a.value; }

// Players and friends are in Israel, so keep the data near there wherever the first request comes from.
const near = { locationHint: 'eeur' };
export const players = (env: Env) => env.PLAYERS.get(env.PLAYERS.idFromName('all'), near);
export const table = (env: Env, id: string) => env.TABLES.get(env.TABLES.idFromName(id), near);

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newId = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => LETTERS[b % LETTERS.length]).join('');
