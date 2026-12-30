// The hourly update of bills and shared events (lists-sync/sync.gs), run whole against a made-up sheet, calendar and database.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let fails = 0;
const same = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.error(`FAIL ${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); } };
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Etc/GMT-2' }), on = (n: number) => new Date(Date.parse(`${today}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);

const HEAD = ['Bill', 'Provider', 'Amount', 'Currency', 'Period', 'Due date', 'Payment page', 'Status', 'Paid on', 'Repeats', 'Source', 'Household'];
const row = (o: Record<string, Any>) => HEAD.map((h) => o[h] ?? '');
let sheet: Any[][] | null, mine: Any[], family: Any[], calls: string[], opened: string[], down = false;
const db = new Map<string, Any>(), props: Record<string, string> = { PROJECT: 'demo', WITH: 'Other@example.com', FAMILY: 'fam' };
const value = (v: Any) => Object.values(v)[0];
const plain = (id: string) => Object.fromEntries(Object.entries(db.get(id) ?? {}).map(([k, v]) => [k, value(v)]));
const put = (id: string, o: Record<string, Any>) => db.set(id, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }])));

const world: Any = {
  console: { log() {}, warn() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Session: { getScriptTimeZone: () => 'Etc/GMT-2' },
  Utilities: { formatDate: (d: Date, timeZone: string, f: string) => f === 'HH:mm' ? new Date(d).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }) : new Date(d).toLocaleDateString('en-CA', { timeZone }) },
  ScriptApp: { getOAuthToken: () => 'token', getProjectTriggers: () => [] },
  SpreadsheetApp: { getActive: () => ({ getSpreadsheetTimeZone: () => 'Etc/GMT-2', getSheetByName: (n: string) => { opened.push(n); return sheet && { getLastRow: () => sheet!.length, getDataRange: () => ({ getValues: () => sheet }) }; } }) },
  Calendar: { Events: { list: (id: string) => { if (down) throw new Error('no answer'); return { items: id === 'fam' ? family : mine }; } } },
  UrlFetchApp: { fetch: (url: string, o: Any) => {
    const body = JSON.parse(o.payload), ok = (x: unknown) => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(x) }); calls.push(url.split(':').pop()!);
    if (url.endsWith(':runQuery')) { const src = body.structuredQuery.where.fieldFilter.value.stringValue; return ok([...db].filter(([, f]) => f.src?.stringValue === src).map(([id, fields]) => ({ document: { name: `x/items/${id}`, fields } }))); }
    for (const w of body.writes) {
      const id = (w.delete ?? w.update.name).split('/').pop(); if (w.delete) { db.delete(id); continue; }
      const f = { ...(db.get(id) ?? {}) }; for (const k of w.updateMask.fieldPaths) if (k in w.update.fields) f[k] = w.update.fields[k]; else delete f[k]; db.set(id, f);
    }
    return ok({});
  } },
};
vm.createContext(world); vm.runInContext(readFileSync(new URL('../lists-sync/sync.gs', import.meta.url), 'utf8'), world);
const run = () => { calls = []; opened = []; world.sync(); };
const all = (src: string) => [...db.keys()].map((id) => ({ id, ...plain(id) } as Any)).filter((x) => x.src === src);
const names = (src: string) => all(src).map((x) => x.text).sort();

// typed in by hand: never touched
put('typed', { type: 'bill', text: 'Typed bill', due: on(1), done: false }); put('typed-ev', { type: 'ev', text: 'Typed event', date: on(1) });
const typed = JSON.stringify([db.get('typed'), db.get('typed-ev')]);
sheet = null; mine = []; family = []; run();
same('no Bills tab changes nothing', db.size, 2);
same('only the Bills tab is asked for', opened, ['Bills']);

const at = (d: string, t: string) => ({ dateTime: `${d}T${t}:00+02:00` }), both = [{ email: 'me@example.com', self: true, responseStatus: 'accepted' }, { email: 'other@example.com', responseStatus: 'needsAction' }];
sheet = [HEAD,
  row({ Bill: 'Electricity', Provider: 'Power Co (חשמל)', Amount: 312.4, Currency: '₪', Period: 'Dec', 'Due date': on(3), 'Payment page': 'https://pay.example.com/bills?customer=123456789#x', Status: 'Open', Household: 'Yes', Source: 'a mail' }),
  row({ Bill: 'Water, contract 123456789', Amount: '1,096.5 ILS', 'Due date': new Date(`${on(5)}T00:00:00+02:00`), 'Payment page': 'https://water.example.com/c/12345678/pay', Status: 'On hold', Household: true }),
  row({ Bill: 'Permit that runs', 'Due date': on(300), Status: 'Active', Household: 'Yes' }), row({ Bill: 'Private loan', Amount: 1000, 'Due date': on(3), Status: 'Open', Household: 'No' }), row({ Bill: 'Not marked', Amount: 1, Status: 'Open' }),
  row({ Bill: 'Gas', Amount: 40, 'Due date': on(-9), Status: 'Paid', 'Paid on': on(-8), Household: 'yes' }), row({ Bill: 'Long paid', 'Due date': on(-90), Status: 'Paid', Household: 'yes' }), row({ Bill: 'Phishy', 'Payment page': 'javascript:alert(1)', Household: 'yes' })];
mine = [
  { id: 'a', summary: 'Dinner together', start: at(on(2), '19:30'), end: at(on(2), '22:00'), attendees: both, description: 'secret' }, { id: 'b', summary: 'Only mine', start: at(on(2), '09:00'), end: at(on(2), '10:00') },
  { id: 'c', summary: 'With someone else', start: at(on(2), '09:00'), end: at(on(2), '10:00'), attendees: [{ email: 'boss@example.com' }] }, { id: 'd', summary: 'Turned down', start: at(on(2), '09:00'), end: at(on(2), '10:00'), attendees: [both[0], { ...both[1], responseStatus: 'declined' }] },
  { id: 'e', summary: 'Flight to nowhere', eventType: 'fromGmail', start: at(on(2), '09:00'), end: at(on(2), '10:00'), attendees: both }, { id: 'f', summary: 'Gone', status: 'cancelled', start: at(on(2), '09:00'), end: at(on(2), '10:00'), attendees: both }];
family = [{ id: 'g', summary: 'Holiday, call 050-1234567', start: { date: on(-1) }, end: { date: on(2) } }, { id: 'h', summary: 'Over', start: { date: on(-3) }, end: { date: today } }];
run();
same('only household bills come in', names('sheet'), ['Electricity, Power Co (חשמל)', 'Gas', 'Phishy', 'Water, contract, on hold']);
const bill = (t: string) => all('sheet').find((x) => x.text.startsWith(t));
same('a bill, whole', (({ id, ...x }) => x)(bill('Electricity')), { done: false, type: 'bill', src: 'sheet', text: 'Electricity, Power Co (חשמל)', due: on(3), link: 'https://pay.example.com/bills', currency: 'ILS', amount: 312.4 });
same('a written amount and a date cell', [bill('Water').amount, bill('Water').due], [1096.5, on(5)]);
same('a customer number in a link goes', bill('Water').link, 'https://water.example.com/');
same('a paid bill', [bill('Gas').done, bill('Gas').paid], [true, on(-8)]);
same('only web links', bill('Phishy').link, '');
same('only shared events come in', names('calendar'), ['Dinner together', 'Holiday, call']);
same('an event, whole', (({ id, ...x }) => x)(all('calendar').find((x) => x.text === 'Dinner together')), { type: 'ev', src: 'calendar', text: 'Dinner together', date: on(2), time: '19:30', who: 'Both' });
same('a longer event shows today', (({ date, time }) => [date, time])(all('calendar').find((x) => x.text.startsWith('Holiday'))), [today, '']);
same('no numbers, notes or private rows anywhere', /secret|1234567|Private|Only mine|someone else|a mail/.test(JSON.stringify([...db])), false);

run(); same('nothing new, nothing saved', calls, ['runQuery', 'runQuery']);
const power = bill('Electricity').id; Object.assign(db.get(power)!, { done: { booleanValue: true }, paid: { stringValue: today } });
sheet[1][2] = ''; run();
same('ticked on the phone stays paid, and an amount can go', [plain(power).done, plain(power).paid, 'amount' in plain(power)], [true, today, false]);
const kept = sheet; sheet = [HEAD.slice(0, 5), kept[1].slice(0, 5)]; down = true; run(); same('a half-made tab or no calendar removes nothing', [all('sheet').length, all('calendar').length], [4, 2]);
let mailed = false; for (let i = 0; i < 11; i++) try { run(); } catch { mailed = i === 10; } same('half a day of trouble is reported once', mailed, true);
down = false; sheet = [HEAD, kept[1]]; mine = []; family = []; run();
same('what is gone from the source goes', [names('sheet'), names('calendar')], [['Electricity, Power Co (חשמל)'], []]);
same('typed entries are untouched', JSON.stringify([db.get('typed'), db.get('typed-ev')]), typed);
const m = JSON.parse(readFileSync(new URL('../lists-sync/appsscript.json', import.meta.url), 'utf8'));
same('it can only read calendars, and open this one spreadsheet', m.oauthScopes.map((s: string) => s.split('/').pop()).sort(), ['calendar.events.readonly', 'datastore', 'script.external_request', 'script.scriptapp', 'spreadsheets.currentonly']);

if (fails) process.exit(1);
console.log('Lists sync: household bills and shared events only, nothing typed is touched, and trouble removes nothing.');
