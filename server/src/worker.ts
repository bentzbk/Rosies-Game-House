/** The game server's front door: accounts, invites and the way to each table. How to run and publish it: server/README.md. */
import type { NewTable } from '../../src/online/protocol';
import { Refuse, newId, open, players, table, type Env } from './env';
import { askGoogle } from './google';

export { Players } from './players';
export { Table } from './table';

// Sign-in travels in a header that only our own page adds, never in a cookie, so any site may ask but none can act as a player.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', woff2: 'font/woff2', ico: 'image/x-icon' };

// A sign-in only ever goes back to one of the site's own addresses.
const HOMES = /^https:\/\/(bentzbk\.github\.io|([a-z0-9-]+\.)?rosies-game-house\.pages\.dev)$|^http:\/\/localhost(:\d+)?$/;
const page = (text: string, status = 400) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** The two stops of a sign-in that the browser visits as pages: off to Google, and back from it. */
async function google(req: Request, env: Env, step: string): Promise<Response> {
  const here = new URL(req.url), all = players(env);
  if (step === 'start' && req.method === 'GET') {
    let back: URL;
    try { back = new URL(here.searchParams.get('back') ?? ''); } catch { return page('That link is broken.'); }
    if (back.origin !== here.origin && !HOMES.test(back.origin)) return page('That link is broken.');
    if (!env.GOOGLE_CLIENT) return page("Google sign-in isn't switched on yet.", 503);
    const { state, nonce } = open(await all.setOut(here.searchParams.get('c') ?? '', back.origin + back.pathname + back.search, req.headers.get('CF-Connecting-IP') ?? ''));
    return new Response(null, { status: 302, headers: { Location: askGoogle(env, here.origin, state, nonce), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  if (step === 'done' && req.method === 'POST') {
    const text = await req.text();
    if (text.length > 20_000) return page('Too much at once.', 413);
    const f = new URLSearchParams(text), r = await all.comeBack(f.get('state') ?? '', f.get('id_token'));
    if (!r) return page('That sign-in ran out. Go back to the game and try again.');
    return new Response(null, { status: 303, headers: { Location: `${r.back}#/signed/${r.code ?? r.why}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  return page('Nothing here.', 404);
}

async function api(req: Request, env: Env, path: string[]): Promise<Response> {
  const post = req.method === 'POST';
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
  const all = players(env);
  const body = async () => { const s = await req.text(); if (s.length > 2000) throw new Refuse(413, 'Too much at once.'); try { return JSON.parse(s || '{}') as Record<string, unknown>; } catch { throw new Refuse(400, 'That message was garbled.'); } };
  const signed = async () => { const me = await all.whoever(token); if (!me) throw new Refuse(401, 'Sign in first.'); return me; };
  const need = async () => { const m = await signed(); if (m.standing !== 'ok') throw new Refuse(403, m.standing === 'new' ? 'Ben or an admin has to approve you first.' : "This account can't play online here."); return { id: m.id, name: m.name }; };
  const [a, id, act] = path;

  if (post && a === 'signin' && !id) { const b = await body(); return json(open(await all.finish(b.code, b.proof))); }
  if (post && a === 'signout' && !id) { if (token) await all.signOut(token); return json({ ok: true }); }
  if (post && a === 'name' && !id) { const me = await signed(), b = await body(); return json({ me: open(await all.rename(me.id, b.name)) }); }
  if (!post && a === 'me' && !id) { const me = await signed(); return json({ me, games: me.standing === 'ok' ? await all.games(me.id) : [], asks: me.admin ? await all.asks() : 0 }); }
  if (a === 'players') {
    const by = await signed();
    if (!by.admin) throw new Refuse(403, 'Only admins can see this.');
    if (post && id) { const b = await body(); for (const g of open(await all.decide(by.id, id, b.what))) await table(env, g).evict(id); }
    return json({ players: await all.accounts() });
  }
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
    const path = pathname.slice(5).split('/');
    if (path[0] === 'google') try { return await google(req, env, path[1]); } catch (e) { if (!(e instanceof Refuse)) console.error(e); return page(e instanceof Refuse ? e.message : 'Something went wrong on our side. Try again.', e instanceof Refuse ? e.status : 500); }
    try { return await api(req, env, path); } catch (e) {
      if (e instanceof Refuse) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong on our side. Try again.' }, 500);
    }
  },
};
