import { DurableObject } from 'cloudflare:workers';
import { NAME_RULE, cleanName, type Account, type Decision, type GameRow, type Kind, type Me, type Mine, type Phase, type SeatNo, type Standing } from '../../src/online/protocol';
import { Devices } from './devices';
import { Refuse, answer, newId, type Env } from './env';
import { readGoogle, type GoogleAccount } from './google';
import { makeKeys, send, type Alert, type AlertKind, type Keys, type Subscription } from './push';
import { both, readLang, type Lang } from './words';

const DAY = 86_400_000;
const SESSION_DAYS = 180;
const SIGN_IN_MS = 15 * 60_000;
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const HEX64 = /^[0-9a-f]{64}$/;

export interface Summary { id: string; kind: Kind; live: boolean; phase: Phase; ids: [string | null, string | null]; toMove: SeatNo; winner: SeatNo | -1 | null }

/** One object for everybody: who the players are, who is signed in, and each player's list of games. */
export class Players extends DurableObject<Env> {
  private devices: Devices;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // The first trial used names and passwords. Those players, and what was kept of their passwords, go.
    if (ctx.storage.sql.exec("SELECT 1 FROM pragma_table_info('users') WHERE name = 'salt'").toArray().length) for (const t of ['users', 'sessions', 'games', 'tries']) ctx.storage.sql.exec(`DROP TABLE IF EXISTS ${t}`);
    for (const q of [
      // sub is Google's own number for the account; it stays the same when the address or name changes
      'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL, google TEXT NOT NULL, name TEXT NOT NULL, standing TEXT NOT NULL, asked INTEGER NOT NULL, seen INTEGER NOT NULL, admin INTEGER NOT NULL DEFAULT 0)',
      // a sign-in on its way: first to Google (state), then back to the page that asked (code)
      'CREATE TABLE IF NOT EXISTS going (key TEXT PRIMARY KEY, challenge TEXT NOT NULL, back TEXT NOT NULL, nonce TEXT NOT NULL, uid TEXT, until INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, seen INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, kind TEXT NOT NULL, live INTEGER NOT NULL, phase TEXT NOT NULL, a TEXT, b TEXT, tomove INTEGER NOT NULL, winner INTEGER, at INTEGER NOT NULL)',
      'CREATE INDEX IF NOT EXISTS games_a ON games (a, at)', 'CREATE INDEX IF NOT EXISTS games_b ON games (b, at)',
      // one row for each phone and what it wants to hear about; who is a player's id, or home:<address>
      'CREATE TABLE IF NOT EXISTS alerts (who TEXT NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, endpoint))',
      'CREATE TABLE IF NOT EXISTS keys (one INTEGER PRIMARY KEY CHECK (one = 1), pub TEXT NOT NULL, key TEXT NOT NULL)',
      // the people of the home lists as the server has met them, and the hearts they send each other; told is 0 until the other one's phone or page has it
      'CREATE TABLE IF NOT EXISTS home (email TEXT PRIMARY KEY, first TEXT NOT NULL, at INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS hearts (id TEXT PRIMARY KEY, sender TEXT NOT NULL, first TEXT NOT NULL, at INTEGER NOT NULL, told INTEGER NOT NULL DEFAULT 0)',
      'CREATE TABLE IF NOT EXISTS tries (key TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)',
    ]) ctx.storage.sql.exec(q);
    // for an Android widget that was tried and dropped
    for (const t of ['links', 'widgets']) ctx.storage.sql.exec(`DROP TABLE IF EXISTS ${t}`);
    // which of the alerts a phone wants, as ',turns,live,'; a phone from before there was a choice has none and gets them all
    if (!ctx.storage.sql.exec("SELECT 1 FROM pragma_table_info('alerts') WHERE name = 'kinds'").toArray().length) ctx.storage.sql.exec('ALTER TABLE alerts ADD COLUMN kinds TEXT');
    // accounts made before there were admins
    if (!ctx.storage.sql.exec("SELECT 1 FROM pragma_table_info('users') WHERE name = 'admin'").toArray().length) ctx.storage.sql.exec('ALTER TABLE users ADD COLUMN admin INTEGER NOT NULL DEFAULT 0');
    // which language someone chose, and who said yes or no to them
    if (!ctx.storage.sql.exec("SELECT 1 FROM pragma_table_info('users') WHERE name = 'lang'").toArray().length) {
      for (const c of ['lang TEXT', 'decider TEXT', 'decided INTEGER']) ctx.storage.sql.exec(`ALTER TABLE users ADD COLUMN ${c}`);
      // admins who already have alerts on hear about new people from now on, without having to open the app first
      for (const u of ctx.storage.sql.exec('SELECT id, email, admin FROM users').toArray()) if (u.admin === 1 || this.owners().has(u.email as string)) ctx.storage.sql.exec("UPDATE alerts SET kinds = kinds || 'asks,' WHERE who = ? AND kinds IS NOT NULL", u.id as string);
    }
    // what only the owners' own version of the games has (src/shared/extras.ts); it is put here by hand and never in the repository
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS extras (one INTEGER PRIMARY KEY CHECK (one = 1), json TEXT NOT NULL)');
    this.devices = new Devices(ctx, (q, ...a) => this.rows(q, ...a), Number(env.LINE_MS) || undefined);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  /** The only thing here that needs a clock is the line to the phone at home. */
  alarm() { return this.devices.warm(); }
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
    const token = secret();
    const now = Date.now();
    this.rows('DELETE FROM sessions WHERE seen < ?', now - SESSION_DAYS * DAY);
    this.rows('INSERT INTO sessions (hash, uid, seen) VALUES (?, ?, ?)', await sha(token), uid, now);
    return token;
  }

  // ---------------------------------------------------------------- signing in with Google

  /**
   * The page makes a secret, keeps it, and sends only its fingerprint. The code that comes back is useless without
   * the secret, so nobody can use a sign-in they didn't start or slip someone else into theirs.
   */
  setOut(challenge: string, back: string, ip: string) {
    return answer(async () => {
      if (!HEX64.test(challenge)) throw new Refuse(400, "That didn't go through. Reload the page and try again.");
      this.limit(`go:${await sha(ip)}`, 200, 3_600_000, 'Too many tries. Wait an hour and try again.');
      this.rows('DELETE FROM going WHERE until < ?', Date.now());
      const state = secret(), nonce = secret();
      this.rows('INSERT INTO going (key, challenge, back, nonce, until) VALUES (?, ?, ?, ?, ?)', await sha(state), challenge, back, nonce, Date.now() + SIGN_IN_MS);
      return { state, nonce };
    });
  }
  private async take(key: string) {
    const h = await sha(key), r = this.rows('SELECT * FROM going WHERE key = ? AND until > ?', h, Date.now())[0];
    this.rows('DELETE FROM going WHERE key = ?', h);
    return r ?? null;
  }
  /** Google has answered. Says which page to go back to, with a one-time code or the reason there is none. */
  async comeBack(state: string, token: string | null): Promise<{ back: string; code: string | null; why: string } | null> {
    const g = await this.take(state);
    if (!g || g.uid) return null;
    if (!token) return { back: g.back, code: null, why: 'stopped' };
    const a = await answer(async () => this.welcome(await readGoogle(this.env, token, g.nonce)));
    if (a.ok === false) return { back: g.back, code: null, why: a.status === 502 ? 'later' : a.status === 403 ? 'email' : 'failed' };
    const code = secret();
    this.rows('INSERT INTO going (key, challenge, back, nonce, uid, until) VALUES (?, ?, ?, ?, ?, ?)', await sha(code), g.challenge, g.back, '', a.value, Date.now() + SIGN_IN_MS);
    return { back: g.back, code, why: '' };
  }
  finish(code: unknown, proof: unknown) {
    return answer(async () => {
      const g = typeof code === 'string' && HEX64.test(code) ? await this.take(code) : null;
      if (!g?.uid || typeof proof !== 'string' || (await sha(proof)) !== g.challenge) throw new Refuse(400, 'That sign-in ran out. Try again.');
      const me = this.mine(g.uid);
      if (!me) throw new Refuse(400, 'That sign-in ran out. Try again.');
      return { me, token: await this.session(me.id) };
    });
  }
  /** Finds or makes the account. A new one waits for an admin's yes. */
  private welcome(a: GoogleAccount): string {
    const now = Date.now(), full = a.full.slice(0, 100);
    const old = this.rows('SELECT id FROM users WHERE sub = ?', a.sub)[0];
    if (old) { this.rows('UPDATE users SET email = ?, google = ?, seen = ? WHERE id = ?', a.email, full, now, old.id); return old.id; }
    if (!this.owns(a.email)) this.limit('ask', 100, DAY, 'Too many new players today. Try again tomorrow.');
    const id = newId(), name = [a.given, a.full].map((n) => cleanName(n).slice(0, 20).trim()).find((n) => NAME_RULE.test(n)) ?? 'Player';
    this.rows("INSERT INTO users (id, sub, email, google, name, standing, asked, seen) VALUES (?, ?, ?, ?, ?, 'new', ?, ?)", id, a.sub, a.email, full, name, now, now);
    if (!this.owners().has(a.email)) this.ctx.waitUntil(this.someoneAsks(id, full || name, a.email).catch((e) => console.error(e)));
    return id;
  }

  // ---------------------------------------------------------------- who is who

  /** Ben and Shay's addresses, each with the language it starts in. */
  private owners(): Map<string, Lang | null> { return new Map((this.env.OWNERS ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [email, l] = x.split(':'); return [email, readLang(l)]; })); }
  private owns(email: string) { return this.owners().has(email); }
  private lang(u: Record<string, any>): Lang | null { return readLang(u.lang) ?? this.owners().get(u.email) ?? null; }
  /** What an account may do. Only the server's own setting makes an owner, and only an approved player counts as an admin. */
  private rank(u: Record<string, any>): { standing: Standing; admin: boolean; owner: boolean } {
    const owner = this.owns(u.email), standing: Standing = owner ? 'ok' : u.standing;
    return { standing, admin: owner || (standing === 'ok' && u.admin === 1), owner };
  }
  private mine(uid: string): Mine | null {
    const u = this.rows('SELECT * FROM users WHERE id = ?', uid)[0];
    if (!u) return null;
    return { id: u.id, name: u.name, ...this.rank(u), lang: this.lang(u) };
  }
  /** Whoever is signed in on that device, approved or not. */
  async whoever(token: string | null): Promise<Mine | null> {
    if (!token || !HEX64.test(token)) return null;
    const h = await sha(token), now = Date.now();
    const s = this.rows('SELECT seen, uid FROM sessions WHERE hash = ? AND seen > ?', h, now - SESSION_DAYS * DAY)[0];
    if (!s) return null;
    if (now - s.seen > DAY) this.rows('UPDATE sessions SET seen = ? WHERE hash = ?', now, h);
    return this.mine(s.uid);
  }
  /** The approved player on that device, as the tables know them. */
  async who(token: string | null): Promise<Me | null> {
    const m = await this.whoever(token);
    return m?.standing === 'ok' ? { id: m.id, name: m.name } : null;
  }
  async signOut(token: string) { this.rows('DELETE FROM sessions WHERE hash = ?', await sha(token)); }
  rename(uid: string, raw: unknown) {
    return answer(() => {
      const name = cleanName(String(raw ?? ''));
      if (!NAME_RULE.test(name)) throw new Refuse(400, 'Pick a name of 2 to 20 letters or numbers.');
      this.rows('UPDATE users SET name = ? WHERE id = ?', name, uid);
      return this.mine(uid)!;
    });
  }

  choose(uid: string, raw: unknown) {
    return answer(() => {
      const l = readLang(raw);
      if (!l) throw new Refuse(400, 'Nothing to do.');
      this.rows('UPDATE users SET lang = ? WHERE id = ?', l, uid);
      return this.mine(uid)!;
    });
  }
  /** The owners' own version of the games, for them alone. Null when there is none. */
  extras(uid: string) {
    return answer(() => {
      if (!this.mine(uid)?.owner) throw new Refuse(403, "Only the house's owners can do this.");
      const r = this.rows('SELECT json FROM extras')[0];
      return r ? (JSON.parse(r.json as string) as unknown) : null;
    });
  }

  // ---------------------------------------------------------------- the admins' list

  asks(): number { return this.rows("SELECT email FROM users WHERE standing = 'new'").filter((u) => !this.owns(u.email)).length; }
  accounts(): Account[] {
    return this.rows("SELECT id, name, google, email, standing, admin, asked, seen, decider, decided FROM users ORDER BY standing <> 'new', asked DESC").map((u) => ({ ...u, ...this.rank(u) }) as Account);
  }
  /** `by` is the signed-in player who asks for it. Returns the games to take someone out of who may no longer play. */
  decide(by: string, uid: string, what: unknown) {
    return answer(() => {
      const boss = this.mine(by), u = this.rows('SELECT * FROM users WHERE id = ?', uid)[0];
      if (!boss?.admin) throw new Refuse(403, 'Only admins can do this.');
      if (!u) throw new Refuse(404, "That player isn't here any more.");
      if (what !== 'ok' && what !== 'no' && what !== 'forget' && what !== 'admin' && what !== 'player') throw new Refuse(400, 'Nothing to do.');
      const d: Decision = what, them = this.rank(u);
      if (them.owner) throw new Refuse(409, "The accounts of the house's owners can't be changed.");
      if (!boss.owner && (d === 'admin' || d === 'player' || d === 'forget')) throw new Refuse(403, "Only the house's owners can do this.");
      if (!boss.owner && them.admin) throw new Refuse(403, "Only the house's owners can change another admin.");
      if (d === 'admin' && them.standing !== 'ok') throw new Refuse(409, 'Allow them first.');
      if (d === 'admin' || d === 'player') { this.rows('UPDATE users SET admin = ? WHERE id = ?', d === 'admin' ? 1 : 0, uid); return [] as string[]; }
      if (d !== 'forget') this.rows('UPDATE users SET decider = ?, decided = ? WHERE id = ?', boss.name, Date.now(), uid);
      if (d === 'ok') { this.rows("UPDATE users SET standing = 'ok' WHERE id = ?", uid); return [] as string[]; }
      const games = this.rows('SELECT id FROM games WHERE a = ? OR b = ?', uid, uid).map((g) => g.id as string);
      // someone let back in later starts as an ordinary player
      if (d === 'no') this.rows("UPDATE users SET standing = 'no', admin = 0 WHERE id = ?", uid);
      else { this.rows('DELETE FROM alerts WHERE who = ?', uid); this.rows('DELETE FROM users WHERE id = ?', uid); this.rows('DELETE FROM sessions WHERE uid = ?', uid); }
      return games;
    });
  }

  /** Someone of the home lists, already signed in there with Google: the same account plays online without a second sign-in. Whether they may play is decided as for anyone. */
  fromHome(who: GoogleAccount) { return answer(async () => { const id = this.welcome(who); return { me: this.mine(id)!, token: await this.session(id) }; }); }

  // ---------------------------------------------------------------- alerts

  alertMe(who: string, s: Subscription, on: boolean, kinds: AlertKind[] | null = null) {
    return answer(async () => {
      // a phone passed on to someone else must not keep the last person's alerts
      if (who.startsWith('home:')) this.rows("DELETE FROM alerts WHERE endpoint = ? AND who LIKE 'home:%'", s.endpoint); else this.rows("DELETE FROM alerts WHERE endpoint = ? AND who NOT LIKE 'home:%'", s.endpoint);
      if (!on) return true;
      this.limit(`alerts:${await sha(who)}`, 40, DAY, 'Too many changes for one day. Try again tomorrow.');
      this.rows('INSERT INTO alerts (who, endpoint, p256dh, auth, at, kinds) VALUES (?, ?, ?, ?, ?, ?)', who, s.endpoint, s.p256dh, s.auth, Date.now(), kinds && `,${kinds.join()},`);
      // ten devices each is plenty; the oldest go
      this.rows('DELETE FROM alerts WHERE who = ? AND endpoint NOT IN (SELECT endpoint FROM alerts WHERE who = ? ORDER BY at DESC LIMIT 10)', who, who);
      return true;
    });
  }
  private async keys(): Promise<Keys> {
    const find = () => this.rows('SELECT pub, key FROM keys')[0] as unknown as Keys | undefined;
    if (!find()) { const k = await makeKeys(); this.rows('INSERT OR IGNORE INTO keys (one, pub, key) VALUES (1, ?, ?)', k.pub, k.key); }
    return find()!;
  }
  /** What a browser needs to turn alerts on. */
  async alertKey() { return (await this.keys()).pub; }
  /** Tells every device of theirs that wants this kind, as long as they may come in. Returns how many of those took it. */
  alert(who: string[], a: Alert, kind: AlertKind) { return this.ring(who.filter((w) => this.mine(w)?.standing === 'ok').flatMap((w) => this.rows('SELECT * FROM alerts WHERE who = ? AND (kinds IS NULL OR instr(kinds, ?))', w, `,${kind},`)), a); }
  /**
   * The phones in the household that want this kind: those of everyone but `email`, or with `own` only theirs.
   * A phone counts by its Google account, whether it was signed up from the lists or from the games. Where both were, what it said for the lists holds.
   */
  private phones(email: string, kind: AlertKind, own = false) {
    const is = own ? '=' : '<>';
    return this.rows(`SELECT a.* FROM alerts a WHERE (a.kinds IS NULL OR instr(a.kinds, ?)) AND ((a.who LIKE 'home:%' AND a.who ${is} ?)
      OR (a.who IN (SELECT u.id FROM users u JOIN home h ON h.email = u.email WHERE h.email ${is} ?) AND NOT EXISTS (SELECT 1 FROM alerts b WHERE b.endpoint = a.endpoint AND b.who LIKE 'home:%')))`, `,${kind},`, `home:${email}`, email);
  }
  /** Someone new signed in: every admin's phone that wants to know. */
  private async someoneAsks(id: string, said: string, email: string) {
    this.limit('asks', 30, DAY, 'Enough alerts for today.');
    // the name is whatever they call themselves at Google: one short line of it, without letters that turn the text around
    const name = cleanName(said.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ')).slice(0, 40);
    const who = this.rows('SELECT * FROM users').filter((u) => this.rank(u).admin).map((u) => u.id as string);
    await this.alert(who, { title: both(`${name} wants to come in`, `בקשת כניסה חדשה: ${name}`), body: both(`${email}. Say yes or no under Users.`, `\u2068${email}\u2069. אפשר לאשר או לחסום בדף המשתמשים.`), page: '#/players', tag: `asks-${id}` }, 'asks');
  }
  /** The language of whoever a phone belongs to: a player's id, or home:<address>. */
  private tongue(who: string): Lang {
    const u = who.startsWith('home:') ? this.rows('SELECT lang, email FROM users WHERE email = ?', who.slice(5))[0] ?? { email: who.slice(5) } : this.rows('SELECT lang, email FROM users WHERE id = ?', who)[0];
    return u ? this.lang(u) ?? 'en' : 'en';
  }
  private async ring(phones: Record<string, unknown>[], a: Alert): Promise<number> {
    const keys = await this.keys();
    let reached = 0;
    await Promise.all(phones.map(async (r) => {
      const how = await send(this.env, keys, { endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth } as Subscription, a, this.tongue(r.who as string));
      if (how === 'gone') this.rows('DELETE FROM alerts WHERE endpoint = ?', r.endpoint as string);
      if (how === 'ok') reached++;
    }));
    return reached;
  }
  /** Someone put things on the shopping list: tell the rest of the household. */
  added(by: string, first: string, items: string[]) {
    return answer(async () => {
      this.limit(`added:${await sha(by)}`, 100, DAY, 'Enough alerts for today.');
      const few = items.slice(0, items.length > 4 ? 3 : 4).join(', '), more = items.length - 3;
      await this.ring(this.phones(by, 'shopping'), { title: both(`${first} added to the shopping list`, `תוספת לרשימת הקניות מ${/^[א-ת]/.test(first) ? '' : '־'}${first}`), body: both(items.length > 4 ? `${few} and ${more} more` : few, items.length > 4 ? `${few} ועוד ${more}` : few), page: 'home/#lists/Shopping', tag: 'shopping' });
      return true;
    });
  }

  // ---------------------------------------------------------------- hearts, between the people of the home lists

  private met(email: string, first: string) { this.rows('INSERT INTO home (email, first, at) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET first = excluded.first, at = excluded.at', email, first, Date.now()); }
  private heartAlert(first: string, n: number, tag: string): Alert { const from = /^[א-ת]/.test(first) ? `מ${first}` : `מ־${first}`; return { title: both(`${first} sent you ${n === 1 ? 'a heart' : `${n} hearts`} \u2764\uFE0F`, `${n === 1 ? 'קיבלת לב' : `קיבלת ${n} לבבות`} ${from} \u2764\uFE0F`), body: both('Tap to send one back.', 'אפשר ללחוץ ולשלוח לב בחזרה.'), page: 'home/?send', tag }; }

  /**
   * Sends a heart to everyone else on the lists, or with no `id` only says how things stand.
   * The page makes the id and may ask twice when the connection is bad: a heart it has already seen isn't sent again.
   */
  heart(email: string, first: string, id: unknown) {
    return answer(async () => {
      this.met(email, first);
      if (id !== undefined) {
        if (typeof id !== 'string' || !/^[a-z0-9-]{12,40}$/.test(id)) throw new Refuse(400, "That heart didn't go through. Try again.");
        if (!this.rows('SELECT 1 FROM hearts WHERE id = ?', id).length) {
          this.limit(`heart:${await sha(email)}`, 200, DAY, "That's 200 hearts in a day. The next one can go tomorrow.");
          const now = Date.now();
          this.rows('DELETE FROM hearts WHERE at < ?', now - 90 * DAY);
          // kept before it is sent, so it is there in the app even if no phone takes the alert; the count says whether this call was first
          if (this.rows('INSERT OR IGNORE INTO hearts (id, sender, first, at) VALUES (?, ?, ?, ?) RETURNING id', id, email, first, now).length) {
            if (await this.ring(this.phones(email, 'hearts'), this.heartAlert(first, 1, `heart-${id}`))) this.rows('UPDATE hearts SET told = 1 WHERE id = ?', id);
          }
        }
      }
      const to = this.rows('SELECT first FROM home WHERE email <> ? ORDER BY at DESC', email).map((r) => r.first as string);
      const last = this.rows('SELECT first, at FROM hearts WHERE sender <> ? ORDER BY at DESC LIMIT 1', email)[0] as { first: string; at: number } | undefined;
      // whoever opens the page sees the hearts that were waiting for them
      const waiting = this.rows('UPDATE hearts SET told = 1 WHERE sender <> ? AND told = 0 RETURNING id', email).length;
      return {
        to: to.join(' and '), on: this.phones(email, 'hearts').length > 0,
        told: id !== undefined && this.rows('SELECT told FROM hearts WHERE id = ?', id as string)[0]?.told === 1, last: last ?? null, waiting,
      };
    });
  }
  /** Alerts have just been turned on: hearts that nobody was told about go to that person now. */
  heartsWaiting(email: string, first: string) { return answer(async () => { this.met(email, first); return this.late(email); }); }
  /** The same when they were turned on from the games: only for a player who is known from the lists. */
  heartsForPlayer(uid: string) { return answer(async () => { const h = this.rows('SELECT h.email FROM users u JOIN home h ON h.email = u.email WHERE u.id = ?', uid)[0]; return h ? this.late(h.email as string) : true; }); }
  private async late(email: string) {
    const phones = this.phones(email, 'hearts', true);
    if (!phones.length) return true;
    const w = this.rows('UPDATE hearts SET told = 1 WHERE sender <> ? AND told = 0 RETURNING id, first', email);
    if (w.length && !(await this.ring(phones, this.heartAlert(w[w.length - 1].first as string, w.length, 'heart-waiting')))) for (const h of w) this.rows('UPDATE hearts SET told = 0 WHERE id = ?', h.id as string);
    return true;
  }

  // ---------------------------------------------------------------- lights, vacuum and so on

  /** How the house is, after doing what the page asks for, if anything. */
  house(email: string, b: { link?: unknown; unlink?: unknown; id?: unknown; act?: unknown }) {
    return answer(async () => {
      if (b.link !== undefined) { this.limit('homelink', 20, DAY, 'Too many phones linked today. Try again tomorrow.'); this.devices.link(email, b.link); }
      else if (b.unlink === true) this.devices.unlink();
      else if (b.act !== undefined) { this.limit(`act:${await sha(email)}`, 1000, DAY, "That's a lot of switching for one day. It works again tomorrow."); return this.devices.act(b.id, b.act); }
      return this.devices.house();
    });
  }
  /** The phone at home that is the link opens its line. It is the only thing that connects here; the games' lines go to their tables. */
  async fetch(req: Request): Promise<Response> { return this.devices.attach(await sha(req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '')); }
  webSocketMessage(ws: ServerSocket, raw: string | ArrayBuffer) { this.devices.heard(ws, raw); }
  webSocketClose(ws: ServerSocket) { try { ws.close(1000, 'gone'); } catch { /* already closed */ } }

  // ---------------------------------------------------------------- games

  /** Called before a new table is made. */
  mayStart(uid: string, friend?: Me) {
    return answer(() => {
      if (this.mine(uid)?.standing !== 'ok') throw new Refuse(403, "This account can't play here.");
      if (friend && this.mine(friend.id)?.standing !== 'ok') throw new Refuse(409, `${friend.name} doesn't play online here any more.`);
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
