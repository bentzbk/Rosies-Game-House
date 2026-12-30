// Temporary: plays the built game in real Chrome at phone size. Removed before merging.
import { spawn } from 'node:child_process'; import { createServer } from 'node:http'; import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'; import path from 'node:path';
import { LEVELS } from '../src/games/turtle-crossing/levels'; import { paddle, solve, start } from '../src/games/turtle-crossing/logic';
const OUT = 'shots', DIST = 'dist'; mkdirSync(OUT, { recursive: true });
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', mp3: 'audio/mpeg', woff2: 'font/woff2' };
createServer((q, r) => { let p = path.join(DIST, decodeURIComponent(new URL(q.url!, 'http://x').pathname)); if (existsSync(p) && statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!existsSync(p)) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', TYPES[p.split('.').pop()!] ?? 'application/octet-stream'); r.end(readFileSync(p)); }).listen(4173);
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=9333', '--user-data-dir=/tmp/tc-chrome', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms: number) => new Promise((f) => setTimeout(f, ms));
let bad = 0; const ok = (v: unknown, w: string) => { if (!v) { bad++; console.log('FAILED', w); } else console.log('passed', w); };
let tab: any; for (let i = 0; i < 60 && !tab; i++) { await sleep(300); try { tab = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x: any) => x.type === 'page'); } catch {} }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((f) => (ws.onopen = f as any));
let id = 0; const wait = new Map<number, (v: any) => void>(), errors: string[] = [];
ws.onmessage = (m) => { const d = JSON.parse(String(m.data)); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a: any) => a.value ?? a.description).join(' ')); };
const cdp = (method: string, params = {}) => new Promise<any>((f) => { const n = ++id; wait.set(n, (d) => { if (d.error) console.log('cdp', method, d.error.message); f(d.result); }); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e: string) => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(e.slice(0, 200) + ' ' + JSON.stringify(r.exceptionDetails.exception?.description)); return r.result.value; };
const shot = async (n: string) => { if (!KEEP.test(n)) return; const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 62 }); const d: string = r.data; for (let i = 0; i * 3000 < d.length; i++) console.log(`IMG ${n} ${i} ${d.slice(i * 3000, (i + 1) * 3000)}`); };
const size = async (w: number, h: number, touch = true) => { await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1.5, mobile: touch }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: touch }); };
const open = async (u: string) => { await cdp('Page.navigate', { url: 'about:blank' }); await sleep(100); await cdp('Page.navigate', { url: 'http://localhost:4173/' + u }); await sleep(1800); };
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
let worst = { part: 1, who: '' };
/** Where a finger can really reach a button: the free point nearest its middle. */
const tap = async (sel: string, n = 0) => {
  const p = await js(`(()=>{const b=document.querySelectorAll(${JSON.stringify(sel)})[${n}];if(!b)return null;const r=b.getBoundingClientRect();let best=null,free=0,all=0;for(let i=1;i<10;i++)for(let j=1;j<10;j++){all++;const x=r.x+r.width*i/10,y=r.y+r.height*j/10,e=document.elementFromPoint(x,y);if(e&&(e===b||b.contains(e))){free++;const d=Math.hypot(i-5,j-5);if(!best||d<best.d)best={x,y,d}}}return best&&{...best,free:free/all,w:r.width,h:r.height}})()`);
  if (!p) { ok(false, `can reach ${sel} ${n}`); return; }
  if (sel.includes('tc-who') && p.free < worst.part) worst = { part: p.free, who: `${sel} ${n} ${Math.round(p.w)}x${Math.round(p.h)}` };
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(60);
};
const text = (sel: string) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);
const phase = () => js(`document.querySelector('.tc-panel').dataset.phase`);
const idle = async () => { for (let i = 0; i < 60; i++) { if ((await phase()) !== 'paddle') return; await sleep(80); } };
const fits = async (w: string) => { const r = await js(`(()=>{const o=[];for(const e of document.querySelectorAll('.g-turtle-crossing .tc-btn,.g-turtle-crossing .tc-sign,.g-turtle-crossing .tc-say,.g-turtle-crossing .tc-card,.g-turtle-crossing .tc-panel')){if(e.scrollWidth>e.clientWidth+2||e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1)o.push(e.className+':'+e.textContent.slice(0,40))}const p=document.querySelector('.tc-panel').getBoundingClientRect();if(p.bottom>innerHeight+1)o.push('panel below the screen');return o})()`); ok(r.length === 0, `${w}: everything fits ${r.join(' | ')}`); };
const KEEP = new RegExp(readFileSync('.tc-tmp/keep.txt', 'utf8').trim());
const RIGHT = 'button.tc-btn.go';
const only = process.argv[2] ?? 'all';

async function game(lang: 'en' | 'he', w: number, h: number, levels: number[], tag: string) {
  await size(w, h); await open(lang === 'he' ? '?kids=1#/play/turtle-crossing' : '#/play/turtle-crossing'); await js('localStorage.clear()'); await open(lang === 'he' ? '?kids=1&a=1#/play/turtle-crossing' : '?a=1#/play/turtle-crossing');
  await js('document.fonts.ready.then(()=>1)'); await shot(`${tag}-menu`); await fits(`${tag} menu`);
  ok((await js(`getComputedStyle(document.querySelector('.g-turtle-crossing')).direction`)) === (lang === 'he' ? 'rtl' : 'ltr'), `${tag}: direction`);
  await tap('.tc-card .tc-btn.go'); await sleep(200);
  for (const n of levels) {
    const lv = LEVELS[n]; ok((await text('.tc-over h2')).length > 0, `${tag} level ${n + 1}: the card with what is new`); await shot(`${tag}-tip-${n + 1}`); await fits(`${tag} tip ${n + 1}`);
    await tap('.tc-over .tc-btn.go'); await sleep(500); await shot(`${tag}-level-${n + 1}`); await fits(`${tag} level ${n + 1}`);
    if (n < 2) { // a mishap first
      await tap('[data-go="far"]'); await sleep(1500); await shot(`${tag}-oops-${n + 1}`); await sleep(1900); ok((await phase()) === 'lost', `${tag}: a mishap`); await shot(`${tag}-lost-${n + 1}`); await fits(`${tag} lost`); await tap(RIGHT); await sleep(400); ok((await phase()) === 'idle', `${tag}: taken back`);
    }
    if (n === 7) { await tap('.tc-btn.small', 1); await sleep(300); await shot(`${tag}-hint`); await tap('.tc-btn.small', 2); }
    let s = start(lv); const way = solve(lv, s)!;
    for (const [k, m] of way.entries()) {
      for (const i of m.load) await tap('.tc-who', i);
      if (k === 1 && n === 1) { await tap('.tc-who', 0); await shot(`${tag}-otherside`); }
      await sleep(380); if (k === Math.floor(way.length / 2)) await shot(`${tag}-mid-${n + 1}`);
      await tap(`[data-go="${m.to}"]`); if (k === 2) { await sleep(500); await shot(`${tag}-paddling-${n + 1}`); } await idle(); s = paddle(lv, s, m).state;
      if (n === 1 && k === 2) { // leave in the middle and come back
        await sleep(200); await open(lang === 'he' ? '?kids=1&b=2#/play/turtle-crossing' : '?b=2#/play/turtle-crossing'); await shot(`${tag}-resume`); await tap('.tc-card .tc-btn.go'); await sleep(200); ok((await js(`document.querySelector('[data-trips]').dataset.trips`)) === '3', `${tag}: picked up where it was left`);
      }
      const at = await js(`[...document.querySelectorAll('.tc-who')].map(b=>b.dataset.at).join()`); if (at !== s.at.join()) { ok(false, `${tag} level ${n + 1} trip ${k + 1}: ${at} instead of ${s.at.join()}`); return; }
    }
    ok((await phase()) === 'won', `${tag} level ${n + 1}: won in ${way.length}`); await sleep(700); await shot(`${tag}-won-${n + 1}`); await fits(`${tag} won ${n + 1}`);
    if (n < 11) await tap(RIGHT); await sleep(250);
  }
  const stars = await js(`localStorage.getItem('rgh:turtle-crossing:stars')`); ok(JSON.parse(stars).filter((x: number) => x === 3).length === levels.length, `${tag}: stars saved ${stars}`);
}
if (only === 'en' || only === 'all') {
  await size(390, 760); await open('#/room/yard'); await js('localStorage.clear()'); await open('?m=1#/room/yard'); await shot('en-map'); ok(/POOL CROSSING/.test(await js('document.body.innerText')), 'on the yard list');
  await game('en', 390, 760, LEVELS.map((_, i) => i), 'en');
  await tap('.tc-btn.small', 1); await sleep(300); await shot('en-menu-done'); await fits('en menu done');
  await js(`document.querySelector('.tc-round').click()`); await sleep(100); ok((await js(`localStorage.getItem('rgh:turtle-crossing:muted')`)) === 'true', 'mute is kept');
  await js(`document.querySelector('.tc-top button').click()`); await sleep(500); ok((await js('location.hash')) === '#/room/yard', 'back to the map');
}
if (only === 'he' || only === 'all') { await size(390, 760); await open('?kids=1#/room/yard'); await shot('he-map'); await game('he', 390, 760, LEVELS.map((_, i) => i), 'he'); }
if (only === 'sizes' || only === 'all') { await game('en', 360, 640, [0, 1], 'small'); await game('he', 320, 568, [0], 'tiny'); await game('en', 844, 390, [0, 1], 'side'); await game('he', 844, 390, [0], 'side-he'); await game('en', 1280, 800, [0], 'desk');
  // the biggest level on small screens
  for (const [w, h, tag] of [[360, 640, 'small'], [844, 390, 'side']] as const) { await size(w, h); await open('#/play/turtle-crossing'); await js(`localStorage.setItem('rgh:turtle-crossing:stars','[3,3,3,3,3,3,3,3,3,3,3]');localStorage.removeItem('rgh:turtle-crossing:tips')`); await open('?c=3#/play/turtle-crossing'); await tap('.tc-card .tc-btn.go'); await sleep(200); await shot(`${tag}-tip-12`); await tap('.tc-over .tc-btn.go'); await sleep(500); await shot(`${tag}-level-12`); await fits(`${tag} level 12`); for (let i = 0; i < 7; i++) { await tap('.tc-who', i); ok((await js(`document.querySelectorAll('.tc-who')[${i}].getAttribute('aria-pressed')`)) === 'true', `${tag} level 12: ${i} boards`); } }
}
console.log('least of anyone that a finger can reach:', JSON.stringify(worst)); ok(worst.part > 0.3, 'everyone can be reached');
ok(errors.length === 0, `no errors on the page ${errors.slice(0, 5).join(' || ')}`);
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); ws.close(); chrome.kill(); process.exit(bad ? 1 : 0);
