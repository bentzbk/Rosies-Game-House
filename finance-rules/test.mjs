// Plays the finance rule through against a database on this computer, with made-up accounts: npm test
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

// The live rules also have a wide one for the rest of the household's lists. It has to leave the finances alone, so it is tried here too, with made-up accounts.
const WIDE = `match /{topCollection}/{document=**} { allow read, write: if topCollection != 'finance' && topCollection != 'financeAccess' && request.auth != null
  && request.auth.token.email_verified == true && request.auth.token.email in ['one@example.com', 'two@example.com', 'family@example.com']; }`;
const START = 'match /databases/{database}/documents {', rules = (await readFile(new URL('./finance.rules', import.meta.url), 'utf8')).replace(START, () => `${START}\n${WIDE}`);
if (!rules.includes(WIDE)) throw new Error('The wide rule is not in the test.');
const env = await initializeTestEnvironment({ projectId: 'demo-finance', firestore: { rules, host: '127.0.0.1', port: 8085 } });
const as = (email, more = {}) => env.authenticatedContext(email, { email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...more }).firestore();
const one = as('one@example.com'), two = as('two@example.com'), other = as('other@example.com'), guest = env.unauthenticatedContext().firestore();
const row = { day: '2030-01-01', month: '2030-01', who: 'a', text: 'x', amount: 5, cat: 'c', from: 'y' };
const spots = ['finance/home', 'finance/home/months/2030-01', 'finance/home/cats/c', 'finance/home/choices/r'];
const all = (db, kind) => getDocs(collection(db, `finance/home/${kind}`));
let n = 0;
const yes = async (p) => { await assertSucceeds(p); n++; }, no = async (p) => { await assertFails(p); n++; };

// before there is a list, nobody gets in
await no(getDoc(doc(one, 'finance/home')));
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await setDoc(doc(db, 'financeAccess/members'), { emails: ['one@example.com', 'two@example.com'] });
  await setDoc(doc(db, 'finance/home'), { updated: '2030-01-01' });
  await setDoc(doc(db, 'finance/home/months/2030-01'), { rows: [row] });
});
for (const db of [one, two]) {
  for (const s of spots) await yes(getDoc(doc(db, s)));
  for (const k of ['months', 'cats', 'choices']) await yes(all(db, k));
  await yes(setDoc(doc(db, 'finance/home'), { policies: [{ id: 'p' }] }, { merge: true }));
  await no(setDoc(doc(db, 'finance/home'), { updated: '2030-01-02' }, { merge: true }));
  await no(setDoc(doc(db, 'finance/home'), { policies: 'x' }, { merge: true }));
  await no(setDoc(doc(db, 'finance/home/months/2030-01'), { rows: [] }));
  await no(setDoc(doc(db, 'finance/home/months/2030-02'), { rows: [row] }));
  await no(getDoc(doc(db, 'finance/home/rows/r')));
  await yes(setDoc(doc(db, 'finance/home/cats/c'), { name: 'n', kind: 'fun', order: 1 }));
  await yes(setDoc(doc(db, 'finance/home/choices/r'), { cat: 'c', note: 'n' }));
}
// someone with the household's lists but not on the finance list
const family = as('family@example.com');
for (const db of [one, family]) { await yes(setDoc(doc(db, 'items/x'), { a: 1 })); await yes(getDoc(doc(db, 'items/x'))); await yes(deleteDoc(doc(db, 'items/x'))); }
const outsiders = [guest, other, family, as('one@example.com', { email_verified: false }), as('one@example.com', { firebase: { sign_in_provider: 'password' } })];
for (const db of outsiders) {
  for (const s of spots) { await no(getDoc(doc(db, s))); await no(setDoc(doc(db, s), {})); await no(deleteDoc(doc(db, s))); }
  for (const k of ['months', 'cats', 'choices']) await no(all(db, k));
}
// nobody reads or changes the list from a page, and nobody deletes
for (const db of [one, family, other, guest]) { await no(getDoc(doc(db, 'financeAccess/members'))); await no(setDoc(doc(db, 'financeAccess/members'), { emails: ['other@example.com'] })); }
for (const s of spots) await no(deleteDoc(doc(one, s)));
// odd records
await no(setDoc(doc(one, 'finance/home/cats/c'), { name: 'n', kind: 'other' }));
await no(setDoc(doc(one, 'finance/home/choices/r'), { cat: 3 }));
await no(getDoc(doc(one, 'finance/other')));
await env.cleanup();
console.log(`Finance rule: ${n} tries went as they should.`);
