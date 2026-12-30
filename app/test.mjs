/**
 * Runs the finished sw.js the way a phone does, against a real web server: install, lose the connection, come back to a new version.
 *   node app/test.mjs dist
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
const DIST = path.resolve(process.argv[2] ?? 'dist');
let passed = 0;
const ok = (v, what) => { if (!v) { console.error('FAILED:', what); process.exit(1); } passed++; };

// ---- the site, which can go away, and can have some files replaced
let up = true, changed = {}, asked = [];
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', mp3: 'audio/mpeg', woff2: 'font/woff2', webmanifest: 'application/manifest+json', json: 'application/json' };
const web = createServer(async (q, r) => {
  if (!up) { q.socket.destroy(); return; }
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1); if (p === '' || p.endsWith('/')) p += 'index.html';
  asked.push(p);
  try { const b = changed[p] ?? await readFile(path.join(DIST, p)); r.setHeader('Content-Type', TYPES[p.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end('no'); }
});
await new Promise((f) => web.listen(0, '127.0.0.1', f));
const HOME = `http://localhost:${web.address().port}/`;

// ---- a small browser: kept files that outlive the worker, and one worker at a time
const store = new Map();
class Cache { constructor() { this.m = new Map(); } async put(k, r) { this.m.set(String(k.url ?? k), { b: await r.arrayBuffer(), h: [...r.headers] }); } async match(k) { const x = this.m.get(String(k.url ?? k)); return x && new Response(x.b.slice(0), { headers: x.h }); } }
const caches = { open: async (n) => { if (!store.has(n)) store.set(n, new Cache()); return store.get(n); }, keys: async () => [...store.keys()], delete: async (n) => store.delete(n) };
async function worker(code) {
  const on = {}, self = { registration: { scope: HOME, shown: [], showNotification(t, o) { this.shown.push([t, o]); return Promise.resolve(); } }, clients: { claim: async () => {} }, skipWaiting() { self.skipped = true; }, addEventListener: (t, f) => { on[t] = f; } };
  vm.runInNewContext(code, { self, caches, fetch, Response, URL, crypto, Object, Uint8Array, decodeURIComponent, Array, JSON, String, Math, Number, Promise, Error });
  const run = async (type, e = {}) => { const waits = []; on[type]({ ...e, waitUntil: (p) => waits.push(p) }); await Promise.all(waits); };
  const get = async (p, { mode = 'no-cors', range } = {}) => { let a; on.fetch({ request: { method: 'GET', url: new URL(p, HOME).href, mode, headers: new Headers(range ? { Range: range } : {}) }, respondWith: (x) => { a = x; } }); return a === undefined ? 'network' : await a; };
  return { run, get, self };
}
const swNow = async () => (changed['sw.js'] ?? await readFile(path.join(DIST, 'sw.js'))).toString();
const list = JSON.parse(/const FILES = (\{.*?\});/s.exec(await swNow())[1]), names = Object.keys(list);
const sha = (b) => createHash('sha256').update(Buffer.from(b)).digest('hex').slice(0, 16);

// ---- what has to be in the app
for (const f of ['index.html', 'home/index.html', 'heart/index.html', 'dashboards/index.html', 'dashboards/shared/offline-copy.js', 'app/app.js', 'manifest.webmanifest', 'app/icons/rosie-192.png']) ok(list[f], `${f} is kept on the phone`);
const onDisk = (await readdir(DIST, { recursive: true })).filter((f) => !['sw.js', 'version.json', 'home/jobs.js'].includes(f) && !f.endsWith('google-config.json'));
for (const f of onDisk) if ((await stat(path.join(DIST, f))).isFile()) ok(list[f.split(path.sep).join('/')], `${f} is kept on the phone`);
ok(!list['home/jobs.js'], 'the jobs page is not kept on every phone');
const man = JSON.parse(await readFile(path.join(DIST, 'manifest.webmanifest'), 'utf8')), own = JSON.parse(await readFile(path.join(DIST, 'manifest-home.webmanifest'), 'utf8'));
ok(!man.shortcuts && own.shortcuts.length && own.id === man.id && own.start_url === man.start_url && own.name === man.name, "everybody's app and Ben and Shay's are one app, and only theirs has shortcuts to the lists");
for (const i of [...man.icons, ...own.shortcuts.flatMap((s) => s.icons)]) { const b = await readFile(path.join(DIST, i.src)); ok(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` === i.sizes, `${i.src} has the size it says`); }
for (const f of names.filter((n) => n.endsWith('.html'))) {
  const t = await readFile(path.join(DIST, f), 'utf8');
  ok(t.includes('app/app.js') && t.includes('manifest.webmanifest'), `${f} has the app script`);
  for (const m of t.matchAll(/(?:href|src)="([^"#?:]+\.(?:css|js|png|webmanifest))"/g)) ok(list[path.posix.join(path.posix.dirname(f), m[1])], `${f} asks for ${m[1]}, which is kept`);
  for (const m of t.matchAll(/["'(]((?:\.\.?\/)*vendor\/[^"')]+)/g)) ok(list[path.posix.join(path.posix.dirname(f), m[1])], `${f} asks for ${m[1]}, which is kept`);
}
for (const f of names.filter((n) => /^vendor\/.*\.js$/.test(n))) ok(!/from\s*"https:/.test(await readFile(path.join(DIST, f), 'utf8')), `${f} asks for nothing outside`);
for (const f of names.filter((n) => /^vendor\/.*\.css$/.test(n))) for (const m of (await readFile(path.join(DIST, f), 'utf8')).matchAll(/url\(([^)]+)\)/g)) ok(list['vendor/fonts/' + m[1]], `the font ${m[1]} is kept`);

// ---- first visit, then no connection, also after the phone has closed everything
let w = await worker(await swNow());
await w.run('install'); await w.run('activate');
const first = asked.length; ok(first === names.length, 'the first visit fetches every file once');
up = false; w = await worker(await swNow());
for (const f of names) { const r = await w.get(f); ok(r !== 'network' && sha(await r.arrayBuffer()) === list[f], `${f} opens offline`); }
for (const [p, f] of [['', 'index.html'], ['?kids=1', 'index.html'], ['home/', 'home/index.html'], ['home/?behind', 'home/index.html'], ['heart/', 'heart/index.html'], ['heart/?send', 'heart/index.html'], ['dashboards/', 'dashboards/index.html']]) ok(sha(await (await w.get(p, { mode: 'navigate' })).arrayBuffer()) === list[f], `/${p} opens offline`);
const slash = await w.get('home?x=1', { mode: 'navigate' }).catch((e) => e); ok(slash instanceof Error || slash.status === 302, '/home goes to /home/');
for (const p of ['__/auth/handler', 'version.json', 'dashboards/shared/google-config.json', 'https://firestore.googleapis.com/x', 'nothing.html']) ok((await w.get(p)) === 'network', `${p} is left alone`);
const sound = names.find((n) => n.endsWith('.mp3'));
if (sound) { const all = Buffer.from(await (await w.get(sound)).arrayBuffer()), r = await w.get(sound, { range: 'bytes=10-19' }), t = await w.get(sound, { range: 'bytes=-5' }); ok(r.status === 206 && Buffer.from(await r.arrayBuffer()).equals(all.subarray(10, 20)) && r.headers.get('Content-Range') === `bytes 10-19/${all.length}` && Buffer.from(await t.arrayBuffer()).equals(all.subarray(-5)), 'players can ask for a piece of a sound'); }

// ---- a new version: only what changed is fetched, and the old one stays until the page says go
up = true; asked = [];
const page = Buffer.from((await readFile(path.join(DIST, 'home/index.html'), 'utf8')) + '<!-- two -->');
const next = async (say) => (await readFile(path.join(DIST, 'sw.js'), 'utf8')).replace(/const BUILD = '[^']*'/, `const BUILD = '${say}'`).replace(`"home/index.html":"${list['home/index.html']}"`, `"home/index.html":"${sha(page)}"`);
const broken = await worker(await next('half')); // the list is new, but the site still hands out the old page
ok(await broken.run('install').then(() => false, () => true), 'a half-published version is refused');
ok(sha(await (await w.get('home/')).arrayBuffer()) === list['home/index.html'], 'and the old one still opens');
changed = { 'home/index.html': page, 'sw.js': Buffer.from(await next('two')) }; asked = [];
const w2 = await worker(await swNow()); await w2.run('install');
ok(asked.length === 1 && asked[0] === 'home/index.html', `an update fetches only what changed (${asked})`);
ok(!w2.self.skipped && sha(await (await w.get('home/')).arrayBuffer()) === list['home/index.html'], 'nothing switches in the middle of a game');
await w2.run('message', { data: 'go' }); ok(w2.self.skipped, 'the page can say go'); await w2.run('activate');
up = false;
ok(sha(await (await w2.get('home/')).arrayBuffer()) === sha(page) && store.size === 1, 'then the new version opens, also offline, and the old copy is gone');

// ---- an alert
await w2.run('push', { data: { json: () => ({ title: 'Your turn in chess', body: 'x', page: '#/t/abc', tag: 'abc' }) } });
ok(w2.self.registration.shown[0][0] === 'Your turn in chess' && w2.self.registration.shown[0][1].data.page === '#/t/abc', 'an alert is shown');
console.log(`${passed} app checks passed: ${names.length} files, all of them offline`);
process.exit(0);
