/**
 * Where the dashboard's data comes from: a private place in the household's Firestore, or made-up data at ?demo.
 * Real data never goes in this repository.
 *
 * finance/home          the settings: people, sorting rules, open questions, funds, deposits, trip share, policies
 * finance/home/rows     one record for each transaction
 * finance/home/cats     one for each category
 * finance/home/choices  one for each transaction somebody sorted by hand
 *
 * Who may read and write them is decided only by the database rule (finance-rules/). This page just shows what it is given.
 * Nothing is kept on the device: the copy is in memory and goes when the page closes.
 */
const CONFIG = { apiKey: 'AIzaSyCxmdLLeqDdj48nEWqJGEEulSTbgZKlWcs', authDomain: 'home-dashboard-bs.firebaseapp.com', projectId: 'home-dashboard-bs', messagingSenderId: '238787107763', appId: '1:238787107763:web:081f92260b53788ab209c6' };
const KINDS = ['rows', 'cats', 'choices'];

export const isDemo = new URLSearchParams(location.search).has('demo');
let auth, A, F, db;
const lib = (name) => import(document.querySelector(`link[data-fb="${name}"]`).href);
const home = () => F.doc(db, 'finance', 'home');
const part = (kind) => F.collection(db, 'finance', 'home', kind);

/** Calls data(d) with everything, again on every change, or gate(name) when there is nothing to show. */
export async function open({ data, gate }) {
  if (isDemo) return data(structuredClone((await import('./demo.js')).default));
  const [{ initializeApp }, ...rest] = await Promise.all([lib('app'), lib('auth'), lib('firestore')]);
  [A, F] = rest;
  const app = initializeApp(CONFIG);
  auth = A.getAuth(app);
  db = F.initializeFirestore(app, { localCache: F.memoryLocalCache() });
  let stops = [];
  A.onAuthStateChanged(auth, (user) => {
    stops.forEach((stop) => stop()); stops = [];
    if (!user) return gate('signin');
    gate('loading');
    const got = {};
    const show = () => {
      if (!['home', ...KINDS].every((k) => k in got)) return;
      if (!got.home) return gate('empty');
      data({ ...got.home, rows: got.rows, cats: got.cats.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), choices: Object.fromEntries(got.choices.map(({ id, ...c }) => [id, c])) });
    };
    const failed = (e) => { stops.forEach((stop) => stop()); stops = []; if (e.code === 'permission-denied') gate('denied', { email: user.email }); else gate('error'); };
    stops = [F.onSnapshot(home(), (s) => { got.home = s.exists() ? s.data() : null; show(); }, failed),
      ...KINDS.map((k) => F.onSnapshot(part(k), (s) => { got[k] = s.docs.map((x) => ({ ...x.data(), id: x.id })); show(); }, failed))];
  });
}
export const signIn = () => A.signInWithPopup(auth, new A.GoogleAuthProvider());

/** One record at a time, so two people never write over each other's work. */
export const save = async ({ kind, id, value }) => { if (!isDemo) await F.setDoc(F.doc(part(kind), id), value); };

/** The settings go last: until they are there the page still asks for the first file, so a stopped import can simply be run again. */
export async function saveImport({ home: settings, cats, rows, choices }) {
  if (isDemo) return;
  const all = [...cats.map((c) => ['cats', c]), ...rows.map((r) => ['rows', r]), ...Object.entries(choices).map(([id, c]) => ['choices', { ...c, id }])];
  for (let i = 0; i < all.length; i += 400) {
    const batch = F.writeBatch(db);
    for (const [kind, { id, ...value }] of all.slice(i, i + 400)) batch.set(F.doc(part(kind), id), value);
    await batch.commit();
  }
  if (Object.keys(settings).length) await F.setDoc(home(), settings, { merge: true });
}
