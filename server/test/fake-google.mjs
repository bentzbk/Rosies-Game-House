/**
 * A pretend Google for tests: its own keys, and a signed statement for whoever the test says is signing in.
 * The game server uses it only when it is started with FAKE_GOOGLE (see server/README.md).
 */
import { createServer } from 'node:http';
import { webcrypto as crypto } from 'node:crypto';

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const sha = async (s) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
export const CLIENT = 'test-client', OWNER = 'owner@example.com', OWNER2 = 'second@example.com', PORT = 8799;

const pair = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);

export async function fakeGoogle(port = PORT) {
  const real = await pair(), forged = await pair(), kid = 'k' + Date.now(); // a new run is a new key, as when Google changes theirs
  const jwk = { ...(await crypto.subtle.exportKey('jwk', real.publicKey)), kid };
  const web = createServer((q, r) => {
    // the home lists let in two people
    if (q.url === '/lists') { let who = ''; try { who = JSON.parse(Buffer.from((q.headers.authorization ?? '').split('.')[1] ?? '', 'base64url')).email; } catch { /* not a sign-in */ } r.statusCode = ['one@example.com', 'two@example.com'].includes(who) ? 200 : 403; r.end('{}'); return; }
    r.setHeader('Content-Type', 'application/json'); r.setHeader('Cache-Control', 'max-age=3600'); r.end(JSON.stringify({ keys: [jwk] })); });
  await new Promise((f) => web.listen(port, '127.0.0.1', f));

  /** Google's statement about a person. `twist` spoils it in some way. */
  const statement = async (p, nonce, twist = {}) => {
    const now = Math.floor(Date.now() / 1000);
    const body = { iss: 'https://accounts.google.com', aud: CLIENT, sub: p.sub, email: p.email, email_verified: true, name: p.full, given_name: p.given, nonce, iat: now, exp: now + 3600, ...twist.claims };
    const text = b64({ alg: 'RS256', kid, ...twist.head }) + '.' + b64(body);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', (twist.forged ? forged : real).privateKey, new TextEncoder().encode(text));
    return text + '.' + Buffer.from(sig).toString('base64url');
  };
  /** Follows a page's trip to Google and back. Returns the address the page is sent back to. */
  const trip = async (start, p, twist = {}) => {
    const out = await fetch(start, { redirect: 'manual' });
    if (out.status !== 302) return { status: out.status, text: await out.text() };
    const q = new URL(out.headers.get('Location')).searchParams;
    const form = p ? { state: twist.state ?? q.get('state'), id_token: await statement(p, q.get('nonce'), twist) } : { state: q.get('state'), error: 'access_denied' };
    const post = () => fetch(q.get('redirect_uri'), { method: 'POST', redirect: 'manual', body: new URLSearchParams(form) });
    const back = await post();
    return { status: back.status, to: back.headers.get('Location'), q, post };
  };
  return { trip, statement, sha, close: () => web.close() };
}
export const person = (tag, more = {}) => { const id = Math.random().toString(36).slice(2, 8); return { sub: '1' + Date.now() + id, email: `test-${tag}-${id}@example.com`.toLowerCase(), full: `Test ${tag} ${id} Family`, given: `Test ${tag} ${id}`, ...more }; };
