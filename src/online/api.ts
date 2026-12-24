/** Talking to the game server (server/): who is signed in on this device, and the calls the pages make. */
import { useEffect, useState } from 'react';
import { isKidsMode } from '../shared/kidsMode';
import { nameKey, type GameRow, type Invite, type Me, type NewTable } from './protocol';

const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
const HOME = 'https://rosies-game-house-play.ben-baichmankass.workers.dev';
/** The test copy of the site is served by its own game server; everywhere else uses the one above. */
export const SERVER: string = env.VITE_GAME_SERVER || (typeof location !== 'undefined' && location.hostname.endsWith('.workers.dev') ? location.origin : HOME);

/** Kids mode has no accounts and no online play. */
export const onlineAllowed = () => !isKidsMode();

// ---------------------------------------------------------------- the player on this device

export interface Session { token: string; me: Me }
// Not under `rgh:`, so progress sync never copies a sign-in anywhere.
const KEY = 'rg-player';
const CHANGED = 'rg-player-changed';
let memory: Session | null = null; // when the browser blocks storage

export function session(): Session | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as Session) : memory; } catch { return memory; }
}
function setSession(s: Session | null) {
  memory = s;
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* kept in memory */ }
  window.dispatchEvent(new Event(CHANGED));
}
/** The signed-in player, or null for a guest. */
export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(() => session()?.me ?? null);
  useEffect(() => {
    const f = () => setMe((old) => { const now = session()?.me ?? null; return now?.id === old?.id ? old : now; });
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
      method, headers: { ...(s ? { Authorization: `Bearer ${s.token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiError(0, "Can't reach the game server. Check your connection and try again."); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && s && !path.startsWith('sign')) setSession(null); // signed out from another device
    throw new ApiError(r.status, out.error || "That didn't work. Try again.");
  }
  return out as T;
}

/**
 * The password never leaves the device: a slow one-way stretch of it does, tied to the player's name. The server
 * stretches that again with a random salt before storing it.
 */
async function stretch(name: string, password: string): Promise<string> {
  const utf = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', utf.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode(`rosies-game-house:${nameKey(name)}`), iterations: 310_000 }, k, 256);
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}
export const MIN_PASSWORD = 8;

export const signUp = async (name: string, password: string) => setSession(await call<Session>('signup', 'POST', { name, key: await stretch(name, password) }));
export const signIn = async (name: string, password: string) => setSession(await call<Session>('signin', 'POST', { name, key: await stretch(name, password) }));
export const signOut = async () => { await call('signout', 'POST').catch(() => {}); setSession(null); };
export const newPassword = async (password: string) => call('password', 'POST', { key: await stretch(session()!.me.name, password) });
export const myGames = async () => (await call<{ games: GameRow[] }>('me')).games;
export const newTable = async (t: NewTable) => (await call<{ id: string }>('tables', 'POST', t)).id;
export const invite = (id: string) => call<Invite>(`tables/${id}`);
export const join = (id: string) => call(`tables/${id}/join`, 'POST');
export const cancelInvite = (id: string) => call(`tables/${id}/cancel`, 'POST');

/** The one link for a game: an invite for whoever opens it first, and the way back in for its two players. */
export const linkTo = (id: string) => `${location.origin}${location.pathname}#/t/${id}`;

/** Your games, kept fresh while the page is showing. */
export function useGames(every = 60_000) {
  const me = useMe();
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!me || !onlineAllowed()) { setGames(null); return; }
    let dead = false;
    const get = () => { if (!document.hidden) myGames().then((g) => { if (!dead) { setGames(g); setError(''); } }).catch((e) => { if (!dead) setError(e.message); }); };
    get();
    const t = window.setInterval(get, every);
    document.addEventListener('visibilitychange', get);
    return () => { dead = true; window.clearInterval(t); document.removeEventListener('visibilitychange', get); };
  }, [me, every, n]);
  return { me, games, error, refresh: () => setN((x) => x + 1) };
}
