/** Talking to the game server (server/): who is signed in on this device, and the calls the pages make. */
import { useEffect, useState } from 'react';
import { isClean, setExtras, type ExtrasPack } from '../shared/extras';
import { followLang, isHebrew, lang, langSent, newLang, t } from '../shared/kidsMode';
import { isTestCopy } from '../shared/testCopy';
import type { Account, Decision, GameRow, Invite, Mine, NewTable } from './protocol';

const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
/** Every copy of the site uses the one game server, unless a local one is set. */
export const SERVER: string = env.VITE_GAME_SERVER || 'https://rosies-game-house-play.ben-baichmankass.workers.dev';

/** The one address for everybody. Links that people send always lead there, whichever copy of the site they were made on. */
export const HOME = 'https://home-dashboard-bs.web.app/';

/** The test app has no accounts and no online play. */
export const onlineAllowed = () => !isTestCopy();

// ---------------------------------------------------------------- the player on this device

export interface Session { token: string; me: Mine }
// Not under `rgh:`, so progress sync never copies a sign-in anywhere.
const KEY = 'rg-player';
const CHANGED = 'rg-player-changed';
let memory: Session | null = null; // when the browser blocks storage

export function session(): Session | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as Session) : memory; } catch { return memory; }
}
function setSession(s: Session | null) {
  memory = s;
  if (!s?.me.owner) setExtras(null, false);
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else { localStorage.removeItem(KEY); localStorage.removeItem('rg-games'); } } catch { /* kept in memory */ }
  window.dispatchEvent(new Event(CHANGED));
}
// Another window of the app signed out, changed the account or asked for the clean version.
if (typeof window !== 'undefined') window.addEventListener('storage', () => { if (!isClean() && (!session()?.me.owner || cleanHere())) { setExtras(null, false); if (calm()) window.location.reload(); } });
/** Someone else's script signed this device in (app/app.js, for the home lists). */
export const signedElsewhere = () => window.dispatchEvent(new Event(CHANGED));
/** No game would be lost by loading the page again, and no sign-in: its code works once. */
const calm = () => /^(#\/?|#\/(room|settings|online|players)\b.*)?$/.test(window.location.hash);
/** The server is always right about who this is: a new name, an admin's decision, the language they chose. */
function heard(me: Mine) {
  const s = session();
  if (!s) return;
  if (JSON.stringify(s.me) !== JSON.stringify(me)) setSession({ ...s, me });
  const mine = newLang();
  if (mine && mine === me.lang) langSent();
  else if (mine) void call('lang', 'POST', { lang: mine }).then(langSent).catch(() => {});
  else if (followLang(me.lang ?? null) && calm()) { window.location.reload(); return; }
  void fetchExtras();
}

// ---------------------------------------------------------------- Ben and Shay's own version of the games (src/shared/extras.ts)

const CLEAN = 'gh-clean';
/** An owner's choice for this device, for when someone else plays on it. */
export const cleanHere = () => { try { return localStorage.getItem(CLEAN) === '1'; } catch { return false; } };
export function setCleanHere(yes: boolean) {
  try { if (yes) localStorage.setItem(CLEAN, '1'); else localStorage.removeItem(CLEAN); } catch { /* stays as it was */ }
  if (yes) setExtras(null, false); else void fetchExtras();
}
let fetching: Promise<void> | null = null;
/** Asks the server, which has the last word on who gets it. Anything but a clear yes leaves the clean version. */
export function fetchExtras(): Promise<void> {
  if (!isClean() || !session()?.me.owner || cleanHere()) return Promise.resolve();
  return (fetching ??= ask().finally(() => { fetching = null; }));
}
async function ask() {
  try {
    const { extras } = await call<{ extras: ExtrasPack | null }>('extras');
    if (extras?.text && extras.art && Array.isArray(extras.trivia) && session()?.me.owner && !cleanHere()) setExtras(extras, isHebrew());
  } catch { /* clean */ }
}
/** Whoever is signed in here, approved or not. Null for a guest. */
export function useMe(): Mine | null {
  const [me, setMe] = useState<Mine | null>(() => session()?.me ?? null);
  useEffect(() => {
    const f = () => setMe((old) => { const now = session()?.me ?? null; return JSON.stringify(now) === JSON.stringify(old) ? old : now; });
    window.addEventListener(CHANGED, f); window.addEventListener('storage', f);
    return () => { window.removeEventListener(CHANGED, f); window.removeEventListener('storage', f); };
  }, []);
  return me;
}

// ---------------------------------------------------------------- calls

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

async function call<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const s = session();
  let r: Response;
  try {
    r = await fetch(`${SERVER}/api/${path}`, {
      method, headers: { 'Accept-Language': lang(), ...(s ? { Authorization: `Bearer ${s.token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiError(0, t("Can't reach the game server. Check your connection and try again.", 'אין חיבור לשרת המשחקים. כדאי לבדוק את החיבור ולנסות שוב.')); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && s) setSession(null); // signed out, or the account is gone
    throw new ApiError(r.status, out.error || t("That didn't work. Try again.", 'זה לא הצליח. אפשר לנסות שוב.'));
  }
  return out as T;
}

// ---------------------------------------------------------------- Google

const GOING = 'rg-going';
interface Going { proof: string; hash: string }
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

/** Leaves for Google's own sign-in page, and remembers where to come back to. */
export async function goToGoogle(hash = window.location.hash) {
  const proof = hex(crypto.getRandomValues(new Uint8Array(32)));
  const c = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof)));
  try { localStorage.setItem(GOING, JSON.stringify({ proof, hash } satisfies Going)); } catch { throw new Error(t("This browser won't keep you signed in. Turn off private browsing and try again.", 'הדפדפן הזה לא שומר את הכניסה. צריך לצאת מגלישה בסתר ולנסות שוב.')); }
  window.location.assign(`${SERVER}/api/google/start?${new URLSearchParams({ c, back: `${location.origin}${location.pathname}${location.search}` })}`);
}
/** The invite this person was accepting when they left to sign in, so it goes on by itself afterwards. */
let accepting: string | null = null;
export const wasAccepting = (id: string) => accepting === id;
export const doneAccepting = () => { accepting = null; };
export const nowAccepting = (id: string) => { accepting = id; };

const WHY: Record<string, string> = {
  stopped: t('You stopped before Google was done, so nothing has changed.', 'הכניסה נעצרה באמצע, אז שום דבר לא השתנה.'),
  email: t("Google hasn't confirmed that account's email address yet. Confirm it with Google, or use another account.", 'Google עוד לא אימתה את כתובת המייל של החשבון הזה. אפשר לאמת אותה אצל Google, או להיכנס עם חשבון אחר.'),
  later: t("Google isn't answering. Try again in a minute.", 'Google לא עונה כרגע. כדאי לנסות שוב בעוד דקה.'),
};
/** Back from Google with a one-time code. Returns the page to go on to. */
export function backFromGoogle(code: string): Promise<string> { return (trading[code] ??= trade(code)); }
const trading: Record<string, Promise<string>> = {}; // a code works once, however often the page asks
async function trade(code: string): Promise<string> {
  let g: Going | null = null;
  try { g = JSON.parse(localStorage.getItem(GOING) ?? 'null'); } catch { /* none */ }
  if (!/^[0-9a-f]{64}$/.test(code) || !g) throw new Error(WHY[code] ?? t("That sign-in didn't go through. Try again.", 'הכניסה לא הצליחה. אפשר לנסות שוב.'));
  const s = await call<Session>('signin', 'POST', { code, proof: g.proof });
  setSession(s);
  try { localStorage.removeItem(GOING); localStorage.removeItem(STAY_OUT); } catch { /* no matter */ }
  accepting = /^#\/t\/([a-z0-9]{12})$/.exec(g.hash)?.[1] ?? null;
  heard(s.me);
  return /^#\/(?!signed)./.test(g.hash) ? g.hash : '#/';
}
export const wentFrom = () => { try { return (JSON.parse(localStorage.getItem(GOING) ?? 'null') as Going | null)?.hash || '#/'; } catch { return '#/'; } };

/** The installed app's own script (app/app.js). Missing on the plain web page. */
export type AlertKind = 'turns' | 'live' | 'shopping' | 'hearts' | 'asks';
export type AlertState = 'on' | 'off' | 'blocked' | 'install' | 'no';
type Pass = string | (() => Promise<string>);
export interface GameHouse {
  alerts: {
    state(): AlertState; kinds: Record<AlertKind, boolean>; wants(kind: AlertKind): boolean;
    set(change: { on?: boolean; kinds?: Partial<Record<AlertKind, boolean>> }, who: { player?: Pass; home?: Pass }): Promise<void>;
    mend(half: 'player' | 'home', pass: Pass): Promise<void>; forget(half: 'player' | 'home', pass: Pass): Promise<void>;
  };
  /** null on the test copy. go() sends what add() wrote down and answers with a line for the person. */
  hearts: { waiting: number; add(): boolean; go(pass: () => Promise<string>): Promise<{ text: string; bad: boolean; sent?: number; to?: string; waiting?: number; last?: { first: string; at: number } | null }> } | null;
  say(text: string, how?: { ms?: number }): void;
  join(pass: Promise<string>): Promise<void>; install(): Promise<void>; ago(ms: number): string;
  installed: boolean; apple: boolean; canInstall: boolean; build: string; kept: boolean; test: boolean;
}
export const appScript = () => (window as unknown as { GameHouse?: GameHouse }).GameHouse;

/** Signed out on purpose here: the home lists' sign-in doesn't bring the player back by itself (Gate.tsx). */
const STAY_OUT = 'gh-stay-out';
export const stayedOut = () => { try { return localStorage.getItem(STAY_OUT) === '1'; } catch { return false; } };
export const signOut = async () => {
  try { localStorage.setItem(STAY_OUT, '1'); } catch { /* no storage, nothing to bring back */ }
  const s = session(), a = appScript()?.alerts; if (s) await a?.forget('player', s.token).catch(() => {}); await call('signout', 'POST').catch(() => {}); setSession(null); };
export const rename = async (name: string) => heard((await call<{ me: Mine }>('name', 'POST', { name })).me);
export interface Standings { me: Mine; games: GameRow[]; asks: number }
// The last list of games stays on the device, so it can still be read without a connection.
const LAST = 'rg-games';
export const mine = async () => { const r = await call<Standings>('me'); heard(r.me); try { localStorage.setItem(LAST, JSON.stringify({ id: r.me.id, games: r.games })); } catch { /* no storage */ } return r; };
function lastGames(id: string | undefined): GameRow[] | null {
  try { const l = JSON.parse(localStorage.getItem(LAST) ?? 'null') as { id: string; games: GameRow[] } | null; return l && l.id === id ? l.games : null; } catch { return null; }
}
/** For admins only: the server refuses anyone else, and keeps some decisions for the owners. */
export const accounts = async () => (await call<{ players: Account[] }>('players')).players;
export const decide = async (id: string, what: Decision) => (await call<{ players: Account[] }>(`players/${id}`, 'POST', { what })).players;
export const newTable = async (t: NewTable) => (await call<{ id: string }>('tables', 'POST', t)).id;
export const invite = (id: string) => call<Invite>(`tables/${id}`);
export const join = (id: string) => call(`tables/${id}/join`, 'POST');
export const cancelInvite = (id: string) => call(`tables/${id}/cancel`, 'POST');

/** A link to one of the site's pages. A game has one link, `#/t/<id>`: an invite for whoever opens it first, and the way back in for its two players. */
export const linkTo = (hash: string) => `${/^(localhost|127\.)/.test(location.hostname) ? `${location.origin}${location.pathname}` : HOME}${hash}`;

/** Your games, and for an admin how many people are asking to play, kept fresh while the page is showing. */
export function useGames(every = 60_000) {
  const me = useMe(), id = me?.id;
  const [games, setGames] = useState<GameRow[] | null>(() => lastGames(id));
  const [asks, setAsks] = useState(0);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!id || !onlineAllowed()) { setGames(null); setAsks(0); return; }
    let dead = false;
    const get = () => { if (!document.hidden) mine().then((r) => { if (!dead) { setGames(r.games); setAsks(r.asks); setError(''); } }).catch((e) => { if (!dead) setError(e.message); }); };
    get();
    const t = window.setInterval(get, every);
    document.addEventListener('visibilitychange', get);
    return () => { dead = true; window.clearInterval(t); document.removeEventListener('visibilitychange', get); };
  }, [id, every, n]);
  return { me, games, asks, error, refresh: () => setN((x) => x + 1) };
}
