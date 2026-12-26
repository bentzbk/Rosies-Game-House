/**
 * A dashboard's last copy, kept in this browser so it opens without a connection.
 * In the installed app it is kept by default. In an ordinary browser tab it is kept only if someone ticks the box,
 * because a computer may be shared. Nothing is sent anywhere, and no Google access is ever stored.
 * Each dashboard uses its own name ('trip', 'finance', 'jobs').
 */
const DB = 'private-dashboards', STORE = 'copies';
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const choice = name => `private-dashboards.keep.${name}`;

function run(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction(STORE, mode), request = work(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(request?.result); };
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
    };
  });
}

export function keeps(name) {
  try { const v = localStorage.getItem(choice(name)); return v === null ? installed() : v === 'yes'; } catch { return false; }
}
export async function setKeeps(name, yes) {
  try { localStorage.setItem(choice(name), yes ? 'yes' : 'no'); } catch { /* asked again next time */ }
  if (!yes) await dropCopy(name);
}
/** copy: {title, labels, sections: {label: rows}} */
export const saveCopy = (name, copy) => run('readwrite', s => s.put({...copy, savedAt: Date.now()}, name));
export const readCopy = name => run('readonly', s => s.get(name)).catch(() => undefined);
export const dropCopy = name => run('readwrite', s => s.delete(name)).catch(() => undefined);

export function when(ms) {
  const d = new Date(ms), time = d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  return d.toDateString() === new Date().toDateString() ? `today at ${time}` : `${d.toLocaleDateString([], {month: 'short', day: 'numeric'})} at ${time}`;
}
