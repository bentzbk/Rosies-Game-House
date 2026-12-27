/**
 * The part that makes the site an app. It is added to every page by app/build.mjs, and does five things:
 * keeps the offline copy going (sw.js), moves to a new version by itself, offers to install, turns alerts on and off, and draws the way back to the house.
 * Pages reach it as window.GameHouse; without it they are ordinary web pages.
 */
(() => {
  const root = new URL('../', document.currentScript.src);
  const here = location.href.slice(root.href.length).split(/[?#]/)[0];
  const onGames = here === '' || here === 'index.html';
  const behind = new URLSearchParams(location.search).has('behind'); // opened out of sight, only to refresh the lists
  const mem = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* no storage */ } } };
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const test = /^home-dashboard-bs--/.test(location.hostname); // a copy at a test address, never the real site
  const changed = () => window.dispatchEvent(new Event('gamehouse'));

  // ---------------------------------------------------------------- a line at the bottom of the screen

  let bar = null, timer;
  function say(text, { button, tap, close, ms } = {}) {
    if (behind || !document.body) return;
    bar?.remove(); clearTimeout(timer);
    bar = document.createElement('div');
    bar.className = onGames ? 'gh-bar gh-top' : 'gh-bar'; bar.setAttribute('role', 'status');
    const p = document.createElement('span'); p.textContent = text; bar.append(p);
    const add = (label, f, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', () => { bar?.remove(); bar = null; f?.(); }); bar.append(b); };
    if (button) add(button, tap, 'gh-main');
    if (close) add('Not now', close);
    document.body.append(bar);
    if (ms) timer = setTimeout(() => { bar?.remove(); bar = null; }, ms);
  }

  // ---------------------------------------------------------------- getting around

  /** The entry for a page this visit has already been to, so going there steps back instead of piling up. */
  const bare = (u) => u.replace(/#\/?$/, '');
  function goTo(to) {
    const url = new URL(to, root).href, nav = window.navigation, at = nav?.currentEntry?.index ?? -1;
    if (bare(url) === bare(location.href)) return;
    const been = at > 0 && nav.entries().slice(0, at).reverse().find((e) => e.url && bare(e.url) === bare(url));
    if (been) nav.traverseTo(been.key); else location.href = url;
  }
  const ICONS = {
    house: '<path d="M3 11 12 3l9 8"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    lists: '<path d="m4 6 1.5 1.5L8 5"/><path d="m4 12.5 1.5 1.5L8 11.5"/><path d="M11.5 6.5H20M11.5 13H20M11.5 19.5H20"/><circle cx="6" cy="19.5" r="1"/>',
    trips: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M8 7v13M16 7v13"/>',
  };
  const PLACES = [['house', 'House', './'], ['phone', 'Phone', 'home/'], ['lists', 'Lists', 'home/#lists'], ['trips', 'Trips', 'home/#trips']];
  let places = null;
  /** The bar at the bottom of every page but the house itself and a running game: the first button always leads to the house. */
  function showPlaces() {
    if (behind || !document.body || /[?&]kids=1/.test(location.search)) return;
    if (!places) { places = document.createElement('nav'); places.className = `gh-nav${onGames ? ' gh-games' : ''}`; places.setAttribute('aria-label', 'House and phone'); document.body.append(places); document.documentElement.classList.toggle('gh-with-nav', !onGames); }
    const mine = mem.get('gh-home') === 'in', h = location.hash;
    const now = here !== 'home/' && here !== 'home/index.html' ? '' : /^#lists/.test(h) ? 'lists' : /^#trips/.test(h) ? 'trips' : 'phone';
    places.replaceChildren(...PLACES.filter(([id]) => id === 'house' || mine).map(([id, label, to]) => {
      const a = document.createElement('a'); a.href = new URL(to, root).href; a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg><span>${label}</span>`;
      if (id === now) a.setAttribute('aria-current', 'page');
      a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); goTo(to); });
      return a;
    }));
  }
  addEventListener('hashchange', showPlaces); addEventListener('storage', showPlaces); addEventListener('gamehouse', showPlaces);

  /**
   * Opened straight onto a deep page (an alert, an invite, an icon on the home screen), the app has nothing behind it, so the phone's
   * back button would close it. At the first touch the pages above are put behind this one. (Browsers ignore pages added without a touch.)
   */
  function pagesBehind() {
    if (!installed || behind || history.length > 1) return;
    const above = onGames ? (/^#\/(play|online|t|players|room|settings)\b/.test(location.hash) ? ['./'] : []) : here === 'home/' && location.hash.length < 2 ? ['./'] : ['./', 'home/'];
    const path = location.pathname;
    addEventListener('popstate', () => { if (location.pathname !== path) location.reload(); }); // that page isn't loaded yet
    const put = () => {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      for (const e of ['pointerup', 'keydown']) removeEventListener(e, put, true);
      if (history.length > 1 || !above.length) return;
      const now = location.href, state = history.state;
      above.forEach((p, i) => history[i ? 'pushState' : 'replaceState'](null, '', new URL(p, root)));
      history.pushState(state, '', now);
    };
    for (const e of ['pointerup', 'keydown']) addEventListener(e, put, true);
  }

  // ---------------------------------------------------------------- new versions

  /** True when nothing would be lost by loading the page again: the house map, or a dashboard where nobody is typing. */
  function calm() {
    if (behind) return false;
    if (onGames) return /^(#\/?|#\/room\/[^/]*)?$/.test(location.hash);
    const a = document.activeElement;
    return document.hidden || (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && ![...document.querySelectorAll('input[type=text],textarea')].some((x) => x.value !== x.defaultValue));
  }
  let reg = null, build = '', waiting = null, turnedOver = false;
  function settle() {
    if (!calm()) return;
    if (turnedOver) { turnedOver = false; mem.set('gh-updated', '1'); location.reload(); }
    else if (waiting) { const w = waiting; waiting = null; w.postMessage('go'); }
  }
  function watch(w) {
    if (!w) return;
    const see = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { waiting = w; settle(); } if (w.state === 'installed' || w.state === 'activated') changed(); };
    w.addEventListener('statechange', see); see();
  }
  const look = () => { if (reg && navigator.onLine) reg.update().catch(() => {}); };

  if ('serviceWorker' in navigator) {
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { turnedOver = true; settle(); } had = true; ask(); });
    const ask = () => { const c = navigator.serviceWorker.controller; if (!c) return; const ch = new MessageChannel(); ch.port1.onmessage = (e) => { build = String(e.data); changed(); }; c.postMessage('build', [ch.port2]); };
    ask();
    navigator.serviceWorker.register(new URL('sw.js', root), { scope: root.pathname, updateViaCache: 'none' }).then((r) => {
      reg = r;
      watch(r.waiting); watch(r.installing);
      r.addEventListener('updatefound', () => watch(r.installing));
      look();
      setInterval(look, 30 * 60_000);
      if (installed) { navigator.storage?.persist?.().catch(() => {}); r.periodicSync?.register('update', { minInterval: 12 * 3_600_000 }).catch(() => {}); }
      changed();
    }).catch(() => {});
    for (const e of ['hashchange', 'focusout', 'visibilitychange']) (e === 'visibilitychange' ? document : window).addEventListener(e, () => { if (e === 'visibilitychange' && !document.hidden) look(); setTimeout(settle, 50); });
  }

  // ---------------------------------------------------------------- installing

  let offer = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); offer = e; changed();
    if (onGames && calm() && !/[?&]kids=/.test(location.search) && !mem.get('gh-no-install')) say('Keep the games and lists on this device, also offline.', { button: 'Install', tap: install, close: () => mem.set('gh-no-install', '1') });
  });
  window.addEventListener('appinstalled', () => { offer = null; changed(); });
  async function install() { const o = offer; offer = null; if (o) { await o.prompt(); await o.userChoice.catch(() => {}); } changed(); }

  // ---------------------------------------------------------------- alerts

  // The game server sends them. Who is asking: a player's own sign-in, or the home lists' sign-in.
  const SERVER = '__SERVER__';
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const canAlert = () => !!reg && 'PushManager' in window && 'Notification' in window;
  const tell = async (path, token, body) => {
    const r = await fetch(`${SERVER}/api/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${await token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(20_000) });
    const a = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(a.error || "Alerts couldn't be changed. Try again."), { status: r.status });
    return a;
  };
  // One switch for this device, and a choice of what it is for. A player's sign-in carries all of it, because Ben or Shay may be signed in on a phone
  // for the games only and still wants hearts there; the server sends the lists' kinds to nobody else. The household's sign-in carries its own two.
  const HALF = { player: ['turns', 'live', 'shopping', 'hearts'], home: ['shopping', 'hearts'] };
  function choice() {
    let c = null;
    try { c = JSON.parse(mem.get('gh-alerts')); } catch { /* none yet */ }
    if (c?.kinds && c.v === 2) return c;
    // Before there was one switch, the games and the lists had one each. Whoever had either on has alerts on, for everything:
    // the first version of the one switch left the other half off without saying so, and hearts never arrived.
    const k = c?.kinds, pair = (a, b) => (k && (k[a] || k[b]) ? { [a]: !!k[a], [b]: !!k[b] } : { [a]: true, [b]: true });
    return { v: 2, on: k ? !!c.on : !!(mem.get('gh-alerts-turns') || mem.get('gh-alerts-home')), kinds: { ...pair('turns', 'live'), ...pair('shopping', 'hearts') } };
  }
  const wanted = (half, c) => (c.on ? HALF[half].filter((k) => c.kinds[k]) : []);
  /** Tells the server what this device wants, unless it knows. */
  async function register(half, token, c, sub) {
    const kinds = wanted(half, c), note = kinds.length && sub ? `${sub.endpoint} ${kinds}` : null;
    if (!token || mem.get(`gh-told-${half}`) === note && (note || !mem.get(half === 'home' ? 'gh-alerts-home' : 'gh-alerts-turns'))) return;
    if (sub) await tell(half === 'home' ? 'home/alerts' : 'alerts', typeof token === 'function' ? token() : token, { sub: sub.toJSON(), ...(kinds.length ? { kinds } : { off: true }) });
    mem.set(`gh-told-${half}`, note);
  }
  const alerts = {
    /** 'on' and 'off', 'blocked' in the phone's settings, 'install' when an iPhone needs the app first, 'no' when this browser can't. */
    state() {
      if (test) return 'no'; // the game server doesn't know the test address
      if (apple && !installed) return 'install';
      if (!canAlert()) return 'no';
      if (Notification.permission === 'denied') return 'blocked';
      return Notification.permission === 'granted' && choice().on ? 'on' : 'off';
    },
    /** What is chosen, whether or not the switch is on: { turns, live, shopping, hearts }. */
    get kinds() { return { ...choice().kinds }; },
    wants: (kind) => alerts.state() === 'on' && !!choice().kinds[kind],
    /** Changes the switch or a choice. `who` has a sign-in for each half that is signed in: { player, home }. */
    async set({ on, kinds }, who) {
      const old = choice(), c = { v: 2, on: on ?? old.on, kinds: { ...old.kinds, ...kinds } };
      let sub;
      if (c.on) {
        // first, because phones only show the question straight after a tap
        const yes = await Notification.requestPermission();
        if (yes !== 'granted') { changed(); throw new Error('Alerts are blocked for this app. Allow notifications for it in your phone settings.'); }
        sub = await subscribe();
      } else sub = await reg?.pushManager.getSubscription();
      for (const half of ['player', 'home']) await register(half, who[half], c, sub);
      mem.set('gh-alerts', JSON.stringify(c)); mem.set('gh-alerts-turns', null); mem.set('gh-alerts-home', null);
      // shows at once that this phone lets them through
      if (c.on && !old.on) reg.showNotification('Alerts are on', { body: 'This is what they look like.', tag: 'alerts', icon: new URL('app/icons/rosie-192.png', root).href, badge: new URL('app/icons/badge.png', root).href }).catch(() => {});
      changed();
    },
    /** Signing out: this device hears nothing more for that half. The choice stays for the next sign-in. */
    async forget(half, token) {
      const sub = await reg?.pushManager.getSubscription();
      if (sub && (mem.get(`gh-told-${half}`) || mem.get(half === 'home' ? 'gh-alerts-home' : 'gh-alerts-turns'))) await tell(half === 'home' ? 'home/alerts' : 'alerts', token, { sub: sub.toJSON(), off: true });
      mem.set(`gh-told-${half}`, null);
    },
    /** Called when a signed-in page opens: someone has just signed in, or the phone has given the app a new address for alerts, as they now and then do. */
    async mend(half, token) {
      if (alerts.state() !== 'on' || !navigator.onLine || !wanted(half, choice()).length) return;
      try { const c = choice(); await register(half, token, c, await subscribe()); mem.set('gh-alerts', JSON.stringify(c)); mem.set(half === 'home' ? 'gh-alerts-home' : 'gh-alerts-turns', null); } catch { /* next time */ }
    },
    /** Tells the others in the house what was added to the shopping list. */
    added: (items, token) => tell('home/added', token, { items }),
  };
  async function subscribe() {
    const { key } = await (await fetch(`${SERVER}/api/alerts`)).json().catch(() => ({}));
    if (!key) throw new Error("Alerts aren't switched on yet.");
    let sub = await reg.pushManager.getSubscription();
    if (sub && !same(sub.options.applicationServerKey, bytes(key))) { await sub.unsubscribe(); sub = null; }
    return sub ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  }
  /** Signed in to the home lists: the same Google account is then signed in for the games too. */
  async function join(token) {
    if (test || behind && !navigator.onLine || mem.get('rg-player')) return;
    try { const r = await tell('home/player', token, {}); if (r.token && !mem.get('rg-player')) { mem.set('rg-player', JSON.stringify(r)); changed(); } } catch { /* the games still have their own sign-in */ }
  }
  const same = (a, b) => { const x = new Uint8Array(a ?? 0); return x.length === b.length && x.every((v, i) => v === b[i]); };

  // ---------------------------------------------------------------- hearts

  // A heart is written down here before it is sent and crossed out once the server has it, so a bad connection neither loses nor doubles it.
  const QUEUE = 'gh-hearts';
  const queue = () => { try { const q = JSON.parse(mem.get(QUEUE) ?? '[]'); return Array.isArray(q) ? q : []; } catch { return []; } };
  const keepQueue = (q) => mem.set(QUEUE, q.length ? JSON.stringify(q) : null);
  let going = null;
  const hearts = {
    get waiting() { return queue().length; },
    /** Writes a heart down. A second tap within two seconds is the same heart. */
    add() {
      const now = Date.now(), since = now - Number(mem.get('gh-heart-at') ?? 0);
      if (since >= 0 && since < 2000) return false;
      mem.set('gh-heart-at', String(now));
      keepQueue([...queue(), Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')].slice(-50));
      return true;
    },
    /** Sends what is written down, or only asks how things stand. `token` is a function. Answers with what to tell the person. */
    go(token) {
      going ??= (async () => {
        let a = null, sent = 0;
        try {
          if (!navigator.onLine) throw new Error('offline');
          // the second round is for a heart tapped while the first was only asking
          for (let id = queue()[0]; id || !a; id = queue()[0]) {
            if (!id) { a = await tell('home/heart', token(), {}); continue; }
            const drop = () => keepQueue(queue().filter((x) => x !== id));
            try { a = await tell('home/heart', token(), { id }); } catch (e) { if (e.status === 403 || e.status === 429) { drop(); return { bad: true, text: e.message }; } throw e; }
            drop(); sent++;
          }
        } catch (e) { return { bad: true, text: !queue().length ? '' : e.status === 401 ? 'Open the phone and sign in once. Your heart goes out then.' : 'No connection right now. Your heart is safe on this phone and goes out the next time the app is open with a connection.' }; }
        const them = a.to || 'The other one', it = sent > 1 ? `${sent} hearts` : 'Your heart', is = sent > 1 ? 'are' : 'is';
        return { ...a, sent, bad: false, text: !sent ? '' : a.told ? `${it} ${is} on the way${a.to ? ` to ${a.to}` : ''}.`
          : a.on ? `${them}'s phone didn't take the alert. ${it} ${is} in the app, to see when it's next opened.`
          : `${them} has no phone with alerts on. ${it} ${is} waiting, and will be there when they open the app or turn on alerts in its Settings.` };
      })().finally(() => { going = null; });
      return going;
    },
  };
  // Opened from a heart's alert, or from the heart icon on the home screen: that tap was the heart. The address loses its ?send at once, so going back or reopening the app doesn't send another.
  if (here === 'home/' && !behind && !test && new URLSearchParams(location.search).has('send')) { hearts.add(); history.replaceState(null, '', location.pathname); }

  // ---------------------------------------------------------------- lights, vacuum and so on

  /** How the house is, after doing what `body` asks for, if anything. The page draws it (home/2-index.html), the server knows it (server/src/devices.ts). */
  const devices = (token, body = {}) => tell('home/devices', token, body);

  // ---------------------------------------------------------------- the home lists, fetched while you are on the games

  const FRESH = 10 * 60_000;
  function fetchLists() {
    if (!onGames || behind || !navigator.onLine || mem.get('gh-home') !== 'in' || Date.now() - Number(mem.get('gh-home-at') ?? 0) < FRESH || document.querySelector('iframe[data-gh]')) return;
    const f = document.createElement('iframe');
    f.dataset.gh = ''; f.hidden = true; f.title = 'Refreshing the home lists'; f.src = new URL('home/?behind', root).href;
    document.body.append(f);
    const done = () => f.remove();
    window.addEventListener('message', (e) => { if (e.origin === location.origin && e.source === f.contentWindow && e.data === 'gh-lists-kept') setTimeout(done, 1500); });
    setTimeout(done, 40_000);
  }

  function start() {
    if (behind) return;
    showPlaces(); pagesBehind();
    if (mem.get('gh-updated')) { mem.set('gh-updated', null); say('Updated to the newest version.', { ms: 4000 }); }
    else if (!navigator.onLine) say(hearts.waiting && !onGames ? "You're offline. Your heart is safe on this phone and goes out when there's a connection." : onGames ? "You're offline. The games still work, except playing a friend online." : "You're offline. This is the last copy on this device.", { ms: 5000 });
    window.addEventListener('offline', () => { if (calm()) say("You're offline. The last copy on this device still works.", { ms: 5000 }); });
    window.addEventListener('online', () => { look(); setTimeout(fetchLists, 2000); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(fetchLists, 2000); });
    setTimeout(fetchLists, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /** "Dec 26, 20:41", or how fresh it is when that is easier. */
  function ago(ms) {
    if (!ms) return 'never';
    const m = Math.round((Date.now() - ms) / 60_000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const d = new Date(ms), time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? `today at ${time}` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${time}`;
  }

  window.GameHouse = {
    installed, apple, behind, test, alerts, hearts: test ? null : hearts, devices: test ? null : devices, install, ago, look, say, goTo, join,
    get canInstall() { return !!offer; },
    get build() { return build; },
    get kept() { return !!navigator.serviceWorker?.controller; },
  };
  changed();
})();
