/**
 * Lights and the vacuum from start to end: a pretend phone at home is the link, and pages of the household switch things through it.
 *   node server/test/devices.mjs http://localhost:8787      (server started as in server/README.md)
 */
import { webcrypto as crypto } from 'node:crypto';
import { fakeGoogle } from './fake-google.mjs';
const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, ''), LISTS = 'test-lists';
let passed = 0;
const ok = (v, what) => { if (!v) { console.error('FAILED:', what); process.exit(1); } passed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const google = await fakeGoogle();
const lists = (who, more = {}) => google.statement({ sub: who, email: `${who}@example.com`, full: who[0].toUpperCase() + who.slice(1) + ' Test' }, undefined, { claims: { iss: `https://securetoken.google.com/${LISTS}`, aud: LISTS, ...more } });
const house = async (token, body = {}) => { const r = await fetch(`${BASE}/api/home/devices`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const secret = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');

/** The phone at home. `does` says how it answers, or null to stay silent. */
const phone = async (key) => {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/link/ws`, { headers: { Authorization: `Bearer ${key}` } }), p = { ws, asked: [], get closed() { return ws.readyState > 1; }, does: () => ({ ok: true }) };
  ws.onmessage = async (e) => { if (e.data === 'pong') { p.pong = true; return; } const m = JSON.parse(e.data); if (m.t === 'hi') { p.hi = (p.hi ?? 0) + 1; return; } p.asked.push(m); const a = await p.does(m); if (a) ws.send(JSON.stringify({ t: 'did', n: m.n, ...a })); };
  p.say = async (m) => { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); await sleep(150); };
  p.open = await new Promise((r) => { ws.onopen = () => r(true); ws.onerror = () => r(false); });
  return p;
};
const lamp = { id: 'a1', name: 'Reading lamp', room: 'Study', kind: 'light', online: true, on: false, acts: ['on', 'off'] };
const robot = { id: 'v1', name: 'Dusty', room: 'Hall', kind: 'vacuum', online: true, doing: 'docked', acts: ['start', 'pause', 'dock'] };

const one = await lists('one'), two = await lists('two'), other = await lists('three');
await house(one, { unlink: true });
const none = await house(one); ok(none.status === 200 && none.linked === false && none.there === false && none.devices.length === 0, 'nothing is linked to begin with');
ok((await house(other)).status === 403 && (await house('')).status >= 400 && (await house(await lists('one', { aud: 'other' }))).status >= 400, 'only the two people of the lists can look');

// ---- linking
const key = secret(), hash = await google.sha(key);
ok(!(await phone(key)).open && !(await phone('')).open, 'a phone that nobody said yes to gets no line');
ok((await house(other, { link: hash })).status === 403 && (await house(one, { link: 'x' })).status === 400, 'nobody else can say yes, and a broken link is refused');
ok((await house(one, { link: hash })).linked, 'one of them says yes to it');
ok(!(await phone(hash)).open, 'the fingerprint in the address is not the key');
let p = await phone(key); ok(p.open, 'now its line opens');
ok((await fetch(`${BASE}/api/link/ws`)).status === 426, 'and it is not a page');
p.ws.send('ping'); await sleep(100); ok(p.pong, 'the line can be tested');
// the server runs with LINE_MS=1000 here
await sleep(2500); ok(p.hi >= 2, 'the server keeps the line warm by itself');

// ---- what there is
await p.say({ t: 'all', devices: [lamp, robot, { ...lamp, id: 'l1', name: 'Front door', kind: 'lock' }, { ...lamp, id: 'x', name: '' }, { ...lamp, id: 'y', acts: ['unlock'] }, null, 7] });
let h = await house(two); ok(h.linked && h.there && h.devices.map((d) => d.id).join() === 'a1,v1', 'the other one sees the lamp and the vacuum; locks and nonsense are dropped');
ok(h.devices[0].on === false && h.devices[1].doing === 'docked' && h.devices[1].on === null, 'and how they are');
await p.say({ t: 'all', devices: [robot, lamp, { ...lamp, id: 'n1', name: 'New lamp' }] }); ok((await house(one)).devices.map((d) => d.id).join() === 'v1,a1,n1', 'a new device is there by itself');
await p.say({ t: 'one', device: { ...lamp, on: true } }); ok((await house(one)).devices[1].on === true, 'someone used the switch on the wall');
await p.say({ t: 'one', device: { ...lamp, id: 'zz' } }); ok((await house(one)).devices.length === 3, 'a change to something unknown is ignored');

// ---- switching
const off = await house(two, { id: 'a1', act: 'off' }); ok(off.status === 200 && off.devices[1].on === false && p.asked.at(-1).id === 'a1' && p.asked.at(-1).act === 'off' && Math.abs(p.asked.at(-1).until - Date.now() - 8000) < 3000, 'a tap turns it off, and the page sees it');
ok((await house(one, { id: 'v1', act: 'start' })).devices[0].doing === 'cleaning' && (await house(one, { id: 'v1', act: 'pause' })).devices[0].doing === 'paused' && (await house(one, { id: 'v1', act: 'dock' })).devices[0].doing === 'returning', 'the vacuum starts, stops and goes home');
p.does = (m) => { p.ws.send(JSON.stringify({ t: 'one', device: { ...robot, doing: 'stuck' } })); return { ok: true }; };
ok((await house(one, { id: 'v1', act: 'start' })).devices[0].doing === 'stuck', "the link's own news counts more than a guess");
const n = p.asked.length;
ok((await house(other, { id: 'a1', act: 'on' })).status === 403 && (await house(one, { id: 'a1', act: 'start' })).status === 400 && (await house(one, { id: 'a1', act: 'unlock' })).status === 400 && (await house(one, { id: 'gone', act: 'on' })).status === 404 && (await house(one, { id: 7, act: 'on' })).status === 404 && p.asked.length === n, 'what may not or cannot be done never reaches the phone');
p.does = () => ({ ok: false, why: 'offline' }); const dead = await house(one, { id: 'a1', act: 'on' }); ok(dead.status === 502 && /Reading lamp is offline/.test(dead.error) && (await house(one)).devices[1].on === false, 'a lamp without power says so');
p.does = () => ({ ok: false }); ok(/didn't do it/.test((await house(one, { id: 'a1', act: 'on' })).error), 'and so does one that refuses');
p.does = () => null; const slow = Date.now(), quiet = await house(one, { id: 'a1', act: 'on' }); ok(quiet.status === 504 && Date.now() - slow < 11_000 && Date.now() - slow > 7000, 'a phone that stays silent is not waited for forever');
p.does = async (m) => { await sleep(300 * (m.id === 'a1' ? 2 : 1)); return { ok: m.id === 'a1' }; };
const [x, y] = await Promise.all([house(one, { id: 'a1', act: 'on' }), house(two, { id: 'n1', act: 'on' })]); ok(x.status === 200 && y.status === 502, 'two taps at once each get their own answer');

// ---- the phone goes away, comes back, or is replaced
p.does = () => ({ ok: true }); p.ws.close(); await sleep(300);
const gone = await house(one, { id: 'a1', act: 'off' }); ok(gone.status === 503 && /offline/.test(gone.error), 'nothing is kept for later when the phone is away'); h = await house(one); ok(h.linked && !h.there && h.devices.length === 3, 'the page still knows what there is');
p = await phone(key); ok(p.open && (await house(one)).there && !p.asked.length, 'it comes back, and the old tap does not');
const again = await phone(key); await sleep(200); ok(again.open && p.closed && (await house(one, { id: 'a1', act: 'off' })).status === 200 && again.asked.length === 1, 'a second line of the same phone takes over');
const garbled = again; await garbled.say('{'); await sleep(100); ok(garbled.closed, 'a garbled message ends the line');
const next = secret(); p = await phone(key); ok((await house(two, { link: await google.sha(next) })).devices.length === 0, 'a new phone starts afresh'); await sleep(200); ok(p.closed && !(await phone(key)).open, 'and the old one is out');
p = await phone(next); await p.say({ t: 'all', devices: [lamp] }); h = await house(one, { unlink: true }); await sleep(200); ok(!h.linked && !h.devices.length && p.closed && !(await phone(next)).open, 'unlinking forgets everything');
console.log(passed, 'device checks passed');
google.close(); process.exit(0);
