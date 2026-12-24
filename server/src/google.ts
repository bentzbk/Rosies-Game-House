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
let keys: Key[] = [], fresh = 0, asked = 0;
/** Google's public keys change every few days, so look again when they are old or a new one turns up. */
async function key(env: Env, kid: string): Promise<Key> {
  const now = Date.now(), find = () => keys.find((k) => k.kid === kid);
  if (now > fresh || (!find() && now > asked + 10_000)) {
    asked = now;
    const r = await fetch(env.FAKE_GOOGLE ? `${env.FAKE_GOOGLE}/certs` : 'https://www.googleapis.com/oauth2/v3/certs');
    if (!r.ok) throw new Refuse(502, "Google isn't answering. Try again in a minute.");
    keys = ((await r.json()) as { keys: Key[] }).keys;
    fresh = now + Math.min(86_400, Number(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') ?? '')?.[1] ?? 3600)) * 1000;
  }
  const k = find();
  if (!k) throw fail();
  return k;
}

export async function readGoogle(env: Env, token: string, nonce: string): Promise<GoogleAccount> {
  const [h, p, s, more] = token.split('.');
  if (!h || !p || !s || more !== undefined || token.length > 8000) throw fail();
  let head, c, sig;
  try { head = part(h); c = part(p); sig = b64(s); } catch { throw fail(); }
  if (head.alg !== 'RS256' || typeof head.kid !== 'string') throw fail();
  const { kty, n, e } = await key(env, head.kid);
  const k = await crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, new TextEncoder().encode(`${h}.${p}`)))) throw fail();
  const now = Date.now() / 1000;
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') throw fail();
  if (!env.GOOGLE_CLIENT || c.aud !== env.GOOGLE_CLIENT || c.nonce !== nonce) throw fail();
  if (!(c.exp > now - 30) || !(c.iat < now + 300)) throw fail();
  if (typeof c.sub !== 'string' || !c.sub || typeof c.email !== 'string') throw fail();
  if (c.email_verified !== true) throw new Refuse(403, "Google hasn't confirmed that account's email address yet.");
  return { sub: c.sub, email: c.email.toLowerCase(), full: String(c.name ?? ''), given: String(c.given_name ?? c.name ?? '') };
}
