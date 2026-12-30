/**
 * Fills in the phone's bills and calendar once an hour. It runs in Google Apps Script, attached to the household's finance spreadsheet,
 * so there is no key or password anywhere, and no computer has to be on. README.md says how it is set up.
 *
 * Bills   only the tab "Bills", and of that only the rows with Yes under "Household". No other tab is opened.
 * Events  the Family calendar, and events on the owner's calendar that the other one is invited to. Nothing else is copied.
 *
 * It only reads the spreadsheet and the calendars. In the lists it touches nothing but entries it made itself (they have a "src").
 * Nothing private is written here: the project, the invited address and the Family calendar are script properties (PROJECT, WITH, FAMILY).
 */
/** Run once by hand: starts the clock and does the first round. It stands first, so the editor's Run button offers it. */
function start() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === 'sync') ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('sync').timeBased().everyHours(1).create(); sync();
}

const DAY = 864e5, AHEAD = 120, KEEP_PAID = 45, COINS = { '₪': 'ILS', NIS: 'ILS', ILS: 'ILS', $: 'USD', USD: 'USD', '€': 'EUR', EUR: 'EUR' };
const setting = (k) => PropertiesService.getScriptProperties().getProperty(k);
const items = () => `projects/${setting('PROJECT')}/databases/(default)/documents/items`;
const plus = (d, n) => new Date(Date.parse(`${d}T12:00Z`) + n * DAY).toISOString().slice(0, 10);
const words = (v) => String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim();
// Long numbers are account, contract or phone numbers, and the lists hold none of those.
const clean = (v) => words(words(v).replace(/\+?[\d-]*\d{6,}[\d-]*/g, '')).replace(/[\s,:#(-]+$/, '').slice(0, 120);
const hash = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };

/** A date cell or a written date, as 2030-01-31. Anything else is no date. */
function dayOf(v, tz) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v) ? '' : Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  const m = /^(\d{4}-\d\d-\d\d)/.exec(words(v)); return m && !isNaN(Date.parse(m[1])) ? m[1] : '';
}
function amountOf(v) { const n = typeof v === 'number' ? v : parseFloat(words(v).replace(/[^\d.-]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined; }
/** The provider's page, without what comes after ? or #, which could belong to one customer. */
function linkOf(v) { const m = /^(https:\/\/[^\s/?#@]+)([^\s?#]*)/i.exec(words(v)); return m ? m[1] + (/\d{6,}/.test(m[2]) ? '/' : m[2]) : ''; }

/** The rows of the Bills tab as entries. Throws when the columns aren't there, so that a half-made tab removes nothing. */
function billsFrom(rows, today, tz) {
  const head = (rows[0] || []).map((h) => words(h).toLowerCase()), col = (n) => head.indexOf(n), out = {};
  for (const n of ['bill', 'due date', 'status', 'household']) if (col(n) < 0) throw new Error(`The Bills tab has no "${n}" column`);
  for (const r of rows.slice(1)) {
    const at = (n) => col(n) < 0 ? '' : r[col(n)], text = clean(at('bill')); if (!text || !/^(yes|true|כן)$/i.test(words(at('household')))) continue;
    const due = dayOf(at('due date'), tz), state = words(at('status')).toLowerCase(), paid = state === 'paid', on = dayOf(at('paid on'), tz), hold = state === 'on hold';
    if (!['', 'open', 'paid', 'on hold'].includes(state)) continue; // like a permit that runs: nothing to pay
    if (paid && (on || due || today) < plus(today, -KEEP_PAID)) continue;
    const by = clean(at('provider')), period = dayOf(at('period'), tz) || words(at('period')), amount = amountOf(at('amount'));
    const key = [text, by, period || due.slice(0, 7)].join('|').toLowerCase(); let id = `sheet-${hash(key)}`; for (let n = 2; out[id]; n++) id = `sheet-${hash(key)}-${n}`;
    out[id] = { type: 'bill', src: 'sheet', text: `${text}${by && !text.toLowerCase().includes(by.toLowerCase()) ? `, ${by}` : ''}${hold ? ', on hold' : ''}`, due, link: linkOf(at('payment page')),
      currency: COINS[words(at('currency')).toUpperCase()] || 'ILS', ...(amount === undefined ? {} : { amount }), ...(paid ? { done: true, ...(on ? { paid: on } : {}) } : {}) };
  }
  return out;
}

/** Events both of them know about, as entries. An event that has begun shows today. */
function eventsFrom(mine, family, today, tz, other) {
  const out = {}, same = (a) => words(a).toLowerCase() === words(other).toLowerCase();
  const add = (e) => {
    if (e.status === 'cancelled' || !e.start || !e.end || !words(e.summary)) return;
    // Flights that Google reads out of mail stay out: old bookings linger there, and the trip page has the right ones.
    if (['fromGmail', 'workingLocation', 'focusTime', 'outOfOffice', 'birthday'].includes(e.eventType)) return;
    const all = !!e.start.date, from = all ? e.start.date : Utilities.formatDate(new Date(e.start.dateTime), tz, 'yyyy-MM-dd');
    const last = all ? plus(e.end.date, -1) : Utilities.formatDate(new Date(e.end.dateTime), tz, 'yyyy-MM-dd'); if (last < today) return;
    out[`cal-${hash(e.id)}`] = { type: 'ev', src: 'calendar', text: clean(e.summary), date: from < today ? today : from, time: all || from < today ? '' : Utilities.formatDate(new Date(e.start.dateTime), tz, 'HH:mm'), who: 'Both' };
  };
  for (const e of mine) { const a = e.attendees || [], me = a.find((x) => x.self), them = a.find((x) => same(x.email)); if (them && them.responseStatus !== 'declined' && !(me && me.responseStatus === 'declined')) add(e); }
  family.forEach(add);
  return out;
}

/** What has to change in the lists: only entries with this src, and a bill ticked as paid on the phone stays paid. */
function changes(want, have, src) {
  const save = [], drop = Object.keys(have).filter((id) => have[id].src === src && !want[id]);
  for (const [id, w] of Object.entries(want)) {
    const h = have[id], add = h ? {} : { done: false }, o = { ...(w.type === 'bill' ? add : {}), ...w };
    const fields = [...new Set([...Object.keys(o), ...(h && w.type === 'bill' && h.amount !== undefined ? ['amount'] : [])])].filter((k) => !h || JSON.stringify(h[k]) !== JSON.stringify(o[k]));
    if (fields.length) save.push({ id, o, fields });
  }
  return { save, drop };
}

const pack = (v) => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { doubleValue: v } : { stringValue: String(v) };
const unpack = (v) => 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'stringValue' in v ? v.stringValue : null;
function api(path, body) {
  const r = UrlFetchApp.fetch(`https://firestore.googleapis.com/v1/projects/${setting('PROJECT')}/databases/(default)/documents:${path}`, { method: 'post', muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}`, 'X-Goog-User-Project': setting('PROJECT') }, payload: JSON.stringify(body) });
  if (r.getResponseCode() !== 200) throw new Error(`Firestore ${r.getResponseCode()}: ${r.getContentText().slice(0, 300)}`);
  return JSON.parse(r.getContentText());
}
function made(src) {
  const r = api('runQuery', { structuredQuery: { from: [{ collectionId: 'items' }], where: { fieldFilter: { field: { fieldPath: 'src' }, op: 'EQUAL', value: { stringValue: src } } } } });
  return Object.fromEntries(r.filter((x) => x.document).map((x) => [x.document.name.split('/').pop(), Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, unpack(v)]))]));
}
function put(want, src) {
  const { save, drop } = changes(want, made(src), src), name = (id) => `${items()}/${id}`;
  const writes = [...save.map(({ id, o, fields }) => ({ update: { name: name(id), fields: Object.fromEntries(fields.filter((k) => o[k] !== undefined).map((k) => [k, pack(o[k])])) }, updateMask: { fieldPaths: fields } })), ...drop.map((id) => ({ delete: name(id) }))];
  for (let i = 0; i < writes.length; i += 400) api('commit', { writes: writes.slice(i, i + 400) });
  return `${Object.keys(want).length} shown, ${save.length} saved, ${drop.length} removed`;
}

function calendar(id, today) {
  const out = []; let page;
  do { const r = Calendar.Events.list(id, { singleEvents: true, maxResults: 250, timeMin: new Date(Date.now() - DAY).toISOString(), timeMax: new Date(Date.parse(today) + AHEAD * DAY).toISOString(), pageToken: page,
    fields: 'nextPageToken,items(id,status,summary,eventType,start,end,attendees(email,self,responseStatus))' }); out.push(...(r.items || [])); page = r.nextPageToken; } while (page);
  return out;
}
/** Runs every hour. What can't be read this time stays as it was in the lists. */
function sync() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  const bad = [], tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), part = (what, f) => { try { console.log(`${what}: ${f()}`); } catch (e) { bad.push(`${what}: ${e.message}`); console.warn(bad[bad.length - 1]); } };
  try {
    part('Bills', () => { const s = SpreadsheetApp.getActive(), tab = s.getSheetByName('Bills'); return tab && tab.getLastRow() ? put(billsFrom(tab.getDataRange().getValues(), today, s.getSpreadsheetTimeZone()), 'sheet') : 'no Bills tab yet'; });
    part('Events', () => put(eventsFrom(calendar('primary', today), calendar(setting('FAMILY'), today), today, tz, setting('WITH')), 'calendar'));
    // Google mails the owner when a run fails, so a short outage stays quiet and half a day of trouble doesn't.
    const props = PropertiesService.getScriptProperties(), n = bad.length ? Number(setting('BAD') || 0) + 1 : 0; props.setProperty('BAD', String(n)); if (n && n % 12 === 0) throw new Error(bad.join(' | '));
  } finally { lock.releaseLock(); }
}
/** Stops it. What is in the lists stays. */
function stop() { for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t); }
