/**
 * Keeps the whole app on the device: every page, game, picture, sound and font, so it opens with no connection.
 * app/build.mjs fills in the two lines below. A new build is a new file here, which is how phones notice an update:
 * the browser downloads only what changed, in the background, and the page switches over when nothing is being played (app/app.js).
 */
const BUILD = '__BUILD__';
const FILES = __FILES__; // path -> fingerprint of the file

const MINE = 'game-house-';
const CACHE = MINE + BUILD;
const at = (path) => new URL(path, self.registration.scope).href;
const LIST = at('__files');

async function fingerprint(buffer) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return Array.from(h.subarray(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** All or nothing: if one file is missing or from another version, this throws, the old copy stays, and the browser tries again later. */
async function fill() {
  const cache = await caches.open(CACHE);
  const old = [];
  for (const name of (await caches.keys()).filter((k) => k.startsWith(MINE) && k !== CACHE)) {
    const c = await caches.open(name), list = await c.match(LIST);
    if (list) old.push([c, await list.json()]);
  }
  const todo = Object.entries(FILES);
  const worker = async () => {
    for (let next = todo.pop(); next; next = todo.pop()) {
      const [path, hash] = next, url = at(path);
      const same = old.find(([, list]) => list[path] === hash);
      const kept = same && (await same[0].match(url));
      if (kept) { await cache.put(url, kept); continue; }
      const r = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      const body = await r.arrayBuffer();
      if ((await fingerprint(body)) !== hash) throw new Error(`${path} is from another version`);
      await cache.put(url, new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') ?? 'application/octet-stream' } }));
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  await cache.put(LIST, new Response(JSON.stringify(FILES), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(MINE) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (e.data === 'go') self.skipWaiting();
  if (e.data === 'build') e.ports[0]?.postMessage(BUILD);
});
// Android lets an installed app look for a new version now and then, even while it is closed.
self.addEventListener('periodicsync', (e) => { if (e.tag === 'update') e.waitUntil(self.registration.update()); });

/** The kept file for an address, or null when it isn't one of ours. */
function fileFor(url) {
  const root = new URL(self.registration.scope);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return null;
  let path = decodeURIComponent(url.pathname.slice(root.pathname.length));
  if (path === '' || path.endsWith('/')) path += 'index.html';
  if (Object.hasOwn(FILES, path)) return path;
  return Object.hasOwn(FILES, path + '/index.html') ? path + '/index.html' : null;
}

/** Sound and film players ask for a file in pieces. */
async function piece(r, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range), all = await r.arrayBuffer(), size = all.byteLength;
  let from = m?.[1] ? Number(m[1]) : m?.[2] ? Math.max(0, size - Number(m[2])) : 0;
  const to = m?.[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  if (!m || from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(all.slice(from, to + 1), { status: 206, headers: { 'Content-Type': r.headers.get('Content-Type') ?? '', 'Content-Range': `bytes ${from}-${to}/${size}`, 'Content-Length': String(to - from + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url), path = fileFor(url);
  // Anything else goes to the network untouched: Google, the lists, the game server, and Firebase's own /__/ pages.
  if (!path) return;
  e.respondWith((async () => {
    const kept = await (await caches.open(CACHE)).match(at(path));
    if (!kept) return fetch(e.request);
    // /home without the slash would break the page's own links
    if (e.request.mode === 'navigate' && path.endsWith('index.html') && !url.pathname.endsWith('/') && !url.pathname.endsWith('.html')) return Response.redirect(url.pathname + '/' + url.search, 302);
    const range = e.request.headers.get('Range');
    return range ? piece(kept, range) : kept;
  })());
});

// ---------------------------------------------------------------- alerts

self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* a bare nudge */ }
  e.waitUntil(self.registration.showNotification(String(n.title ?? "Rosie's Game House"), {
    body: String(n.body ?? ''), dir: 'auto', tag: String(n.tag ?? 'game-house'), renotify: true,
    icon: at(String(n.tag).startsWith('heart') ? 'app/icons/heart.png' : 'app/icons/rosie-192.png'), badge: at('app/icons/badge.png'), data: { page: String(n.page ?? '') },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // only ever a page of this app
  const to = new URL(String(e.notification.data?.page ?? ''), self.registration.scope);
  const url = to.href.startsWith(self.registration.scope) ? to.href : self.registration.scope;
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const here = open.find((c) => c.url === url) ?? open.find((c) => c.visibilityState === 'visible') ?? open[0];
    if (!here) return self.clients.openWindow(url);
    await here.focus().catch(() => {});
    if (here.url !== url) await here.navigate(url).catch(() => self.clients.openWindow(url));
  })());
});
