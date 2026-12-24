import { DurableObject } from 'cloudflare:workers';
import { NAME_RULE, cleanName, nameKey, type GameRow, type Kind, type Me, type Phase, type SeatNo } from '../../src/online/protocol';
import { Refuse, answer, newId, type Env } from './env';

const DAY = 86_400_000;
const SESSION_DAYS = 180;
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
const utf = (s: string) => new TextEncoder().encode(s);
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', utf(s)));

/** The browser has already stretched the password (src/online/api.ts), so what arrives is never the password itself. */
async function lock(key: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', utf(key), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: 20_000 }, k, 256));
}
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export interface Summary { id: string; kind: Kind; live: boolean; phase: Phase; ids: [string | null, string | null]; toMove: SeatNo; winner: SeatNo | -1 | null }

/** One object for everybody: who the players are, who is signed in, and each player's list of games. */
export class Players extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const q of [
      'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, norm TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, seen INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, kind TEXT NOT NULL, live INTEGER NOT NULL, phase TEXT NOT NULL, a TEXT, b TEXT, tomove INTEGER NOT NULL, winner INTEGER, at INTEGER NOT NULL)',
      'CREATE INDEX IF NOT EXISTS games_a ON games (a, at)', 'CREATE INDEX IF NOT EXISTS games_b ON games (b, at)',
      'CREATE TABLE IF NOT EXISTS tries (key TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)',
    ]) ctx.storage.sql.exec(q);
  }
  private rows(q: string, ...a: (string | number | null)[]) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }

  /** At most `max` of something per `ms`. */
  private limit(key: string, max: number, ms: number, why: string) {
    const now = Date.now();
    this.rows('DELETE FROM tries WHERE until < ?', now);
    const r = this.rows('SELECT n FROM tries WHERE key = ?', key)[0];
    if (r && r.n >= max) throw new Refuse(429, why);
    this.rows('INSERT INTO tries (key, n, until) VALUES (?, 1, ?) ON CONFLICT (key) DO UPDATE SET n = n + 1', key, now + ms);
  }
  private async session(uid: string) {
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const now = Date.now();
    this.rows('DELETE FROM sessions WHERE seen < ?', now - SESSION_DAYS * DAY);
    this.rows('INSERT INTO sessions (hash, uid, seen) VALUES (?, ?, ?)', await sha(token), uid, now);
    return token;
  }
  private checkKey(key: unknown): string {
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) throw new Refuse(400, "That didn't go through. Reload the page and try again.");
    return key;
  }

  signUp(rawName: unknown, rawKey: unknown, ip: string) {
    return answer(async () => {
      const name = cleanName(String(rawName ?? '')), key = this.checkKey(rawKey);
      if (!NAME_RULE.test(name)) throw new Refuse(400, 'Pick a name of 2 to 20 letters or numbers.');
      const taken = () => this.rows('SELECT 1 FROM users WHERE norm = ?', nameKey(name)).length > 0;
      const TAKEN = `Someone already plays as ${name}. If that's you, sign in. Otherwise pick another name.`;
      if (taken()) throw new Refuse(409, TAKEN);
      this.limit(`up:${await sha(ip)}`, 20, DAY, 'Too many new players from this connection today. Try again tomorrow.');
      const id = newId(), salt = hex(crypto.getRandomValues(new Uint8Array(16))), hash = await lock(key, salt);
      if (taken()) throw new Refuse(409, TAKEN);
      this.rows('INSERT INTO users (id, name, norm, salt, hash, created) VALUES (?, ?, ?, ?, ?, ?)', id, name, nameKey(name), salt, hash, Date.now());
      return { me: { id, name } as Me, token: await this.session(id) };
    });
  }
  signIn(rawName: unknown, rawKey: unknown, ip: string) {
    return answer(async () => {
      const norm = nameKey(String(rawName ?? '')), key = this.checkKey(rawKey);
      const here = `in:${norm.slice(0, 40)}:${await sha(ip)}`, anywhere = `in:${norm.slice(0, 40)}`;
      this.limit(here, 10, 15 * 60_000, 'Too many tries. Wait 15 minutes and try again.');
      this.limit(anywhere, 300, DAY, 'Too many tries for this name today. Try again tomorrow.');
      const u = this.rows('SELECT * FROM users WHERE norm = ?', norm)[0];
      // same work and same answer whether or not the name exists
      const ok = same(await lock(key, u?.salt ?? '00'.repeat(16)), u?.hash ?? '');
      if (!u || !ok) throw new Refuse(401, "That name and password don't match.");
      this.rows('DELETE FROM tries WHERE key = ? OR key = ?', here, anywhere);
      return { me: { id: u.id, name: u.name } as Me, token: await this.session(u.id) };
    });
  }
  async who(token: string | null): Promise<Me | null> {
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
    const h = await sha(token), now = Date.now();
    const s = this.rows('SELECT s.seen, u.id, u.name FROM sessions s JOIN users u ON u.id = s.uid WHERE s.hash = ? AND s.seen > ?', h, now - SESSION_DAYS * DAY)[0];
    if (!s) return null;
    if (now - s.seen > DAY) this.rows('UPDATE sessions SET seen = ? WHERE hash = ?', now, h);
    return { id: s.id, name: s.name };
  }
  async signOut(token: string) { this.rows('DELETE FROM sessions WHERE hash = ?', await sha(token)); }
  /** Works from any device that is still signed in, which is also the way back from a forgotten password. */
  newPassword(token: string, rawKey: unknown) {
    return answer(async () => {
      const me = await this.who(token), key = this.checkKey(rawKey);
      if (!me) throw new Refuse(401, 'Sign in first.');
      const salt = hex(crypto.getRandomValues(new Uint8Array(16))), hash = await lock(key, salt);
      this.rows('UPDATE users SET salt = ?, hash = ? WHERE id = ?', salt, hash, me.id);
      this.rows('DELETE FROM sessions WHERE uid = ? AND hash <> ?', me.id, await sha(token));
      return true;
    });
  }

  /** Called before a new table is made. */
  mayStart(uid: string) {
    return answer(() => {
      this.limit(`new:${uid}`, 40, DAY, "That's a lot of new games for one day. Finish a few first.");
      if (this.rows("SELECT COUNT(*) AS n FROM games WHERE (a = ? OR b = ?) AND phase <> 'over'", uid, uid)[0].n >= 60) throw new Refuse(429, 'You have 60 games going. Finish or cancel a few first.');
      return true;
    });
  }
  /** A table reports where it stands. */
  record(s: Summary) {
    this.rows('INSERT OR REPLACE INTO games (id, kind, live, phase, a, b, tomove, winner, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', s.id, s.kind, s.live ? 1 : 0, s.phase, s.ids[0], s.ids[1], s.toMove, s.winner, Date.now());
  }
  forget(id: string) { this.rows('DELETE FROM games WHERE id = ?', id); }

  games(uid: string): GameRow[] {
    const q = (col: 'a' | 'b') => `SELECT g.*, u.name AS opp, ${col === 'a' ? 0 : 1} AS seat FROM games g LEFT JOIN users u ON u.id = g.${col === 'a' ? 'b' : 'a'} WHERE g.${col} = ?`;
    return this.rows(`SELECT * FROM (${q('a')} UNION ALL ${q('b')}) ORDER BY phase = 'over', at DESC LIMIT 80`, uid, uid).map((g) => ({
      id: g.id, kind: g.kind, live: !!g.live, phase: g.phase, opponent: g.opp ?? null,
      myTurn: g.phase === 'wait' || (g.phase === 'play' && g.tomove === g.seat),
      won: g.phase !== 'over' || g.winner === null || g.winner === -1 ? null : g.winner === g.seat, at: g.at,
    }));
  }
}
