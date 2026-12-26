/**
 * The home lists' sign-in (home/2-index.html), as the house's settings need it: who is signed in, and a pass that says so.
 * Loaded only when it is needed, and only in the installed app's build, which keeps Google's code on the device (app/build.mjs).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const CONFIG = { apiKey: 'AIzaSyCxmdLLeqDdj48nEWqJGEEulSTbgZKlWcs', authDomain: 'home-dashboard-bs.firebaseapp.com', projectId: 'home-dashboard-bs', messagingSenderId: '238787107763', appId: '1:238787107763:web:081f92260b53788ab209c6' };
const APP = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js', AUTH = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

let loading: Promise<{ lib: Loose; auth: Loose }> | null = null;
function load() {
  return (loading ??= Promise.all([import(/* @vite-ignore */ new URL(APP, document.baseURI).href), import(/* @vite-ignore */ new URL(AUTH, document.baseURI).href)])
    .then(async ([app, lib]: Loose[]) => { const auth = lib.getAuth(app.getApps()[0] ?? app.initializeApp(CONFIG)); await auth.authStateReady(); return { lib, auth }; })
    .catch((e) => { loading = null; throw e; }));
}
/** The address signed in to the home lists on this device, or null. */
export async function household(): Promise<string | null> { const { auth } = await load(); return auth.currentUser?.email ?? null; }
export async function householdPass(): Promise<string> { const { auth } = await load(); if (!auth.currentUser) throw Object.assign(new Error('Sign in first.'), { status: 401 }); return auth.currentUser.getIdToken(); }
/** Google's own window. Call household() beforehand, so the code is there when the button is tapped. */
export async function householdSignIn(): Promise<void> {
  const { lib, auth } = await load();
  await lib.setPersistence(auth, lib.browserLocalPersistence);
  await lib.signInWithPopup(auth, new lib.GoogleAuthProvider());
}
