/**
 * Plays whole games between two separate connections, the way two phones would, against a running server.
 *   node server/test/two-players.mjs http://localhost:8787
 * Players sign in through a pretend Google, so the server has to be started for tests (server/README.md).
 */
import { webcrypto as crypto } from 'node:crypto';
import { CLIENT, OWNER, OWNER2, fakeGoogle, person } from './fake-google.mjs';
const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
let passed = 0;
const ok = (v, what) => { if (!v) { console.error('FAILED:', what); process.exit(1); } passed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const google = await fakeGoogle();
const key = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');

const call = async (path, { token, body, method, lang = 'en' } = {}) => {
  const r = await fetch(BASE + '/api/' + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json', 'Accept-Language': lang }, body: body && JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
/** One sign-in from start to end, as the page does it. */
const signIn = async (p, twist = {}) => {
  const proof = key(), r = await google.trip(`${BASE}/api/google/start?c=${await google.sha(proof)}&back=${encodeURIComponent(twist.back ?? BASE + '/')}`, p, twist);
  const code = r.to?.split('#/signed/')[1];
  return { ...r, code, proof, ...(/^[0-9a-f]{64}$/.test(code) ? await call('signin', { body: { code, proof: twist.proof ?? proof } }) : {}) };
};
const boss = await signIn(person('Owner', { sub: 'the-owner', email: OWNER, given: 'Test Owner' }));
const decide = (id, what, token = boss.token) => call('players/' + id, { token, body: { what } });
const player = async (tag) => { const p = person(tag), r = await signIn(p); ok(r.token && r.me.standing === 'new', `sign in ${tag}: ${r.error}`); ok((await decide(r.me.id, 'ok')).status === 200, `approve ${tag}`); return { p, name: r.me.name, token: r.token, id: r.me.id }; };

/** One device at a table. */
class Seat {
  constructor(p, id) { this.p = p; this.id = id; this.log = []; this.open(); }
  open() {
    this.ws = new WebSocket(BASE.replace(/^http/, 'ws') + `/api/tables/${this.id}/ws`);
    this.ready = new Promise((r, f) => { this.ws.onopen = () => { this.ws.send(JSON.stringify({ t: 'hi', token: this.p.token })); r(); }; this.ws.onerror = f; });
    this.ws.onmessage = (e) => { const m = JSON.parse(e.data); this.log.push(m); if (m.table) { this.table = m.table; if (m.t === 'table') this.seat = m.seat; } if (m.slugs) this.slugs = m.slugs; };
  }
  say(m) { this.ws.send(JSON.stringify(m)); }
  async until(f, what) { for (let i = 0; i < 100; i++) { if (f(this)) return; await sleep(50); } ok(false, `${this.p.name} waited for: ${what}`); }
  bye() { this.ws.close(); }
}
const sq = (s) => 'abcdefgh'.indexOf(s[0]) + (8 - Number(s[1])) * 8;
/** a and b sit wherever they were seated; moves alternate from White. */
const moves = async (a, b, list) => {
  const w = a.seat === 0 ? a : b, bl = w === a ? b : a;
  for (const m of list.split(' ')) {
    const n = w.table.turn, me = n % 2 ? bl : w, them = me === w ? bl : w;
    me.say({ t: 'move', n, from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)), ...(m[4] ? { promo: m[4] } : {}) });
    await me.until((s) => s.table.turn === n + 1, `own move ${m}`); await them.until((s) => s.table.turn === n + 1, `their move ${m}`);
  }
  return [w, bl];
};

// ---- the server's own address
{
  const to = async (p) => (await fetch(BASE + p, { redirect: 'manual' })).headers.get('Location') ?? '';
  const home = await to('/'); ok(/^https:\/\/.+\/$/.test(home) && (await to('/privacy.html')) === home + 'privacy.html' && (await to('/anything')) === home, 'pages at the server\'s address lead to the site');
}

// ---- signing in, and the owner's say
ok(boss.me.owner && boss.me.standing === 'ok', 'the owner needs nobody to approve them');
{
  const p = person('New'), r = await signIn(p);
  ok(r.q.get('client_id') === CLIENT && r.q.get('response_type') === 'id_token' && r.q.get('scope') === 'openid email profile', 'Google is asked for name and email only');
  ok(r.me.standing === 'new' && !r.me.owner && r.me.name === p.given && !JSON.stringify(r.me).includes('@'), 'a new account waits, under its first name');
  ok((await call('me', { token: r.token })).games.length === 0, 'someone waiting can see that they are waiting');
  ok((await call('tables', { token: r.token, body: { kind: 'chess', live: false } })).status === 403, 'someone waiting cannot make a game');
  ok((await call('players', { token: r.token })).status === 403 && (await call('players')).status === 401 && (await decide(r.me.id, 'ok', r.token)).status === 403, 'nobody but the owner sees the list or approves');
  ok((await call('me', { token: boss.token })).asks >= 1, 'the owner is told someone is asking');
  const line = (await call('players', { token: boss.token })).players.find((x) => x.id === r.me.id);
  ok(line.email === p.email && line.google === p.full && line.standing === 'new', 'the owner sees the Google name and email');
  await decide(r.me.id, 'no'); ok((await call('me', { token: r.token })).me.standing === 'no', 'declined');
  const twice = await signIn(p); ok(twice.me.id === r.me.id && twice.me.standing === 'no', 'signing in again does not undo a no');
  await decide(r.me.id, 'ok'); ok((await call('me', { token: r.token })).me.standing === 'ok', 'the owner can change their mind');
  ok((await decide(boss.me.id, 'no')).status === 409, 'the owner cannot lock themselves out');
  ok((await call('name', { token: r.token, body: { name: ' Test  Star ' } })).me.name === 'Test Star' && (await call('name', { token: r.token, body: { name: '<b>x</b>' } })).status === 400, 'a player picks the name others see');
  ok((await signIn(p)).me.name === 'Test Star', 'the chosen name stays');
  await decide(r.me.id, 'forget'); ok((await call('me', { token: r.token })).status === 401 && !(await call('players', { token: boss.token })).players.some((x) => x.email === p.email), 'deleting an account erases it');
  const back = await signIn(p); ok(back.me.standing === 'new' && back.me.id !== r.me.id, 'a deleted account starts over and waits again'); await decide(back.me.id, 'forget');
}
{
  const p = person('Crook'), no = async (twist, what, why = 'failed') => { const r = await signIn(p, twist); ok(!r.token && (r.code === why || r.error), what); };
  await no({ forged: true }, 'a statement Google did not sign is refused');
  await no({ claims: { aud: 'someone-else' } }, "another site's statement is refused");
  await no({ claims: { iss: 'https://evil.example' } }, 'another issuer is refused');
  await no({ claims: { nonce: 'old' } }, 'a statement from another sign-in is refused');
  await no({ claims: { exp: 1000 } }, 'an old statement is refused');
  await no({ head: { alg: 'none' } }, 'an unsigned statement is refused'); await no({ head: { alg: 'HS256' } }, 'another kind of signature is refused');
  await no({ claims: { email: OWNER, email_verified: false } }, 'an unconfirmed address is refused, the owner\'s above all', 'email');
  await no({ proof: key() }, 'a code is useless to anyone who did not start the sign-in');
  ok((await signIn(p, { state: 'x' })).status === 400, 'an answer nobody asked for is refused');
  ok((await signIn(null)).code === 'stopped', 'stopping at Google leads back to the game');
  for (const back of ['https://evil.example/', 'https://bentzbk.github.io.evil.example/', 'https://home-dashboard-bs.web.app.evil.example/', 'https://home-dashboard-bs--x.web.app/', 'https://rosies-game-house.pages.dev/', 'javascript:alert(1)', '//evil.example']) ok((await signIn(p, { back })).status === 400, `never sent on to ${back}`);
  ok((await signIn(p, { back: 'https://bentzbk.github.io/Rosies-Game-House/' })).to.startsWith('https://bentzbk.github.io/Rosies-Game-House/#/signed/'), 'back to the page it came from');
  ok((await signIn(p, { back: 'https://home-dashboard-bs.web.app/' })).to.startsWith('https://home-dashboard-bs.web.app/#/signed/'), 'and to the new address');
  const r = await signIn(p); ok(r.token, 'the honest way still works'); ok((await r.post()).status === 400, 'the same answer from Google works once'); ok((await call('signin', { body: { code: r.code, proof: r.proof } })).status === 400, 'a code works once');
  for (const old of ['signup', 'password']) ok((await call(old, { body: { name: 'Test', key: key() } })).status === 404, `no ${old} any more`);
  ok((await call('signin', { body: { name: 'Test', key: key() } })).status === 400, 'a name and password are no way in');
}

{
  const kim = await player('Kim'), lou = await player('Lou'), wait = await signIn(person('Wait')), as = (p, id, what) => decide(id, what, p.token), me = async (p) => (await call('me', { token: p.token })).me;
  ok(!(await me(kim)).admin && (await as(kim, wait.me.id, 'ok')).status === 403, 'an ordinary player approves nobody');
  ok((await as(kim, kim.id, 'admin')).status === 403, 'nobody makes themselves an admin');
  ok((await decide(wait.me.id, 'admin')).status === 409, 'someone waiting cannot be made an admin');
  ok((await decide(kim.id, 'admin')).status === 200 && (await me(kim)).admin && !(await me(kim)).owner, 'the owner makes Kim an admin');
  const seen = await call('players', { token: kim.token }); ok(seen.players.some((x) => x.id === wait.me.id && x.email.includes('@')) && (await call('me', { token: kim.token })).asks >= 1, 'an admin sees who is asking, with their email');
  ok((await as(kim, wait.me.id, 'ok')).status === 200 && (await me(wait)).standing === 'ok', 'an admin approves');
  ok((await as(kim, wait.me.id, 'no')).status === 200 && (await me(wait)).standing === 'no', 'an admin removes a player');
  for (const what of ['admin', 'player', 'forget']) ok((await as(kim, lou.id, what)).status === 403, `an admin cannot do "${what}"`);
  ok((await as(kim, kim.id, 'player')).status === 403, 'an admin cannot change their own rank');
  for (const what of ['no', 'forget', 'player', 'admin']) ok((await as(kim, boss.me.id, what)).status === 409, `an admin cannot do "${what}" to the owner`);
  ok((await decide(boss.me.id, 'player')).status === 409, 'the owner stays the owner');
  await decide(lou.id, 'admin'); ok((await as(kim, lou.id, 'no')).status === 403 && (await me(lou)).admin, 'an admin cannot remove another admin');
  await decide(kim.id, 'player'); ok(!(await me(kim)).admin && (await me(kim)).standing === 'ok' && (await call('players', { token: kim.token })).status === 403 && (await as(kim, wait.me.id, 'ok')).status === 403, 'the owner takes it back, and it ends at once');
  await decide(lou.id, 'no'); ok((await call('players', { token: lou.token })).status === 403, 'a removed admin sees nothing'); await decide(lou.id, 'ok'); ok((await me(lou)).standing === 'ok' && !(await me(lou)).admin, 'an admin who comes back is an ordinary player');
}

// ---- two owners, equal in everything, and the language each person chose
{
  const two = await signIn(person('Second', { sub: 'the-second-owner', email: OWNER2, given: 'Test Second' })), who = async (p) => (await call('me', { token: p.token })).me;
  ok(two.me.owner && two.me.admin && two.me.standing === 'ok' && two.me.lang === 'he' && boss.me.lang === null, 'the second owner is an owner too, and starts in Hebrew');
  const kid = await signIn(person('Kid')), line = async () => (await call('players', { token: boss.token })).players.find((x) => x.id === kid.me.id);
  ok((await line()).decided === null && (await line()).asked > 0, 'the list says when someone asked');
  ok((await decide(kid.me.id, 'ok', two.token)).status === 200 && (await who(kid)).standing === 'ok', 'the second owner lets someone in');
  ok((await line()).decider === two.me.name && (await line()).decided > 0, 'and the list says who did, and when');
  ok((await decide(kid.me.id, 'admin', two.token)).status === 200 && (await who(kid)).admin && (await decide(kid.me.id, 'no', two.token)).status === 200, 'the second owner makes an admin, and blocks one');
  for (const what of ['no', 'forget', 'player', 'admin']) ok((await decide(boss.me.id, what, two.token)).status === 409 && (await decide(two.me.id, what)).status === 409 && (await decide(two.me.id, what, two.token)).status === 409, `no owner can do "${what}" to an owner`);
  ok((await call('lang', { token: kid.token, body: { lang: 'he' } })).me.lang === 'he' && (await call('lang', { token: kid.token, body: { lang: 'fr' } })).status === 400 && (await call('lang', { body: { lang: 'he' } })).status === 401, 'everyone chooses their own language, also while they wait');
  ok(/[א-ת]/.test((await call('tables', { token: kid.token, lang: 'he', body: { kind: 'chess', live: false } })).error) && /^[ -~]+$/.test((await call('tables', { token: kid.token, body: { kind: 'chess', live: false } })).error), 'and is told no in it');
  // the owners' own version of the games
  await decide(kid.me.id, 'ok');
  ok('extras' in (await call('extras', { token: boss.token })) && 'extras' in (await call('extras', { token: two.token })), 'both owners may ask for their own version');
  const out = [await call('extras'), await call('extras', { token: 'f'.repeat(64) }), await call('extras', { token: kid.token })];
  await decide(kid.me.id, 'admin'); out.push(await call('extras', { token: kid.token }));
  ok(out.map((r) => r.status).join() === '401,401,403,403' && out.every((r) => !('extras' in r)), 'nobody else gets it: no guest, no player, no admin');
  ok((await decide(kid.me.id, 'forget', two.token)).status === 200 && (await call('me', { token: kid.token })).status === 401, 'the second owner removes an account');
}

const ann = await player('Ann'), bob = await player('Bob'), eve = await player('Eve');
const again = await signIn(ann.p);
ok(again.me.id === ann.id && again.token !== ann.token, 'the same player signs in on a second device');
ok((await call('me')).status === 401, 'a guest has no games list');
ok((await call('tables', { body: { kind: 'chess', live: false } })).status === 401, 'a guest cannot make an online game');

// ---- chess, one turn at a time
let id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: false, seat: 0 } })).id;
let inv = await call('tables/' + id);
ok(!JSON.stringify(inv).includes('@'), 'an invite carries no email'); ok(inv.from === 'A friend' && !inv.fromHere && inv.phase === 'open' && inv.mySeat === null, 'before the yes an invite names nobody');
ok((await call(`tables/${id}/join`, { method: 'POST' })).status === 401, 'taking an invite needs sign-in');
ok((await call(`tables/${id}/join`, { method: 'POST', token: bob.token })).ok, 'Bob takes the invite');
ok((await call(`tables/${id}/join`, { method: 'POST', token: eve.token })).status === 409, 'the invite works once');
ok((await call(`tables/${id}/cancel`, { method: 'POST', token: ann.token })).status === 409, 'a started game cannot be cancelled');
let a = new Seat(ann, id); await a.ready; await a.until((s) => s.table?.phase === 'play', 'the game to start with one player there');
a.say({ t: 'move', n: 0, from: sq('e2'), to: sq('e5') }); await a.until((s) => s.log.some((m) => m.t === 'no'), 'a refusal of an illegal move'); ok(a.table.turn === 0, 'an illegal move changes nothing');
a.say({ t: 'move', n: 0, from: sq('f2'), to: sq('f3') }); await a.until((s) => s.table.turn === 1, 'her move alone'); a.bye();
await sleep(300);
ok((await call('me', { token: bob.token })).games.find((g) => g.id === id).myTurn === true, "Bob's list says it's his turn");
ok((await call('me', { token: ann.token })).games.find((g) => g.id === id).myTurn === false, "Ann's list says it isn't hers");
let b = new Seat(bob, id); await b.ready; await b.until((s) => s.table?.turn === 1, 'the move made while he was away');
ok(b.seat === 1 && b.table.here[0] === false, 'Bob is Black and Ann is away');
const spy = new Seat(eve, id); await spy.ready; await spy.until((s) => s.log.some((m) => m.t === 'gone'), 'a stranger to be turned away'); ok(!spy.table, 'a stranger sees no board');
a = new Seat(ann, id); await a.ready; await a.until((s) => s.table, 'the board again'); await b.until((s) => s.table.here[0], 'Ann to show as here');
b.say({ t: 'move', n: 1, from: sq('e2'), to: sq('e4') }); await b.until((s) => s.log.some((m) => m.t === 'no'), "a refusal to move the other side's piece");
await moves(a, b, 'e7e5 g2g4 d8h4');
ok(a.table.phase === 'over' && a.table.result.winner === 1 && a.table.result.how === 'checkmate', "fool's mate ends the game for both");
ok((await call('me', { token: bob.token })).games.find((g) => g.id === id).won === true, "Bob's list shows the win");
b.say({ t: 'rematch' }); a.say({ t: 'rematch' });
await a.until((s) => s.table.rematch, 'the rematch'); await b.until((s) => s.table.rematch, 'the rematch'); ok(a.table.rematch === b.table.rematch, 'two taps make one rematch');
const re = a.table.rematch; a.bye(); b.bye();
b = new Seat(bob, re); await b.ready; await b.until((s) => s.table?.phase === 'play', 'the rematch to be ready'); ok(b.seat === 0, 'sides swap in the rematch');
a = new Seat(ann, re); await a.ready; await a.until((s) => s.table, 'the rematch board');
a.say({ t: 'draw', yes: true }); await b.until((s) => s.table.draw === 1, 'the draw offer'); b.say({ t: 'draw', yes: false }); await a.until((s) => s.table.draw === null, 'the no');
await moves(a, b, 'e2e4'); a.say({ t: 'draw', yes: true }); await b.until((s) => s.table.draw === 1, 'a second offer'); b.say({ t: 'draw', yes: true });
await a.until((s) => s.table.result?.how === 'agreed', 'the agreed draw'); a.bye(); b.bye();

// ---- chess, live
id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: true, minutes: 5, seat: 1 } })).id;
a = new Seat(ann, id); await a.ready; await a.until((s) => s.table?.phase === 'open', 'Ann in the game before anyone took the invite'); ok(!a.table.clock.running && a.table.seats[0] === null && a.table.here[1], 'she waits inside it');
ok((await call('tables/' + id, { token: eve.token })).fromHere === true, 'the invite says she is there');
a.say({ t: 'away' }); await sleep(100); ok((await call('tables/' + id, { token: eve.token })).fromHere === false, 'and when her screen goes off');
await call(`tables/${id}/join`, { method: 'POST', token: bob.token }); await a.until((s) => s.table.phase === 'play', 'the start, though her screen is off');
b = new Seat(bob, id); await b.ready; await b.until((s) => s.table?.phase === 'play', 'the start for Bob'); ok(!b.table.clock.running && b.table.met === false && !b.table.here[1], 'no clock runs while she is away');
await sleep(600); b.say({ t: 'move', n: 0, from: sq('g1'), to: sq('f3') }); await b.until((s) => s.table.turn === 1, 'his first move without her'); ok(b.table.clock.left[0] === 300_000 && !b.table.clock.running, 'which costs him no time');
b.bye(); await a.until((s) => !s.table.here[0], 'Bob to leave too');
a.say({ t: 'hi', token: ann.token }); await a.until((s) => s.table.here[1], 'Ann to be back on the same line'); ok(a.table.phase === 'play' && a.table.turn === 1 && !a.table.clock.running, 'she finds his move, and still no clock');
b = new Seat(bob, id); await b.ready; await a.until((s) => s.table.met && s.table.clock.running, 'the clock to start once they are together'); await b.until((s) => s.table?.clock.running, 'his clock too'); ok(a.table.clock.left[1] > 299_000, 'from the full time');
b.bye(); await a.until((s) => !s.table.here[0], 'Bob to drop'); ok(a.table.clock.running, 'from then on the clock runs whoever is away');
a.say({ t: 'resign' }); await a.until((s) => s.table.phase === 'over', 'the end'); a.bye();

// a live rematch: one tap, and whoever tapped waits inside it
a = new Seat(ann, id); b = new Seat(bob, id); await a.ready; await b.ready; await a.until((s) => s.table, 'the finished board'); await b.until((s) => s.table, 'the finished board');
b.say({ t: 'rematch' }); await a.until((s) => s.table.rematch, 'his wish on her screen'); { const id2 = a.table.rematch; b.bye(); b = new Seat(bob, id2); await b.ready; await b.until((s) => s.table?.phase === 'wait', 'Bob waiting in the rematch'); ok(b.seat === 1 && b.table.options.minutes === 5, 'sides swapped, same settings');
  b.bye(); await sleep(200); a.bye(); a = new Seat(ann, id2); await a.ready; await a.until((s) => s.table?.phase === 'play', 'the start when she comes, though he has stepped out'); ok(!a.table.clock.running, 'without a clock');
  a.say({ t: 'resign' }); await a.until((s) => s.table.phase === 'over', 'the end'); a.bye(); }

id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: true, minutes: 5, seat: 1 } })).id;
await call(`tables/${id}/join`, { method: 'POST', token: bob.token });
a = new Seat(ann, id); await a.ready; await a.until((s) => s.table?.phase === 'play', 'to be in it at once'); ok(!a.table.clock.running, 'no clock runs before both are here');
b = new Seat(bob, id); await b.ready; await a.until((s) => s.table.clock.running, 'the live start'); await b.until((s) => s.table?.clock.running, 'the live start');
await sleep(1100); await moves(a, b, 'e2e4');
ok(a.table.clock.left[0] < 299_200 && a.table.clock.left[0] > 290_000 && a.table.clock.left[1] > 299_000, "only the mover's clock ran");
b.bye(); await a.until((s) => !s.table.here[0], 'Bob to drop'); b = new Seat(bob, id); await b.ready; await b.until((s) => s.table?.turn === 1, 'Bob back at the same position');
b.say({ t: 'resign' }); await a.until((s) => s.table.result?.how === 'resigned' && s.table.result.winner === 1, 'the resignation'); a.bye(); b.bye();

// ---- slugs (the server carries turns, whatever is in them)
id = (await call('tables', { token: ann.token, body: { kind: 'slugs', live: true, map: 'kitchen', seat: 0 } })).id;
await call(`tables/${id}/join`, { method: 'POST', token: bob.token });
a = new Seat(ann, id); b = new Seat(bob, id); await a.ready; await b.ready; await a.until((s) => s.table?.phase === 'play', 'slugs start'); await b.until((s) => s.table?.phase === 'play', 'slugs start');
ok(a.table.options.map === 'kitchen' && a.table.seed === b.table.seed && a.slugs.state === null, 'both start from the same map and seed');
a.say({ t: 'act', n: 0, acts: [[3, 'm', 1]] }); await b.until((s) => s.log.some((m) => m.t === 'act' && m.acts[0][1] === 'm'), 'the crawl as it happens');
b.say({ t: 'act', n: 0, acts: [[3, 'm', 1]] }); b.say({ t: 'turn', n: 0, acts: [], state: { x: 9 } }); await b.until((s) => s.log.some((m) => m.t === 'no'), 'a refusal to play out of turn'); ok(!a.log.some((m) => m.t === 'act'), 'nothing leaks from the wrong side');
a.say({ t: 'turn', n: 0, acts: [[3, 'm', 1], [40, 'f', 0.5]], state: { hp: 60 } }); await b.until((s) => s.log.some((m) => m.t === 'turn' && m.turn.state.hp === 60), 'the finished turn');
b.say({ t: 'turn', n: 1, acts: [[9, 'f', 0.1]], state: { hp: 20 } }); await a.until((s) => s.table.turn === 2, "Bob's turn");
a.bye(); a = new Seat(ann, id); await a.ready; await a.until((s) => s.slugs, 'the battlefield again');
ok(a.slugs.state.hp === 20 && a.slugs.last.before.hp === 60 && a.slugs.last.acts.length === 1 && a.slugs.last.seat === 1, 'a returning player gets the last turn to watch and the state after it');
b.say({ t: 'claim' }); await b.until((s) => s.log.filter((m) => m.t === 'no').length === 2, 'no win while Ann is here');
a.say({ t: 'turn', n: 2, acts: [], state: { hp: 0 }, over: { winner: 0 } }); await b.until((s) => s.table.result?.winner === 0, 'the end'); a.bye(); b.bye();

// ---- live Slugs: nobody wins because the other one hasn't come yet
id = (await call('tables', { token: ann.token, body: { kind: 'slugs', live: true, map: 'yard', seat: 1 } })).id;
await call(`tables/${id}/join`, { method: 'POST', token: bob.token });
a = new Seat(ann, id); await a.ready; await a.until((s) => s.table, 'the battlefield'); a.say({ t: 'claim' }); await a.until((s) => s.log.some((m) => m.t === 'no'), 'no win over someone who has not been here'); a.say({ t: 'resign' }); await a.until((s) => s.table.phase === 'over', 'the end'); a.bye();

// ---- leaving
id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: false } })).id;
ok((await call(`tables/${id}/cancel`, { method: 'POST', token: bob.token })).status === 409, "nobody else can cancel Ann's invite");
ok((await call(`tables/${id}/cancel`, { method: 'POST', token: ann.token })).ok, 'Ann takes her invite back'); ok((await call('tables/' + id)).status === 404, 'a cancelled invite is gone');
await call('signout', { token: bob.token, method: 'POST' }); ok((await call('me', { token: bob.token })).status === 401, 'signing out ends the session');

// ---- the owner removes someone
id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: false, seat: 0 } })).id; await call(`tables/${id}/join`, { method: 'POST', token: eve.token });
const openId = (await call('tables', { token: eve.token, body: { kind: 'slugs', live: false } })).id;
a = new Seat(ann, id); const e = new Seat(eve, id); await a.ready; await e.ready; await e.until((s) => s.table, 'the board'); await a.until((s) => s.table?.here[1], 'Eve to be here');
ok((await decide(eve.id, 'no')).status === 200, 'the owner removes Eve');
await a.until((s) => s.table.phase === 'over' && s.table.result.winner === 0 && s.table.result.how === 'left', 'the game to go to Ann'); await e.until((s) => s.log.some((m) => m.t === 'gone') && s.ws.readyState > 1, 'Eve to be shown out');
ok((await call('tables/' + openId)).status === 404, "Eve's open invite is gone"); ok((await call(`tables/${id}/join`, { method: 'POST', token: eve.token })).status === 403, 'Eve cannot come back');
const late = new Seat(eve, id); await late.ready; await late.until((s) => s.log.some((m) => m.t === 'gone'), 'Eve to stay out'); ok(!late.table, 'and sees no board');
a.say({ t: 'rematch' }); await a.until((s) => s.log.some((m) => m.t === 'no'), 'no rematch with someone who is gone'); a.bye();
// ---- and someone whose game was over, but still open on their screen
{
  const fay = await player('Fay'), g = (await call('tables', { token: ann.token, body: { kind: 'chess', live: false, seat: 0 } })).id; await call(`tables/${g}/join`, { method: 'POST', token: fay.token });
  const f = new Seat(fay, g), n = new Seat(ann, g); await f.ready; await n.ready; await f.until((s) => s.table, 'the board'); await n.until((s) => s.table, 'the board'); f.say({ t: 'resign' }); await n.until((s) => s.table.phase === 'over', 'the end');
  await decide(fay.id, 'no'); await f.until((s) => s.ws.readyState > 1, 'Fay to be shown out of the finished game too');
  ok(!(await call('me', { token: ann.token })).games.some((x) => x.phase !== 'over' && x.opponent === fay.name), 'and starts no new one'); n.bye();
}
google.close();
console.log(`Two players, two connections: ${passed} checks passed against ${BASE}`);
process.exit(0);
