/**
 * The part that makes the site an app. It is added to every page by app/build.mjs, and does four things:
 * keeps the offline copy going (sw.js), moves to a new version by itself, offers to install, and turns alerts on and off.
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
  const alerts = {
    /** 'on' and 'off', 'blocked' in the phone's settings, 'install' when an iPhone needs the app first, 'no' when this browser can't. */
    state(kind) {
      if (test) return 'no'; // the game server doesn't know the test address
      if (apple && !installed) return 'install';
      if (!canAlert()) return 'no';
      if (Notification.permission === 'denied') return 'blocked';
      return Notification.permission === 'granted' && mem.get(`gh-alerts-${kind}`) ? 'on' : 'off';
    },
    async on(kind, token) {
      // first, because phones only show the question straight after a tap
      const yes = await Notification.requestPermission();
      if (yes !== 'granted') { changed(); throw new Error('Alerts are blocked for this app. Allow notifications for it in your phone settings.'); }
      const { key } = await (await fetch(`${SERVER}/api/alerts`)).json().catch(() => ({}));
      if (!key) throw new Error("Alerts aren't switched on yet.");
      let sub = await reg.pushManager.getSubscription();
      if (sub && !same(sub.options.applicationServerKey, bytes(key))) { await sub.unsubscribe(); sub = null; }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      await tell(kind === 'home' ? 'home/alerts' : 'alerts', token, { sub: sub.toJSON() });
      // shows at once that this phone lets them through
      if (!mem.get(`gh-alerts-${kind}`)) reg.showNotification('Alerts are on', { body: kind === 'home' ? "You'll hear about new shopping items." : "You'll hear when it's your turn.", tag: 'alerts', icon: new URL('app/icons/192.png', root).href, badge: new URL('app/icons/badge.png', root).href }).catch(() => {});
      mem.set(`gh-alerts-${kind}`, sub.endpoint); changed();
    },
    async off(kind, token) {
      const sub = await reg?.pushManager.getSubscription();
      if (sub) await tell(kind === 'home' ? 'home/alerts' : 'alerts', token, { sub: sub.toJSON(), off: true });
      mem.set(`gh-alerts-${kind}`, null); changed();
    },
    /** Phones now and then give an app a new address for alerts. Called when a signed-in page opens. */
    async mend(kind, token) {
      if (alerts.state(kind) !== 'on' || !navigator.onLine) return;
      const sub = await reg.pushManager.getSubscription();
      if (!sub || sub.endpoint !== mem.get(`gh-alerts-${kind}`)) await alerts.on(kind, token).catch(() => {});
    },
    /** Tells the others in the house what was added to the shopping list. */
    added: (items, token) => tell('home/added', token, { items }),
  };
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
        } catch { return { bad: true, text: queue().length ? 'No connection right now. Your heart is safe on this phone and goes out the next time the app is open with a connection.' : '' }; }
        const them = a.to || 'The other one', it = sent > 1 ? `${sent} hearts` : 'Your heart', is = sent > 1 ? 'are' : 'is';
        return { ...a, sent, bad: false, text: !sent ? '' : a.told ? `${it} ${is} on the way${a.to ? ` to ${a.to}` : ''}.`
          : a.on ? `${them}'s phone didn't take the alert. ${it} ${is} in the app, to see when it's next opened.`
          : `${them} hasn't switched alerts on yet. ${it} ${is} saved and will go to their phone as soon as they do.` };
      })().finally(() => { going = null; });
      return going;
    },
  };
  /** The heart widget app: `{ challenge }` gets it a one-time code, `{}` counts the linked phones, `{ off: true }` cancels them. */
  hearts.widget = (token, body) => tell('home/widget', token(), body);
  // Opened from the heart icon on the home screen. The address loses its ?send at once, so going back or reopening the app doesn't send another.
  if (here === 'heart/' && new URLSearchParams(location.search).has('send')) { hearts.add(); history.replaceState(null, '', location.pathname); }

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
    if (mem.get('gh-updated')) { mem.set('gh-updated', null); say('Updated to the newest version.', { ms: 4000 }); }
    else if (!navigator.onLine) say(onGames ? "You're offline. The games still work, except playing a friend online." : "You're offline. This is the last copy on this device.", { ms: 5000 });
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
    installed, apple, behind, test, alerts, hearts: test ? null : hearts, install, ago, look, say,
    get canInstall() { return !!offer; },
    get build() { return build; },
    get kept() { return !!navigator.serviceWorker?.controller; },
  };
  changed();
})();
