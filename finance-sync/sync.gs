/**
 * Carries the finances between a private Drive folder and the household's Firestore. It runs in Google Apps Script, in the account of
 * whoever set it up, so there is no key or password anywhere, and no computer has to be on. README.md says how it is set up.
 *
 * in/    new data waits here as finance-*.json, written by Claude after the weekly bank download. Each is checked, saved, and moved to done/ (or failed/).
 * state  finance-state.json, written here: what people sorted, answered and changed on the page, for Claude to read before the next update.
 *
 * Nothing private is written here: the project and the folder are script properties (PROJECT and FOLDER).
 */
const HOUR = 3600e3, KINDS_SAVED = ['cats', 'choices'];
const setting = (k) => PropertiesService.getScriptProperties().getProperty(k);
const base = () => `projects/${setting('PROJECT')}/databases/(default)/documents`;

function api(method, path, body) {
  const r = UrlFetchApp.fetch(`${setting('HOST') || 'https://firestore.googleapis.com'}/v1/${path}`, { method, muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}`, 'X-Goog-User-Project': setting('PROJECT') }, ...(body ? { payload: JSON.stringify(body) } : {}) });
  const code = r.getResponseCode(); if (code === 404 && method === 'get') return null;
  if (code !== 200) throw new Error(`Firestore ${code}: ${r.getContentText().slice(0, 300)}`);
  return JSON.parse(r.getContentText());
}
const pack = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'string' ? { stringValue: v }
  : typeof v === 'number' ? (Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  // Firestore has no list straight inside a list, so the pairs of a fund's facts are kept as {list: [...]}.
  : Array.isArray(v) ? { arrayValue: { values: v.map((x) => Array.isArray(x) ? pack({ list: x }) : pack(x)) } } : { mapValue: { fields: packAll(v) } };
const packAll = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, pack(v)]));
const unpack = (v) => 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue
  : 'arrayValue' in v ? (v.arrayValue.values || []).map(unpack) : 'mapValue' in v ? unpackAll(v.mapValue.fields || {}) : null;
const unpackAll = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, unpack(v)]));

function list(kind) {
  const out = []; let page = '';
  do { const r = api('get', `${base()}/finance/home/${kind}?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`) || {};
    for (const x of r.documents || []) out.push({ ...unpackAll(x.fields), id: x.name.split('/').pop() }); page = r.nextPageToken; } while (page);
  return out;
}
/** What is in Firestore now, or null before the first data. */
function readAll(withRows) {
  const home = api('get', `${base()}/finance/home`); if (!home) return null;
  const choices = Object.fromEntries(list('choices').map(({ id, ...c }) => [id, c]));
  return { ...unpackAll(home.fields), cats: list('cats'), choices, ...(withRows ? { rows: list('months').flatMap((m) => m.rows.map((r) => ({ ...r, month: m.id }))) } : {}) };
}
/** People's own categories and choices are only added when they aren't there, so a change made on the page a moment ago is never written over. */
function saveAll(x, before) {
  const name = (p) => `${base()}/finance/home${p}`, fresh = { exists: false };
  const writes = [...x.cats.map(({ id, ...c }) => ({ update: { name: name(`/cats/${id}`), fields: packAll(c) }, currentDocument: fresh })),
    ...Object.entries(x.choices).map(([id, c]) => ({ update: { name: name(`/choices/${id}`), fields: packAll(c) }, currentDocument: fresh }))];
  if (x.rows.length) {
    const was = byMonth(before ? before.rows : []), now = byMonth(merge(before, x).rows);
    for (const month of new Set([...was.keys(), ...now.keys()])) if (JSON.stringify(was.get(month)) !== JSON.stringify(now.get(month))) writes.push({ update: { name: name(`/months/${month}`), fields: packAll({ rows: now.get(month) || [] }) } });
  }
  const home = { ...x.home, synced: new Date().toISOString() };
  writes.push({ update: { name: name(''), fields: packAll(home) }, updateMask: { fieldPaths: Object.keys(home) } }); // last, so the page never shows half of the first data
  for (let i = 0; i < writes.length; i += 400) api('post', `${base()}:commit`, { writes: writes.slice(i, i + 400) });
}

const sub = (folder, name) => { const f = folder.getFoldersByName(name); return f.hasNext() ? f.next() : folder.createFolder(name); };
function waiting(folder) { const out = [], f = folder.getFiles(); while (f.hasNext()) { const x = f.next(); if (/^finance-.*\.json$/.test(x.getName())) out.push(x); } return out.sort((a, b) => a.getName() < b.getName() ? -1 : 1); }
function writeState(folder) {
  const d = readAll(false); if (!d) return;
  const text = JSON.stringify({ at: new Date().toISOString(), ...d }), f = folder.getFilesByName('finance-state.json');
  if (f.hasNext()) f.next().setContent(text); else folder.createFile('finance-state.json', text, 'application/json');
  PropertiesService.getScriptProperties().setProperty('STATE_AT', String(Date.now()));
}

/** Runs every ten minutes. Without new data it only looks at the folder, and reads Firestore once an hour. */
function sync() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    const folder = DriveApp.getFolderById(setting('FOLDER')), files = waiting(sub(folder, 'in'));
    for (const file of files) {
      let x, before;
      try { before = readAll(true); x = checkImport(JSON.parse(file.getBlob().getDataAsString('UTF-8')), before); }
      catch (e) {
        if (/^Firestore|^Exception/.test(String(e.message))) throw e; // not the file's fault: it stays and is tried again
        sub(folder, 'failed').createFile(`${file.getName()}.txt`, String(e.message)); file.moveTo(sub(folder, 'failed')); continue;
      }
      saveAll(x, before); file.moveTo(sub(folder, 'done'));
    }
    if (files.length || Date.now() - Number(setting('STATE_AT') || 0) > HOUR) writeState(folder);
  } finally { lock.releaseLock(); }
}
/** Run once by hand: tries the connection and starts the clock. */
function start() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === 'sync') ScriptApp.deleteTrigger(t);
  sync(); ScriptApp.newTrigger('sync').timeBased().everyMinutes(10).create();
}
/** Stops everything. */
function stop() { for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t); }
