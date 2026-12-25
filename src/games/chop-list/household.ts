/**
 * Reads the open items of the "Shopping" list on the household dashboard, for the game to throw.
 *
 * - Read only. This file must never write to that database.
 * - The dashboard's own rules decide who may read: only the household's Google accounts. Anyone else gets "refused".
 * - Items stay in memory while the game is open. They are never saved on the device or sent anywhere.
 * - The settings below only say which project to ask; they are the same ones the dashboard page shows every visitor,
 *   and they open nothing by themselves. They are kept apart from shared/firebaseConfig.ts on purpose, because
 *   setting that one would switch on cloud saves for every game.
 */
const PROJECT = {
  apiKey: 'AIzaSyCxmdLLeqDdj48nEWqJGEEulSTbgZKlWcs',
  authDomain: 'home-dashboard-bs.firebaseapp.com',
  projectId: 'home-dashboard-bs',
  appId: '1:238787107763:web:081f92260b53788ab209c6',
};
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';

export type ListState =
  | { status: 'loading' }
  | { status: 'signed-out'; problem?: 'blocked' | 'site' | 'failed' }
  /** Signed in, but not with an account the dashboard knows. */
  | { status: 'refused' }
  | { status: 'offline' }
  | { status: 'ready'; items: string[] };

export interface ListSource {
  /** Calls back now and on every change, until the returned function is called. */
  watch(cb: (s: ListState) => void): () => void;
  signIn(): void;
  signOut(): void;
  reload(): void;
}

/** The texts of the rows that are on the shopping list and not ticked off. */
export function openItems(rows: readonly Record<string, unknown>[]): string[] {
  return rows.filter((r) => r.type === 'list' && r.list === 'Shopping' && !r.done && typeof r.text === 'string' && r.text.trim()).map((r) => r.text as string);
}
export const problemOf = (code: unknown): 'blocked' | 'site' | 'failed' | undefined =>
  code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ? undefined
    : code === 'auth/popup-blocked' ? 'blocked' : code === 'auth/unauthorized-domain' ? 'site' : 'failed';

const dyn = (u: string): Promise<any> => import(/* @vite-ignore */ u);

export function household(): ListSource {
  let tell: (s: ListState) => void = () => {};
  let api: { auth: any; A: any; F: any; db: any } | null = null;
  let user: any = null, turn = 0, off: (() => void) | null = null, open = false;

  const read = async () => {
    if (!api || !user) return;
    const mine = ++turn, { F, db } = api;
    let timer = 0;
    try {
      const q = F.query(F.collection(db, 'items'), F.where('type', '==', 'list'), F.where('list', '==', 'Shopping'));
      // straight from the server: with no signal the saved copy would look like an empty list
      const snap = await Promise.race([F.getDocsFromServer(q), new Promise((_, no) => { timer = window.setTimeout(() => no(new Error('slow')), 12000); })]);
      if (open && mine === turn) tell({ status: 'ready', items: openItems(snap.docs.map((d: any) => d.data())) });
    } catch (e) {
      if (open && mine === turn) tell({ status: (e as { code?: string }).code === 'permission-denied' ? 'refused' : 'offline' });
    } finally { window.clearTimeout(timer); }
  };
  const connect = async () => {
    tell({ status: 'loading' });
    try {
      const [P, A, F] = await Promise.all([dyn(`${SDK}/firebase-app.js`), dyn(`${SDK}/firebase-auth.js`), dyn(`${SDK}/firebase-firestore.js`)]);
      if (!open) return;
      const name = 'shopping-list', app = P.getApps().find((a: any) => a.name === name) ?? P.initializeApp(PROJECT, name);
      api = { auth: A.getAuth(app), A, F, db: F.getFirestore(app) };
      off?.();
      off = A.onAuthStateChanged(api.auth, (u: any) => {
        user = u;
        if (u) { tell({ status: 'loading' }); void read(); } else { turn++; tell({ status: 'signed-out' }); }
      });
    } catch { if (open) tell({ status: 'offline' }); }
  };

  return {
    watch(cb) {
      tell = cb; open = true;
      void connect();
      return () => { open = false; turn++; off?.(); off = null; tell = () => {}; };
    },
    signIn() {
      if (!api) return;
      const g = new api.A.GoogleAuthProvider();
      // always ask which account: most phones hold several and the dashboard knows only one of them
      g.setCustomParameters({ prompt: 'select_account' });
      // no waiting before this line, or phones block the window
      api.A.signInWithPopup(api.auth, g).catch((e: { code?: string }) => { if (open && !user) tell({ status: 'signed-out', problem: problemOf(e.code) }); });
    },
    signOut() { if (api) void api.A.signOut(api.auth); },
    reload() { if (!api) void connect(); else if (user) void read(); },
  };
}
