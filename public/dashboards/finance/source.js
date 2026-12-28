/**
 * Where the dashboard's data comes from: a private place in the household's Firestore, or made-up data at ?demo.
 * Real data never goes in this repository.
 *
 * finance/home          people, open questions, funds, trip money, policies, payslips and where the data comes from
 * finance/home/months   one record for each month, with its transactions
 * finance/home/cats     one for each category
 * finance/home/choices  one for each transaction somebody sorted by hand
 *
 * The page writes only what people do here: choices, categories and policies. Everything else comes from finance-sync/.
 * Who may read and write them is decided only by the database rule (finance-rules/). This page just shows what it is given.
 * Nothing is kept on the device: the copy is in memory and goes when the page closes.
 */
const CONFIG = { apiKey: 'AIzaSyCxmdLLeqDdj48nEWqJGEEulSTbgZKlWcs', authDomain: 'home-dashboard-bs.firebaseapp.com', projectId: 'home-dashboard-bs', messagingSenderId: '238787107763', appId: '1:238787107763:web:081f92260b53788ab209c6' };
const KINDS = ['months', 'cats', 'choices'];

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
      data({ ...got.home, rows: got.months.flatMap((m) => m.rows.map((r) => ({ ...r, month: m.id }))), cats: got.cats.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), choices: Object.fromEntries(got.choices.map(({ id, ...c }) => [id, c])) });
    };
    const failed = (e) => { stops.forEach((stop) => stop()); stops = []; if (e.code === 'permission-denied') gate('denied', { email: user.email }); else gate('error'); };
    stops = [F.onSnapshot(home(), (s) => { got.home = s.exists() ? s.data() : null; show(); }, failed),
      ...KINDS.map((k) => F.onSnapshot(part(k), (s) => { got[k] = s.docs.map((x) => ({ ...x.data(), id: x.id })); show(); }, failed))];
  });
}
export const signIn = () => A.signInWithPopup(auth, new A.GoogleAuthProvider());

/** One record at a time, so two people never write over each other's work. */
export async function save({ kind, id, value }) {
  if (isDemo) return;
  if (kind === 'policies') await F.updateDoc(home(), { policies: value }); else await F.setDoc(F.doc(part(kind), id), value);
}
