/**
 * Plays whole games between two separate connections, the way two phones would, against a running server.
 *   node server/test/two-players.mjs http://localhost:8787
 * Makes throwaway players whose names start with "Test".
 */
import { webcrypto as crypto } from 'node:crypto';
const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
let passed = 0;
const ok = (v, what) => { if (!v) { console.error('FAILED:', what); process.exit(1); } passed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = () => Math.random().toString(36).slice(2, 8);
const key = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');

const call = async (path, { token, body, method } = {}) => {
  const r = await fetch(BASE + '/api/' + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const player = async (tag) => { const k = key(), name = `Test ${tag} ${rnd()}`; const r = await call('signup', { body: { name, key: k } }); ok(r.status === 200 && r.token, `sign up ${tag}: ${r.error}`); return { name, key: k, token: r.token, id: r.me.id }; };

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

// ---- accounts
const ann = await player('Ann'), bob = await player('Bob'), eve = await player('Eve');
ok((await call('signup', { body: { name: ann.name.toUpperCase(), key: key() } })).status === 409, 'a taken name is refused whatever its case');
ok((await call('signup', { body: { name: 'x', key: key() } })).status === 400, 'a one-letter name is refused');
ok((await call('signup', { body: { name: 'Test <b>' + rnd(), key: key() } })).status === 400, 'a name with markup is refused');
ok((await call('signin', { body: { name: ann.name, key: key() } })).status === 401, 'a wrong password is refused');
const again = await call('signin', { body: { name: ann.name.toLowerCase(), key: ann.key } });
ok(again.status === 200 && again.me.id === ann.id, 'the same player signs in on a second device');
ok((await call('me')).status === 401, 'a guest has no games list');
ok((await call('tables', { body: { kind: 'chess', live: false } })).status === 401, 'a guest cannot make an online game');

// ---- chess, one turn at a time
let id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: false, seat: 0 } })).id;
let inv = await call('tables/' + id);
ok(inv.from === ann.name && inv.phase === 'open' && inv.mySeat === null, 'someone new sees who invited them before signing in');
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
await call(`tables/${id}/join`, { method: 'POST', token: bob.token });
a = new Seat(ann, id); await a.ready; await a.until((s) => s.table?.phase === 'wait', 'to wait for Bob'); ok(!a.table.clock.running, 'no clock runs before both are here');
b = new Seat(bob, id); await b.ready; await a.until((s) => s.table.phase === 'play', 'the live start'); await b.until((s) => s.table?.phase === 'play', 'the live start');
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

// ---- leaving
id = (await call('tables', { token: ann.token, body: { kind: 'chess', live: false } })).id;
ok((await call(`tables/${id}/cancel`, { method: 'POST', token: bob.token })).status === 409, "nobody else can cancel Ann's invite");
ok((await call(`tables/${id}/cancel`, { method: 'POST', token: ann.token })).ok, 'Ann takes her invite back'); ok((await call('tables/' + id)).status === 404, 'a cancelled invite is gone');
const k2 = key(); ok((await call('password', { token: ann.token, body: { key: k2 } })).ok, 'a new password');
ok((await call('me', { token: again.token })).status === 401 && (await call('me', { token: ann.token })).status === 200, 'a new password signs the other devices out');
ok((await call('signin', { body: { name: ann.name, key: ann.key } })).status === 401 && (await call('signin', { body: { name: ann.name, key: k2 } })).status === 200, 'only the new password works');
await call('signout', { token: bob.token, method: 'POST' }); ok((await call('me', { token: bob.token })).status === 401, 'signing out ends the session');
let last; for (let i = 0; i < 12; i++) last = await call('signin', { body: { name: eve.name, key: key() } }); ok(last.status === 429, 'guessing passwords is slowed down');
console.log(`Two players, two connections: ${passed} checks passed against ${BASE}`);
process.exit(0);
