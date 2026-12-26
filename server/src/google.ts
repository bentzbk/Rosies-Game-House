/** Sign in with Google: where to send people, and proof that what comes back is really from Google. */
import { Refuse, type Env } from './env';

export interface GoogleAccount { sub: string; email: string; full: string; given: string }

const fail = () => new Refuse(400, "Google's answer didn't check out. Try signing in again.");
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (s: string) => JSON.parse(new TextDecoder().decode(b64(s))) as Record<string, any>;

/** Google shows its own page and posts a signed statement of who it is to `/api/google/done`. We ask for nothing but name and email. */
export function askGoogle(env: Env, here: string, state: string, nonce: string): string {
  if (!env.GOOGLE_CLIENT) throw new Refuse(503, "Google sign-in isn't switched on yet.");
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT, redirect_uri: `${here}/api/google/done`, response_type: 'id_token', response_mode: 'form_post',
    scope: 'openid email profile', state, nonce, prompt: 'select_account',
  });
  return `${env.FAKE_GOOGLE ? `${env.FAKE_GOOGLE}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth'}?${q}`;
}

type Key = JsonWebKey & { kid: string };
interface Ring { url: string; keys: Key[]; fresh: number; asked: number }
const SIGN_IN: Ring = { url: 'https://www.googleapis.com/oauth2/v3/certs', keys: [], fresh: 0, asked: 0 };
const LISTS: Ring = { url: 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', keys: [], fresh: 0, asked: 0 };
/** Google's public keys change every few days, so look again when they are old or a new one turns up. */
async function key(env: Env, ring: Ring, kid: string): Promise<Key> {
  const now = Date.now(), find = () => ring.keys.find((k) => k.kid === kid);
  if (now > ring.fresh || (!find() && now > ring.asked + 10_000)) {
    ring.asked = now;
    const r = await fetch(env.FAKE_GOOGLE ? `${env.FAKE_GOOGLE}/certs` : ring.url);
    if (!r.ok) throw new Refuse(502, "Google isn't answering. Try again in a minute.");
    ring.keys = ((await r.json()) as { keys: Key[] }).keys;
    ring.fresh = now + Math.min(86_400, Number(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') ?? '')?.[1] ?? 3600)) * 1000;
  }
  const k = find();
  if (!k) throw fail();
  return k;
}

/** What a statement says, once its signature proves that Google wrote it. Who it is for is the caller's to check. */
async function statement(env: Env, ring: Ring, token: string): Promise<Record<string, any>> {
  const [h, p, s, more] = token.split('.');
  if (!h || !p || !s || more !== undefined || token.length > 8000) throw fail();
  let head, c, sig;
  try { head = part(h); c = part(p); sig = b64(s); } catch { throw fail(); }
  if (head.alg !== 'RS256' || typeof head.kid !== 'string') throw fail();
  const { kty, n, e } = await key(env, ring, head.kid);
  const k = await crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, new TextEncoder().encode(`${h}.${p}`)))) throw fail();
  const now = Date.now() / 1000;
  if (!(c.exp > now - 30) || !(c.iat < now + 300) || typeof c.sub !== 'string' || !c.sub) throw fail();
  return c;
}

/** Who uses the home lists. Their page shows the sign-in it has with Firebase, and the lists themselves say whether that account may read them. */
export async function readHousehold(env: Env, token: string | null): Promise<{ email: string; first: string; google: GoogleAccount | null }> {
  if (!env.LISTS_PROJECT) throw new Refuse(503, "Alerts for the home lists aren't switched on yet.");
  const c = await statement(env, LISTS, token ?? '');
  const email = String(c.email ?? '').toLowerCase();
  if (c.iss !== `https://securetoken.google.com/${env.LISTS_PROJECT}` || c.aud !== env.LISTS_PROJECT || c.email_verified !== true) throw fail();
  // asks for one entry without any of its fields, so nothing of the lists comes here
  const r = await fetch(env.FAKE_GOOGLE ? `${env.FAKE_GOOGLE}/lists` : `https://firestore.googleapis.com/v1/projects/${env.LISTS_PROJECT}/databases/(default)/documents/items?pageSize=1&mask.fieldPaths=none`, { headers: { Authorization: `Bearer ${token}` } });
  await r.body?.cancel();
  if (r.status === 401 || r.status === 403) throw new Refuse(403, "This account isn't on the home lists.");
  if (!r.ok) throw new Refuse(502, "Google isn't answering. Try again in a minute.");
  const sub = c.firebase?.sign_in_provider === 'google.com' ? c.firebase.identities?.['google.com']?.[0] : null, full = String(c.name ?? ''), first = full.trim().split(/\s+/)[0].slice(0, 20);
  // Google's own number for the account, the same one the games' sign-in gets
  return { email, first: first || 'Someone', google: typeof sub === 'string' && sub ? { sub, email, full, given: first } : null };
}

export async function readGoogle(env: Env, token: string, nonce: string): Promise<GoogleAccount> {
  const c = await statement(env, SIGN_IN, token);
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') throw fail();
  if (!env.GOOGLE_CLIENT || c.aud !== env.GOOGLE_CLIENT || c.nonce !== nonce) throw fail();
  if (typeof c.email !== 'string') throw fail();
  if (c.email_verified !== true) throw new Refuse(403, "Google hasn't confirmed that account's email address yet.");
  return { sub: c.sub, email: c.email.toLowerCase(), full: String(c.name ?? ''), given: String(c.given_name ?? c.name ?? '') };
}
