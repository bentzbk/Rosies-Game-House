// Plays the finance rule through against a database on this computer, with made-up accounts: npm test
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-finance', firestore: { rules: await readFile(new URL('./finance.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } });
const as = (email, more = {}) => env.authenticatedContext(email, { email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...more }).firestore();
const one = as('one@example.com'), two = as('two@example.com'), other = as('other@example.com'), guest = env.unauthenticatedContext().firestore();
const row = { day: '2030-01-01', month: '2030-01', who: 'a', text: 'x', amount: 5, cat: 'c', from: 'y' };
const spots = ['finance/home', 'finance/home/rows/r', 'finance/home/cats/c', 'finance/home/choices/r'];
const all = (db, kind) => getDocs(collection(db, `finance/home/${kind}`));
let n = 0;
const yes = async (p) => { await assertSucceeds(p); n++; }, no = async (p) => { await assertFails(p); n++; };

// before there is a list, nobody gets in
await no(getDoc(doc(one, 'finance/home')));
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await setDoc(doc(db, 'financeAccess/members'), { emails: ['one@example.com', 'two@example.com'] });
  await setDoc(doc(db, 'finance/home'), { updated: '2030-01-01' });
  await setDoc(doc(db, 'finance/home/rows/r'), row);
});
for (const db of [one, two]) {
  for (const s of spots) await yes(getDoc(doc(db, s)));
  for (const k of ['rows', 'cats', 'choices']) await yes(all(db, k));
  await yes(setDoc(doc(db, 'finance/home'), { updated: '2030-01-02' }, { merge: true }));
  await yes(setDoc(doc(db, 'finance/home/rows/r2'), row));
  await yes(setDoc(doc(db, 'finance/home/cats/c'), { name: 'n', kind: 'fun', order: 1 }));
  await yes(setDoc(doc(db, 'finance/home/choices/r'), { cat: 'c', note: 'n' }));
}
const outsiders = [guest, other, as('one@example.com', { email_verified: false }), as('one@example.com', { firebase: { sign_in_provider: 'password' } })];
for (const db of outsiders) {
  for (const s of spots) { await no(getDoc(doc(db, s))); await no(setDoc(doc(db, s), {})); await no(deleteDoc(doc(db, s))); }
  for (const k of ['rows', 'cats', 'choices']) await no(all(db, k));
}
// nobody reads or changes the list from a page, and nobody deletes
for (const db of [one, other, guest]) { await no(getDoc(doc(db, 'financeAccess/members'))); await no(setDoc(doc(db, 'financeAccess/members'), { emails: ['other@example.com'] })); }
for (const s of spots) await no(deleteDoc(doc(one, s)));
// odd records
await no(setDoc(doc(one, 'finance/home/rows/r'), { ...row, amount: '5' }));
await no(setDoc(doc(one, 'finance/home/rows/r'), { ...row, extra: 1 }));
await no(setDoc(doc(one, 'finance/home/cats/c'), { name: 'n', kind: 'other' }));
await no(setDoc(doc(one, 'finance/home/choices/r'), { cat: 3 }));
await no(getDoc(doc(one, 'finance/other')));
await env.cleanup();
console.log(`Finance rule: ${n} tries went as they should.`);
