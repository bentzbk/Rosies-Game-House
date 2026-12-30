/**
 * Alerts from start to end: pretend phones turn them on, and a pretend delivery service opens what the server sends them.
 *   node server/test/alerts.mjs http://localhost:8787      (server started as in server/README.md)
 */
import { createServer } from 'node:http';
import { webcrypto as crypto } from 'node:crypto';
import { OWNER, OWNER2, fakeGoogle, person } from './fake-google.mjs';
const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, ''), LISTS = 'test-lists', PORT = 8797;
const say = (s, m) => s.ws.send(JSON.stringify(m)), leave = async (s) => { s.ws.close(); await sleep(200); };
let passed = 0;
const ok = (v, what) => { if (!v) { console.error('FAILED:', what); process.exit(1); } passed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (b) => Buffer.from(b).toString('base64url'), un = (s) => new Uint8Array(Buffer.from(s, 'base64url')), text = (s) => new TextEncoder().encode(s);
const google = await fakeGoogle();
const call = async (path, { token, body, method, lang = 'en' } = {}) => {
  const r = await fetch(BASE + '/api/' + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json', 'Accept-Language': lang }, body: body && JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const signIn = async (p) => {
  const proof = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
  const r = await google.trip(`${BASE}/api/google/start?c=${await google.sha(proof)}&back=${encodeURIComponent(BASE + '/')}`, p);
  return call('signin', { body: { code: r.to.split('#/signed/')[1], proof } });
};

// ---- the delivery service: it keeps what arrives, and phones open it with their own keys
const post = [], dead = new Set();
createServer((q, r) => { const parts = []; q.on('data', (c) => parts.push(c)); q.on('end', () => { const id = q.url.slice(1); if (dead.has(id)) { r.statusCode = 410; r.end(); return; } post.push({ id, headers: q.headers, body: Buffer.concat(parts) }); r.statusCode = 201; r.end(); }); }).listen(PORT, '127.0.0.1');
const hkdf = async (key, salt, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', key, 'HKDF', false, ['deriveBits']), n * 8));
async function phone(id) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), auth = crypto.getRandomValues(new Uint8Array(16)), pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const open = async (b) => { // RFC 8291, the phone's side
    const salt = b.subarray(0, 16), theirs = new Uint8Array(b.subarray(21, 21 + b[20])), shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, pair.privateKey, 256));
    const secret = await hkdf(shared, auth, Buffer.concat([text('WebPush: info\0'), pub, theirs]), 32);
    const key = await crypto.subtle.importKey('raw', await hkdf(secret, salt, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
    const out = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(secret, salt, text('Content-Encoding: nonce\0'), 12) }, key, b.subarray(21 + b[20])));
    return JSON.parse(new TextDecoder().decode(out.subarray(0, out.lastIndexOf(2))));
  };
  return { id, sub: { endpoint: `http://localhost:${PORT}/${id}`, keys: { p256dh: b64(pub), auth: b64(auth) } }, async next(what) { for (let i = 0; i < 60; i++) { const n = post.findIndex((p) => p.id === id); if (n >= 0) { const [m] = post.splice(n, 1); return { ...(await open(m.body)), headers: m.headers }; } await sleep(50); } ok(false, `${id} waited for: ${what}`); }, async quiet(what) { await sleep(400); ok(!post.some((p) => p.id === id), what); } };
}

const { key } = await call('alerts');
ok(un(key ?? '').length === 65, 'the page can ask for the key it needs');
const boss = await signIn(person('Owner', { sub: 'the-owner', email: OWNER, given: 'Test Owner' }));
const player = async (tag) => { const r = await signIn(person(tag)); await call('players/' + r.me.id, { token: boss.token, body: { what: 'ok' } }); return r; };
const a = await player('Ann'), b = await player('Bob'), pa = await phone('ann-phone'), pb = await phone('bob-phone'), pb2 = await phone('bob-tablet');
const stranger = await signIn(person('New'));
ok((await call('alerts', { body: { sub: pa.sub } })).status === 401 && (await call('alerts', { token: stranger.token, body: { sub: pa.sub } })).status === 403, 'only approved players get alerts');
for (const endpoint of ['https://example.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.example.com/x', 'https://fcm.googleapis.com:8443/x', 'https://127.0.0.1/', 'nonsense'])
  ok((await call('alerts', { token: a.token, body: { sub: { ...pa.sub, endpoint } } })).status === 400, `alerts can't be sent to ${endpoint}`);
ok((await call('alerts', { token: a.token, body: { sub: { ...pa.sub, keys: { p256dh: 'AAAA', auth: 'AAAA' } } } })).status === 400, 'broken keys are refused');
for (const [p, s] of [[a, pa], [b, pb], [b, pb2]]) ok((await call('alerts', { token: p.token, body: { sub: s.sub } })).status === 200, `${s.id} turns alerts on`);

// ---- chess by turns, with nobody looking
const { id } = await call('tables', { token: a.token, body: { kind: 'chess', live: false, seat: 0 } });
await call(`tables/${id}/join`, { token: b.token, method: 'POST' });
const j = await pa.next('someone took the invite');
ok(j.title.includes(b.me.name) && j.page === `#/t/${id}` && j.tag === id, 'the host hears that the invite was taken');
ok(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/.test(j.headers.authorization) && j.headers['content-encoding'] === 'aes128gcm' && j.headers.ttl, 'the delivery service gets what the standard asks for');
{
  const [, h, p, s] = /t=([\w-]+)\.([\w-]+)\.([\w-]+)/.exec(j.headers.authorization), c = JSON.parse(Buffer.from(p, 'base64url'));
  ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', un(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), un(s), text(`${h}.${p}`)), 'the pass is signed with the key the page was given');
  ok(c.aud === `http://localhost:${PORT}` && c.exp > Date.now() / 1000 && c.exp < Date.now() / 1000 + 86_400, 'the pass is for that service, for less than a day');
}
const seat = async (p, table = id) => { const ws = new WebSocket(BASE.replace(/^http/, 'ws') + `/api/tables/${table}/ws`), s = { ws, table: null }; ws.onmessage = (e) => { if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.table) s.table = m.table; }; await new Promise((r) => { ws.onopen = r; }); ws.send(JSON.stringify({ t: 'hi', token: p.token })); for (let i = 0; i < 60 && !s.table; i++) await sleep(50); ok(s.table, 'sits down'); return s; };
const sq = (s) => 'abcdefgh'.indexOf(s[0]) + (8 - Number(s[1])) * 8;
const sa = await seat(a);
sa.ws.send(JSON.stringify({ t: 'move', n: 0, from: sq('e2'), to: sq('e4') }));
const m1 = await pb.next('a move'), m2 = await pb2.next('a move');
ok(m1.title === 'Your turn in chess' && m1.body === `${a.me.name} played e4.` && m2.body === m1.body, 'every device of the next player hears about the move');
await pa.quiet('the player who moved hears nothing');
const sb = await seat(b);
sb.ws.send(JSON.stringify({ t: 'move', n: 1, from: sq('e7'), to: sq('e5') }));
await pa.quiet('no alert for someone who has the game open');
await leave(sb);
say(sa, { t: 'move', n: 2, from: sq('d2'), to: sq('d4') });
const m3 = await pb.next('the second move'); await pb2.next('the second move');
ok(m3.body === `${a.me.name} played d4.` && m3.tag === m1.tag, 'the next move brings another alert, in place of the first');
await leave(sa);
const sb2 = await seat(b);
say(sb2, { t: 'move', n: 3, from: sq('d7'), to: sq('d5') });
ok((await pa.next('a move with the app closed')).title === 'Your turn in chess', 'the one who started the game gets them too');

// ---- Slugs by turns
const slugs = await call('tables', { token: a.token, body: { kind: 'slugs', live: false, seat: 0, map: 'yard' } });
await call(`tables/${slugs.id}/join`, { token: b.token, method: 'POST' }); await pa.next('someone took the Slugs invite');
const turn = (n) => ({ t: 'turn', n, acts: [], state: { n } });
let ga = await seat(a, slugs.id);
say(ga, turn(0));
const s0 = await pb.next('a Slugs turn'); await pb2.next('a Slugs turn');
ok(s0.title === 'Your turn in Slugs' && s0.body === `${a.me.name} took their shot.` && s0.page === `#/t/${slugs.id}`, 'a Slugs turn brings an alert that opens that battle');
await leave(ga);
const gb = await seat(b, slugs.id);
say(gb, turn(1));
ok((await pa.next('a Slugs turn back')).title === 'Your turn in Slugs', 'and so does the turn that comes back');
await sleep(46_000); // Bob's phone lost its signal: the connection looks open, but his page has stopped asking
ga = await seat(a, slugs.id);
say(ga, turn(2));
ok((await pb.next('a turn while out of reach')).title === 'Your turn in Slugs', 'a phone that dropped off without a word still gets its alert'); await pb2.next('the same');
say(gb, turn(3)); await pa.quiet('no alert for someone watching the battle');
await leave(ga); await leave(gb);

// ---- live: whoever isn't there hears that the other one is
const live = (await call('tables', { token: a.token, body: { kind: 'chess', live: true, minutes: 5, seat: 0 } })).id;
let la = await seat(a, live);
say(la, { t: 'away' }); await sleep(100); // Ann locks her phone, and the line stays open
await call(`tables/${live}/join`, { token: b.token, method: 'POST' });
const here = await pa.next('a friend in the live game');
ok(here.title === `${b.me.name} is here to play` && here.page === `#/t/${live}`, 'the one who waits with a locked phone hears that the friend came');
let lb = await seat(b, live); await pa.quiet('but only once');
await leave(la); await leave(lb); la = await seat(a, live);
const calls = await pb.next('Ann in the live game'); await pb2.next('the same'); ok(calls.title === `${a.me.name} is waiting for you`, 'and the other way round');
await leave(la); la = await seat(a, live); await pb.quiet('not at every coming and going'); say(la, { t: 'resign' }); await pb.next('the end'); await pb2.next('the end');
say(la, { t: 'rematch' }); const re = await pb.next('the rematch'); await pb2.next('the rematch'); ok(re.title === `${a.me.name} wants a rematch` && re.page !== `#/t/${live}`, 'a wish for a rematch reaches someone who has left');
lb = await seat(b, re.page.slice(4)); await pa.next('Bob in the rematch'); await leave(la); await leave(lb);

dead.add('bob-tablet');
sb2.ws.send('ping'); // as every open page does
sb2.ws.send(JSON.stringify({ t: 'resign' }));
ok((await pa.next('the end')).title === 'Your chess game is over', 'the end of a game is worth an alert');
await leave(sb2);

// ---- turning them off, and phones that are gone
ok((await call('alerts', { token: b.token, body: { sub: pb.sub, off: true } })).status === 200, 'turns alerts off');
const second = await call('tables', { token: b.token, body: { kind: 'slugs', live: false, seat: 0, map: 'yard' } });
await call(`tables/${second.id}/join`, { token: a.token, method: 'POST' });
await pb.quiet('nothing after turning them off');
dead.delete('bob-tablet');
const third = await call('tables', { token: b.token, body: { kind: 'chess', live: false, seat: 0 } });
await call(`tables/${third.id}/join`, { token: a.token, method: 'POST' });
await pb2.quiet('a phone that was gone is forgotten');

// ---- the shopping list
const lists = (who, twist = {}) => google.statement({ sub: 'f-' + who, email: `${who}@example.com`, full: `${who[0].toUpperCase()}${who.slice(1)} Tester`, given: who }, undefined, { claims: { iss: `https://securetoken.google.com/${LISTS}`, aud: LISTS, firebase: { sign_in_provider: 'google.com', identities: { 'google.com': [`g-${who}`] } }, ...twist.claims }, ...(twist.forged ? { forged: true } : {}) });
const one = await lists('one'), two = await lists('two'), p1 = await phone('one-phone'), p2 = await phone('two-phone');
ok((await call('home/alerts', { token: one, body: { sub: p1.sub } })).status === 200 && (await call('home/alerts', { token: two, body: { sub: p2.sub } })).status === 200, 'both people of the household turn alerts on');
ok((await call('home/alerts', { token: await lists('three'), body: { sub: p1.sub } })).status === 403, 'nobody else can');
for (const [t, why] of [[await lists('one', { forged: true }), 'a forged sign-in'], [await lists('one', { claims: { aud: 'other' } }), "another project's sign-in"], [await lists('one', { claims: { email_verified: false } }), 'an unconfirmed address'], [await lists('one', { claims: { exp: 1 } }), 'an old sign-in'], [await google.statement({ sub: 'x', email: 'one@example.com', full: 'One' }, 'x'), 'a sign-in for the games'], [a.token, "a player's sign-in"], ['', 'no sign-in']])
  ok((await call('home/added', { token: t, body: { items: ['milk'] } })).status >= 400, `${why} is refused`);
await call('home/added', { token: one, body: { items: ['milk', ' eggs ', '', 5] } });
const s1 = await p2.next('new items');
ok(s1.title === 'One added to the shopping list' && s1.body === 'milk, eggs' && s1.page === 'home/#lists/Shopping', 'the other person hears what was added');
await p1.quiet('the person who added it does not');
await call('home/added', { token: two, body: { items: ['a', 'b', 'c', 'd', 'e', 'f'] } });
ok((await p1.next('many')).body === 'a, b, c and 3 more', 'a long list is shortened');

// ---- hearts
const id1 = 'aaaaaaaaaaaaaaaaaaaaaaaa', heart = (token, id) => call('home/heart', { token, body: id ? { id } : {} });
ok((await heart(await lists('three'), id1)).status === 403 && (await heart(a.token, id1)).status >= 400 && (await heart('', id1)).status >= 400, 'only the two people of the lists can send a heart');
ok((await heart(one, 'x')).status === 400, 'a broken heart is refused');
const h1 = await heart(one, id1), n1 = await p2.next('a heart');
ok(h1.on && h1.told && h1.to === 'Two' && n1.title === 'One sent you a heart \u2764\uFE0F' && n1.page === 'home/?send' && n1.tag === `heart-${id1}`, 'a heart reaches the other phone and says who it is from');
await p1.quiet('not the phone of whoever sent it'); await pa.quiet('and no player of the games');
ok((await heart(one, id1)).told === true, 'asking again about the same heart is fine'); await p2.quiet('and it is not sent twice');
await Promise.all([heart(one, 'bbbbbbbbbbbbbbbbbbbbbbbb'), heart(one, 'bbbbbbbbbbbbbbbbbbbbbbbb')]); await p2.next('one of a pair'); await p2.quiet('not even when both arrive at once');
const seen = await heart(two); ok(seen.last?.first === 'One' && seen.waiting === 0 && !seen.told, 'the other page shows the last heart');
await call('home/alerts', { token: two, body: { sub: p2.sub, off: true } });
const h2 = await heart(one, 'cccccccccccccccccccccccc'); await heart(one, 'dddddddddddddddddddddddd');
ok(h2.on === false && h2.told === false && h2.to === 'Two', 'it says when the other one has no alerts'); await p2.quiet('nothing goes out then');
await call('home/alerts', { token: two, body: { sub: p2.sub } });
ok((await p2.next('waiting hearts')).title === 'One sent you 2 hearts \u2764\uFE0F', 'waiting hearts arrive when alerts go on');
await call('home/alerts', { token: two, body: { sub: p2.sub } }); await p2.quiet('once');
await call('home/alerts', { token: two, body: { sub: p2.sub, off: true } }); await heart(one, 'eeeeeeeeeeeeeeeeeeeeeeee');
ok((await heart(two)).waiting === 1 && (await heart(two)).waiting === 0, 'or they show in the app, once');
await call('home/alerts', { token: two, body: { sub: p2.sub } }); await p2.quiet('and then need no alert');
dead.add('two-phone'); const h3 = await heart(one, 'ffffffffffffffffffffffff'); ok(!h3.told && !h3.on, 'a phone that is gone counts as no alerts');

dead.delete('two-phone'); await call('home/alerts', { token: two, body: { sub: p2.sub } }); await p2.next('the heart from before');

// ---- what a phone chose to hear about
ok((await call('home/alerts', { token: two, body: { sub: p2.sub, kinds: ['hearts', 'turns'] } })).status === 200, 'only hearts, please');
await call('home/added', { token: one, body: { items: ['tea'] } }); await p2.quiet('no shopping alert for someone who only wants hearts');
ok((await heart(one, 'hhhhhhhhhhhhhhhhhhhhhhhh')).told && /a heart/.test((await p2.next('a heart')).title), 'a heart still gets there');
await call('home/alerts', { token: two, body: { sub: p2.sub, kinds: ['shopping'] } }); ok((await call('home/heart', { token: one, body: {} })).on === false, 'the sender is told when hearts are off');
const pc = await phone('ann-new'); await call('alerts', { token: a.token, body: { sub: pa.sub, off: true } }); await call('alerts', { token: a.token, body: { sub: pc.sub, kinds: ['live'] } });
const calm = await call('tables', { token: a.token, body: { kind: 'chess', live: false, seat: 0 } }); await call(`tables/${calm.id}/join`, { token: b.token, method: 'POST' }); await pc.quiet('live games only: nothing about a game by turns');
const quick = await call('tables', { token: a.token, body: { kind: 'chess', live: true, minutes: 5, seat: 0 } }); await call(`tables/${quick.id}/join`, { token: b.token, method: 'POST' }); ok(/here to play/.test((await pc.next('a live game')).title), 'but a live one, yes');

// ---- one sign-in for the lists and the games
const first = await call('home/player', { token: one, body: {} }); ok(first.status === 200 && first.token && first.me.standing === 'new', 'someone of the home lists is known to the games, and still has to be approved');
ok((await call('me', { token: first.token })).me.id === first.me.id, 'and stays signed in');
const same = await signIn(person('One', { sub: 'g-one', email: 'one@example.com', given: 'one' })); ok(same.me.id === first.me.id, "it is the same player as with the games' own sign-in");
ok((await call('home/player', { token: await lists('three'), body: {} })).status === 403 && (await call('home/player', { token: await lists('one', { claims: { firebase: { sign_in_provider: 'password' } } }), body: {} })).status === 403 && (await call('home/player', { token: a.token, body: {} })).status >= 400, 'nobody else gets in this way');

// ---- a phone signed up from the games only, by someone of the lists
const off = (t, s) => call('home/alerts', { token: t, body: { sub: s.sub, off: true } }), pg = await phone('two-games');
await off(two, p2);
const tp = await call('home/player', { token: two, body: {} }); await call('players/' + tp.me.id, { token: boss.token, body: { what: 'ok' } });
ok((await heart(one, 'jjjjjjjjjjjjjjjjjjjjjjjj')).on === false, 'no phone yet');
await call('alerts', { token: tp.token, body: { sub: pg.sub } });
ok(/a heart/.test((await pg.next('the heart that waited')).title), 'turning alerts on in the games brings the heart that waited');
const g = await heart(one, 'kkkkkkkkkkkkkkkkkkkkkkkk'); ok(g.on && g.told && (await pg.next('a heart')).page === 'home/?send', 'and every heart after it');
await pa.quiet('friends who only play get none'); await pb.quiet('nor does anyone else');
await call('home/added', { token: one, body: { items: ['soap'] } }); ok((await pg.next('shopping')).body === 'soap', 'shopping too');
await call('alerts', { token: tp.token, body: { sub: pg.sub, kinds: ['turns', 'live'] } }); ok((await heart(one, 'llllllllllllllllllllllll')).on === false, 'a phone that wants only the games gets only those'); await pg.quiet('no heart');
await call('alerts', { token: tp.token, body: { sub: pg.sub, kinds: ['turns', 'hearts'] } }); await pg.next('the one that waited');
await call('home/alerts', { token: two, body: { sub: pg.sub, kinds: ['hearts'] } }); await heart(one, 'mmmmmmmmmmmmmmmmmmmmmmmm'); await pg.next('once'); await pg.quiet('signed up both ways, it still rings once');
await call('home/alerts', { token: two, body: { sub: pg.sub, kinds: ['shopping'] } }); ok((await heart(one, 'nnnnnnnnnnnnnnnnnnnnnnnn')).on === false, 'hearts off is off'); await pg.quiet('and quiet');
await call('alerts', { token: a.token, body: { sub: pa.sub, kinds: ['turns', 'live', 'shopping', 'hearts'] } }); await heart(two, 'pppppppppppppppppppppppp'); await call('home/added', { token: two, body: { items: ['x'] } }); await pa.quiet("a friend's phone gets nothing from the household, whatever it asks for");
for (const p of ['home/widget', 'widget', 'widget/link']) ok((await call(p, { token: one, body: {} })).status === 404, `${p} is gone`);

// ---- someone new asks to come in: every admin hears, each in their own language, and nobody else
const boss2 = await signIn(person('Second', { sub: 'the-second-owner', email: OWNER2, given: 'Test Second' })), po = await phone('owner-phone'), ps = await phone('second-phone');
await call('alerts', { token: boss.token, body: { sub: po.sub, kinds: ['turns', 'asks'] } }); await call('alerts', { token: boss2.token, body: { sub: ps.sub, kinds: ['asks'] } });
await call('alerts', { token: b.token, body: { sub: pb.sub, kinds: ['turns', 'live', 'asks'] } });
const lateOne = person('Late'), late = await signIn(lateOne), n4 = await po.next('someone asks'), n5 = await ps.next('and the other owner');
ok(/Late.* wants to come in$/.test(n4.title) && n4.page === '#/players', 'an owner hears that someone asks to come in');
ok(/[א-ת]/.test(n5.title) && n5.title.includes(late.me.name) && n5.page === '#/players', 'the other one hears it in Hebrew');
await pb.quiet('a player hears nothing of it, whatever their phone asks for');
await signIn(lateOne); await po.quiet('signing in again is no new question');
await call('players/' + late.me.id, { token: boss2.token, body: { what: 'ok' } });
const heb = await call('tables', { token: boss2.token, body: { kind: 'chess', live: false, seat: 0 } }); await call('alerts', { token: boss2.token, body: { sub: ps.sub, kinds: ['turns', 'asks'] } });
await call(`tables/${heb.id}/join`, { token: late.token, method: 'POST' }); ok(/[א-ת]/.test((await ps.next('a guest took the invite')).title), 'game alerts come in the language of whoever gets them');
// a new admin hears of the next one without touching a switch; someone blocked hears nothing, and can still turn alerts off
await call('players/' + b.me.id, { token: boss.token, body: { what: 'admin' } });
const odd = await signIn(person('Odd', { full: 'Odd\n\u202Ename' })), n6 = await pb.next('the new admin hears it'); ok(n6.page === '#/players' && n6.title === 'Odd name wants to come in' && n6.body.includes('@example.com'), 'the new admin hears of the next one, on one plain line'); await po.next('so does the owner'); await ps.next('and the other owner');
const gone = await player('Gone'), pn = await phone('gone-phone'); await po.next('that one asks too'); await pb.next('that one asks too'); await ps.next('that one asks too'); await call('alerts', { token: gone.token, body: { sub: pn.sub } });
const last = await call('tables', { token: gone.token, body: { kind: 'chess', live: false, seat: 0 } }); await call(`tables/${last.id}/join`, { token: a.token, method: 'POST' }); await pn.next('the invite was taken');
await call('players/' + gone.me.id, { token: boss.token, body: { what: 'no' } }); await pn.quiet('a blocked player gets no more alerts');
ok((await call('alerts', { token: gone.token, body: { sub: pn.sub, off: true } })).status === 200 && (await call('alerts', { token: gone.token, body: { sub: pn.sub } })).status === 403, 'they can turn them off, not on');
console.log(`${passed} alert checks passed`);
process.exit(0);
