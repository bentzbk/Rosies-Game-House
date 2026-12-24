/** The game server's front door: accounts, invites and the way to each table. How to run and publish it: server/README.md. */
import type { NewTable } from '../../src/online/protocol';
import { Refuse, newId, open, players, table, type Env } from './env';

export { Players } from './players';
export { Table } from './table';

// Sign-in travels in a header that only our own page adds, never in a cookie, so any site may ask but none can act as a player.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', woff2: 'font/woff2', ico: 'image/x-icon' };

async function api(req: Request, env: Env, path: string[]): Promise<Response> {
  const post = req.method === 'POST';
  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
  const all = players(env);
  const body = async () => { const s = await req.text(); if (s.length > 2000) throw new Refuse(413, 'Too much at once.'); try { return JSON.parse(s || '{}') as Record<string, unknown>; } catch { throw new Refuse(400, 'That message was garbled.'); } };
  const need = async () => { const me = await all.who(token); if (!me) throw new Refuse(401, 'Sign in first.'); return me; };
  const [a, id, act] = path;

  if (post && a === 'signup' && !id) { const b = await body(); return json(open(await all.signUp(b.name, b.key, ip))); }
  if (post && a === 'signin' && !id) { const b = await body(); return json(open(await all.signIn(b.name, b.key, ip))); }
  if (post && a === 'signout' && !id) { if (token) await all.signOut(token); return json({ ok: true }); }
  if (post && a === 'password' && !id) { await need(); const b = await body(); open(await all.newPassword(token!, b.key)); return json({ ok: true }); }
  if (!post && a === 'me' && !id) { const me = await need(); return json({ me, games: await all.games(me.id) }); }
  if (a === 'tables') {
    if (post && !id) {
      const me = await need(), b = await body();
      open(await all.mayStart(me.id));
      const made = newId();
      open(await table(env, made).create(made, me, b as unknown as NewTable));
      return json({ id: made });
    }
    if (!id || !/^[a-z0-9]{12}$/.test(id)) throw new Refuse(404, "This game isn't here any more.");
    if (act === 'ws') return req.headers.get('Upgrade') === 'websocket' ? (table(env, id) as unknown as { fetch(r: Request): Promise<Response> }).fetch(req) : json({ error: 'Not a page.' }, 426);
    if (!post && !act) {
      const inv = await table(env, id).invite((await all.who(token))?.id ?? null);
      if (!inv) throw new Refuse(404, "This invite isn't open any more. Ask for a new one.");
      return json(inv);
    }
    if (post && act === 'join') { const me = await need(); if (!(await table(env, id).invite(null))) throw new Refuse(404, "This invite isn't open any more. Ask for a new one."); open(await table(env, id).join(me)); return json({ ok: true }); }
    if (post && act === 'cancel') { const me = await need(); open(await table(env, id).cancel(me.id)); return json({ ok: true }); }
  }
  throw new Refuse(404, 'Nothing here.');
}

/** The test copy of the site. Hidden from search engines. */
async function site(req: Request, from: string, path: string): Promise<Response> {
  const name = path === '/' ? 'index.html' : path.slice(1);
  if (req.method !== 'GET' || /(^|\/)\.|[^\w./-]/.test(name)) return new Response('Not found', { status: 404 });
  const r = await fetch(from + name, { cf: { cacheTtl: 30 } } as RequestInit);
  if (!r.ok) return new Response('Not found', { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': TYPES[name.split('.').pop()!] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) return env.SITE ? site(req, env.SITE, pathname) : new Response("Rosie's Game House: the game server.", { status: pathname === '/' ? 200 : 404 });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try { return await api(req, env, pathname.slice(5).split('/')); } catch (e) {
      if (e instanceof Refuse) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong on our side. Try again.' }, 500);
    }
  },
};
