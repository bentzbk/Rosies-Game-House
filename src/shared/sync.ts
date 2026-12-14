/**
 * Ties the saved scores and progress (localStorage keys `rgh:*`) to the signed-in Google account.
 * Optional project configured for this build.
 * The account's copy lives in one doc in the `items` collection (`progress-<email>`).
 * Signed out, nothing changes: everything stays on the device. Never throws.
 *
 * Merge: `:hi` (high score) keys keep the larger number; any other key keeps the newer write.
 */
const V = '10.14.1';
import { firebaseConfig } from './firebaseConfig';
const PREFIX = 'rgh:';
const STAMPS = 'rgh:_stamps';

const dyn = (u: string): Promise<any> => import(/* @vite-ignore */ u);
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
const stamps = (): Record<string, number> => { try { return JSON.parse(lsGet(STAMPS) || '{}'); } catch { return {}; } };
const safe = (k: string) => k.replace(/\./g, '_');

let push: (() => void) | null = null;
let timer: number | undefined;

/** Called by storage.save: remember when a key changed and schedule an upload. */
export function touch(key: string): void {
  const s = stamps();
  s[key] = Date.now();
  lsSet(STAMPS, JSON.stringify(s));
  if (push) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => push?.(), 2000);
  }
}

function localData(): { data: Record<string, string>; st: Record<string, number> } {
  const data: Record<string, string> = {};
  const st = stamps();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX) && k !== STAMPS) { const v = lsGet(k); if (v !== null) data[k] = v; }
    }
  } catch {}
  for (const k of Object.keys(data)) if (!st[k]) st[k] = Date.now();
  return { data, st };
}

export async function startSync(): Promise<void> {
  if (!firebaseConfig) return;
  try {
    const [app, auth, fs] = await Promise.all([
      dyn(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      dyn(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      dyn(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
    ]);
    const fb = app.getApps().length ? app.getApp() : app.initializeApp(firebaseConfig);
    const a = auth.getAuth(fb);
    const db = fs.getFirestore(fb);
    auth.onAuthStateChanged(a, async (u: any) => {
      push = null;
      if (!u?.email) return;
      try {
        const ref = fs.doc(db, 'items', 'progress-' + u.email.toLowerCase().replace(/[^a-z0-9]/g, '_'));
        const snap = await fs.getDoc(ref);
        const remote = snap.exists() ? snap.data() : { data: {}, stamps: {} };
        const rd: Record<string, string> = remote.data || {};
        const rs: Record<string, number> = remote.stamps || {};
        const { data, st } = localData();
        const merged: Record<string, string> = { ...data };
        const mst: Record<string, number> = { ...st };
        for (const rk of Object.keys(rd)) {
          const key = Object.keys(data).find((x) => safe(x) === rk) ?? rk;
          const rv = rd[rk], lv = data[key];
          let take = false;
          if (lv === undefined) take = true;
          else if (key.endsWith(':hi')) take = Number(rv) > Number(lv);
          else take = (rs[rk] || 0) > (st[key] || 0);
          if (take) { merged[key] = rv; mst[key] = rs[rk] || Date.now(); lsSet(key, rv); }
        }
        lsSet(STAMPS, JSON.stringify(mst));
        const upload = async () => {
          const l = localData();
          const outD: Record<string, string> = {}, outS: Record<string, number> = {};
          for (const k of Object.keys(l.data)) { outD[safe(k)] = l.data[k]; outS[safe(k)] = l.st[k]; }
          await fs.setDoc(ref, { type: 'progress', text: 'Game progress', by: u.email, data: outD, stamps: outS, ts: fs.serverTimestamp() });
        };
        push = () => { void upload().catch(() => {}); };
        await upload();
      } catch {}
    });
  } catch {}
}