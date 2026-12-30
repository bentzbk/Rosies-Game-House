/**
 * Turns the finished site in dist/ into the installable app: `npm run build:app`.
 *   1. puts the home dashboard at home/,
 *   2. brings Google's fonts and the Firebase code into the site itself, so nothing outside is needed offline,
 *   3. adds the app script to every page,
 *   4. lists every file with its fingerprint in sw.js, which is what phones keep.
 * The GitHub Pages build (build:site) doesn't use this file.
 */
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DIST = path.resolve(process.argv[2] ?? 'dist'), HERE = import.meta.dirname, ROOT = path.dirname(HERE);
const SERVER = process.env.VITE_GAME_SERVER || 'https://rosies-game-house-play.ben-baichmankass.workers.dev';
const hash = (b, n = 16) => createHash('sha256').update(b).digest('hex').slice(0, n);
const put = async (name, body) => { const f = path.join(DIST, name); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, body); };
const get = async (url, headers = {}) => {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`${r.status}`); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (i === 3) throw new Error(`${url}: ${e.message}`); await new Promise((f) => setTimeout(f, 1000 * 2 ** i)); }
  }
};
const files = async () => (await readdir(DIST, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => path.relative(DIST, path.join(f.parentPath, f.name)).split(path.sep).join('/')).sort();

// 1. the dashboard, and the app's own files
await cp(path.join(ROOT, 'home/2-index.html'), path.join(DIST, 'home/index.html'));
await mkdir(path.join(DIST, 'heart'), { recursive: true });
await cp(path.join(ROOT, 'home/heart.html'), path.join(DIST, 'heart/index.html')); // an old address
for (const f of ['app.css', 'icons']) await cp(path.join(HERE, f), path.join(DIST, 'app', f), { recursive: true });
await put('app/app.js', (await readFile(path.join(HERE, 'app.js'), 'utf8')).replace('__SERVER__', SERVER));
// one for everybody, and one with shortcuts to the lists for Ben and Shay (app.js picks)
for (const f of ['manifest.webmanifest', 'manifest-home.webmanifest']) await cp(path.join(HERE, f), path.join(DIST, f));

// 2. nothing from outside
const pages = (await files()).filter((f) => f.endsWith('.html'));
const texts = Object.fromEntries(await Promise.all(pages.map(async (f) => [f, await readFile(path.join(DIST, f), 'utf8')])));
const up = (page) => '../'.repeat(page.split('/').length - 1) || './';
const FONTS = /https:\/\/fonts\.googleapis\.com\/css2\?[^"'`)\s\\]+/g, FIREBASE = /https:\/\/www\.gstatic\.com\/firebasejs\/([\d.]+)\/(firebase-[a-z-]+\.js)/g;
const SETS = new Set(['latin', 'latin-ext', 'hebrew']); // the alphabets the site is written in
for (const url of new Set(Object.values(texts).flatMap((t) => t.match(FONTS) ?? []))) {
  // the answer depends on the browser, so ask as a current one
  let css = (await get(url.replaceAll('&amp;', '&'), { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' })).toString();
  css = [...css.matchAll(/\/\*\s*([^*]+?)\s*\*\/\s*(@font-face\s*{[^}]*})/g)].filter((m) => SETS.has(m[1])).map((m) => m[2]).join('\n');
  if (!css) throw new Error(`No fonts in ${url}`);
  for (const src of new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]))) {
    const font = await get(src), name = `${hash(font)}.woff2`;
    await put(`vendor/fonts/${name}`, font);
    css = css.replaceAll(src, name);
  }
  const name = `vendor/fonts/${hash(css)}.css`;
  await put(name, css);
  for (const p of pages) texts[p] = texts[p].replaceAll(url, up(p) + name);
}
const firebase = new Map();
for (const t of Object.values(texts)) for (const m of t.matchAll(FIREBASE)) firebase.set(m[0], m);
for (const [url, [, version, name]] of firebase) {
  const code = (await get(url)).toString().replace(FIREBASE, './$2').replace(/\n?\/\/# sourceMappingURL=.*$/m, '');
  await put(`vendor/firebase-${version}/${name}`, code);
  for (const p of pages) texts[p] = texts[p].replaceAll(url, `${up(p)}vendor/firebase-${version}/${name}`);
}

// 3. the app script on every page (privacy pages included, so the back button stays inside the app)
for (const p of pages) {
  const u = up(p);
  const head = `<link rel="manifest" href="${u}manifest.webmanifest"><link rel="icon" href="${u}app/icons/rosie-192.png"><link rel="apple-touch-icon" href="${u}app/icons/rosie-180.png"><link rel="stylesheet" href="${u}app/app.css"><script src="${u}app/app.js"></script>`;
  let t = texts[p].replace(/\s*<link rel="preconnect"[^>]*>/g, '').replace(/(<title>[^<]*<\/title>)/, (m) => m + head);
  if (!t.includes('app/app.js')) throw new Error(`${p} has no title to put the app script after`);
  // the dashboards say what a page may load; an app description has to be on that list
  t = t.replace(/(http-equiv="Content-Security-Policy" content="default-src 'none';)/, "$1 manifest-src 'self'; worker-src 'self'; font-src 'self';");
  // (the games' own cloud save is switched off and builds its address with a variable, so it isn't matched here)
  const left = /https:\/\/(fonts\.googleapis\.com\/css|www\.gstatic\.com\/firebasejs\/\d).{0,80}/.exec(t);
  if (left) throw new Error(`${p} still loads something from outside: ${left[0]}`);
  await put(p, t);
}

// 4. the list
const list = {};
for (const f of await files()) if (!['sw.js', 'version.json', 'home/jobs.js'].includes(f) && !f.endsWith('google-config.json')) list[f] = hash(await readFile(path.join(DIST, f)));
const stamp = JSON.parse(await readFile(path.join(DIST, 'version.json'), 'utf8')).build;
const sw = (await readFile(path.join(HERE, 'sw.js'), 'utf8')).replace('__BUILD__', () => `${stamp} ${hash(JSON.stringify(list), 6)}`).replace('__FILES__', () => JSON.stringify(list));
await put('sw.js', sw);
let size = 0;
for (const f of Object.keys(list)) size += (await readFile(path.join(DIST, f))).length;
console.log(`App ready: ${Object.keys(list).length} files, ${(size / 1e6).toFixed(1)} MB kept on the phone, build ${stamp}`);
