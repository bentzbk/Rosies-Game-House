/** The game server's front door: accounts, invites and the way to each table. How to run and publish it: server/README.md. */
import type { NewTable } from '../../src/online/protocol';
import { Refuse, newId, open, players, table, type Env } from './env';
import { askGoogle, readHousehold } from './google';
import { readKinds, readSubscription } from './push';

import { askedIn, say } from './words';

export { Players } from './players';
export { Table } from './table';

// Sign-in travels in a header that only our own page adds, never in a cookie, so any site may ask but none can act as a player.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// A sign-in only ever goes back to one of the site's own addresses.
const HOMES = /^https:\/\/(home-dashboard-bs\.web\.app|bentzbk\.github\.io)$|^http:\/\/localhost(:\d+)?$/;
const page = (text: string, status = 400) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** The two stops of a sign-in that the browser visits as pages: off to Google, and back from it. */
async function google(req: Request, env: Env, step: string): Promise<Response> {
  const here = new URL(req.url), all = players(env);
  const oops = (text: string, status = 400) => page(say(text, askedIn(req)), status);
  if (step === 'start' && req.method === 'GET') {
    let back: URL;
    try { back = new URL(here.searchParams.get('back') ?? ''); } catch { return oops('That link is broken.'); }
    if (back.origin !== here.origin && !HOMES.test(back.origin)) return oops('That link is broken.');
    if (!env.GOOGLE_CLIENT) return oops("Google sign-in isn't switched on yet.", 503);
    const { state, nonce } = open(await all.setOut(here.searchParams.get('c') ?? '', back.origin + back.pathname + back.search, req.headers.get('CF-Connecting-IP') ?? ''));
    return new Response(null, { status: 302, headers: { Location: askGoogle(env, here.origin, state, nonce), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  if (step === 'done' && req.method === 'POST') {
    const text = await req.text();
    if (text.length > 20_000) return oops('Too much at once.', 413);
    const f = new URLSearchParams(text), r = await all.comeBack(f.get('state') ?? '', f.get('id_token'));
    if (!r) return oops('That sign-in ran out. Go back to the game and try again.');
    return new Response(null, { status: 303, headers: { Location: `${r.back}#/signed/${r.code ?? r.why}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  return oops('Nothing here.', 404);
}

async function api(req: Request, env: Env, path: string[]): Promise<Response> {
  const post = req.method === 'POST';
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
  const all = players(env);
  const body = async () => { const s = await req.text(); if (s.length > 2000) throw new Refuse(413, 'Too much at once.'); try { return JSON.parse(s || '{}') as Record<string, unknown>; } catch { throw new Refuse(400, 'That message was garbled.'); } };
  const signed = async () => { const me = await all.whoever(token); if (!me) throw new Refuse(401, 'Sign in first.'); return me; };
  const need = async () => { const m = await signed(); if (m.standing !== 'ok') throw new Refuse(403, m.standing === 'new' ? 'Ben or Shay has to say yes first.' : "This account can't play here."); return { id: m.id, name: m.name }; };
  const [a, id, act] = path;

  if (post && a === 'signin' && !id) { const b = await body(); return json(open(await all.finish(b.code, b.proof))); }
  if (post && a === 'signout' && !id) { if (token) await all.signOut(token); return json({ ok: true }); }
  if (post && a === 'name' && !id) { const me = await signed(), b = await body(); return json({ me: open(await all.rename(me.id, b.name)) }); }
  if (post && a === 'lang' && !id) { const me = await signed(), b = await body(); return json({ me: open(await all.choose(me.id, b.lang)) }); }
  if (!post && a === 'extras' && !id) { const me = await signed(); return json({ extras: open(await all.extras(me.id)) }); }
  if (!post && a === 'me' && !id) { const me = await signed(); return json({ me, games: me.standing === 'ok' ? await all.games(me.id) : [], asks: me.admin ? await all.asks() : 0 }); }
  if (a === 'alerts' && !id) {
    if (!post) return json({ key: await all.alertKey() });
    const b = await body(), me = b.off === true ? await signed() : await need(); // whoever may no longer play can still turn them off
    open(await all.alertMe(me.id, readSubscription(env, b.sub), b.off !== true, readKinds(b.kinds, ['turns', 'live', 'shopping', 'hearts', 'asks'])));
    if (b.off !== true) open(await all.heartsForPlayer(me.id));
    return json({ ok: true });
  }
  // the phone at home that is the link to the lights and the vacuum
  if (a === 'link' && id === 'ws') return req.headers.get('Upgrade') === 'websocket' ? (all as unknown as { fetch(r: Request): Promise<Response> }).fetch(req) : json({ error: 'Not a page.' }, 426);
  if (post && a === 'home') {
    const who = await readHousehold(env, token), b = await body();
    if (id === 'player') { if (!who.google) throw new Refuse(403, 'Sign in with Google.'); return json(open(await all.fromHome(who.google))); }
    if (id === 'alerts') {
      open(await all.alertMe(`home:${who.email}`, readSubscription(env, b.sub), b.off !== true, readKinds(b.kinds, ['shopping', 'hearts'])));
      if (b.off !== true) open(await all.heartsWaiting(who.email, who.first));
      return json({ ok: true });
    }
    if (id === 'devices') return json(open(await all.house(who.email, b)));
    if (id === 'heart') return json(open(await all.heart(who.email, who.first, b.id)));
    if (id === 'added') {
      const items = (Array.isArray(b.items) ? b.items : []).filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 20).map((x) => x.trim().slice(0, 60));
      if (items.length) open(await all.added(who.email, who.first, items));
      return json({ ok: true });
    }
  }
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
      const who = await all.who(token), inv = await table(env, id).invite(who?.id ?? null);
      if (!inv) throw new Refuse(404, "This invite isn't open any more. Ask for a new one.");
      // names are for people who were let in
      return json(who ? inv : { ...inv, from: say('A friend', askedIn(req)), fromHere: false });
    }
    if (post && act === 'join') { const me = await need(); if (!(await table(env, id).invite(null))) throw new Refuse(404, "This invite isn't open any more. Ask for a new one."); open(await table(env, id).join(me));
      // blocked in the same moment
      if (!(await all.who(token))) { await table(env, id).evict(me.id); throw new Refuse(403, "This account can't play here."); }
      return json({ ok: true }); }
    if (post && act === 'cancel') { const me = await need(); open(await table(env, id).cancel(me.id)); return json({ ok: true }); }
  }
  throw new Refuse(404, 'Nothing here.');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) {
      // the browser carries the part after # along, so an invite opens the same game there
      if (env.HOME && req.method === 'GET') return Response.redirect(env.HOME + (pathname === '/privacy.html' ? 'privacy.html' : ''), 302);
      return page("Rosie's Game House: the game server.", pathname === '/' ? 200 : 404);
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const path = pathname.slice(5).split('/');
    if (path[0] === 'google') try { return await google(req, env, path[1]); } catch (e) { if (!(e instanceof Refuse)) console.error(e); return page(say(e instanceof Refuse ? e.message : 'Something went wrong on our side. Try again.', askedIn(req)), e instanceof Refuse ? e.status : 500); }
    try { return await api(req, env, path); } catch (e) {
      if (e instanceof Refuse) return json({ error: say(e.message, askedIn(req)) }, e.status);
      console.error(e);
      return json({ error: say('Something went wrong on our side. Try again.', askedIn(req)) }, 500);
    }
  },
};
