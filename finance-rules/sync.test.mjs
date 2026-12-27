// Runs the built sync against the database on this computer, with a stand-in for Drive and made-up data. Started by npm test.
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import demo from '../public/dashboards/finance/demo.js';
import { sums } from '../public/dashboards/finance/logic.js';

const HOST = `http://${process.env.FIRESTORE_EMULATOR_HOST}`, props = { PROJECT: 'demo-finance', FOLDER: 'root', HOST };
let n = 0; const same = (what, got, want) => { const [a, b] = [got, want].map((x) => JSON.stringify(x)); if (a !== b) throw new Error(`${what}: got ${a?.slice(0, 300)}, wanted ${b?.slice(0, 300)}`); n++; };
const iter = (list) => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
const folder = (name) => { const f = { name, files: [], dirs: [], getFoldersByName: (x) => iter(f.dirs.filter((d) => d.name === x)), createFolder: (x) => { const d = folder(x); f.dirs.push(d); return d; }, getFiles: () => iter([...f.files]),
  getFilesByName: (x) => iter(f.files.filter((y) => y.name === x)), createFile: (nm, text) => { const y = { name: nm, text, home: f, getName: () => nm, setContent: (t) => { y.text = t; }, getBlob: () => ({ getDataAsString: () => y.text }), moveTo: (to) => { y.home.files.splice(y.home.files.indexOf(y), 1); to.files.push(y); y.home = to; } }; f.files.push(y); return y; } }; return f; };
const root = folder('root'), inbox = root.createFolder('in'), dir = (x) => root.dirs.find((d) => d.name === x)?.files ?? [];
const fetch = (url, o) => { const r = spawnSync('curl', ['-s', '-w', '\n%{http_code}', '-X', o.method.toUpperCase(), '-H', 'Authorization: Bearer owner', '-H', 'Content-Type: application/json', ...(o.payload ? ['--data-binary', '@-'] : []), url], { input: o.payload ?? '', encoding: 'utf8', maxBuffer: 1e8 }); const i = r.stdout.lastIndexOf('\n'); return { getResponseCode: () => Number(r.stdout.slice(i + 1)), getContentText: () => r.stdout.slice(0, i) }; };
const box = vm.createContext({ console, Object, JSON, Date, UrlFetchApp: { fetch }, DriveApp: { getFolderById: () => root }, ScriptApp: { getOAuthToken: () => 'owner', getProjectTriggers: () => [] }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) } });
vm.runInContext(await readFile(new URL('../finance-sync/dist/Code.gs', import.meta.url), 'utf8'), box);
const run = (code) => vm.runInContext(code, box), all = () => JSON.parse(run('JSON.stringify(readAll(true))'));
const put = (name, x) => inbox.createFile(name, typeof x === 'string' ? x : JSON.stringify(x));

spawnSync('curl', ['-s', '-X', 'DELETE', `${HOST}/emulator/v1/projects/demo-finance/databases/(default)/documents`]);
run('sync()'); same('nothing happens before the first data', [all(), root.files.length], [null, 0]);
const { rows, cats, choices, ...home } = demo, many = Array.from({ length: 900 }, (_, i) => ({ ...rows[5], id: `x${i}` }));
put('finance-2030-04-26.json', { version: 1, home, cats, rows: [...rows, ...many], choices: { d5: { cat: 'dog', note: 'הערה' } } }); run('sync()');
let d = all(); const want = { ...demo, rows: [...rows, ...many], choices: { d5: { cat: 'dog' } } };
same('the sums are the same after the trip', sums(d.rows, d), sums(want.rows, want));
same('names in Hebrew, notes and amounts', [d.rows.find((r) => r.id === 'd5').text, d.choices.d5.note, d.rows.find((r) => r.id === 'd1').amount], [rows[4].text, 'הערה', -12000]);
same('the file moved', [inbox.files.length, dir('done').length], [0, 1]);
same('settings', d.people, demo.people); same('a fund\'s facts', d.funds[0].facts[0], { list: demo.funds[0].facts[0] });

// somebody sorts on the page, and then the weekly file comes with other ideas
run(`api('post', base() + ':commit', { writes: [{ update: { name: base() + '/finance/home/choices/d6', fields: packAll({ cat: 'give' }) } }, { update: { name: base() + '/finance/home/cats/play', fields: packAll({ name: 'שם חדש', kind: 'fun', order: 10 }) } }] })`);
put('finance-2030-05-03.json', { version: 1, home: { updated: '2030-05-03' }, cats, rows: [{ ...rows[0], id: 'may1', month: '2030-05', day: '2030-05-01' }, { ...rows[1], amount: -12500 }, { ...rows[2], month: '2030-02' }], choices: { d6: { cat: 'dog' } } }); run('sync()'); d = all();
same('a new month, a correction and a move', [d.rows.length, d.rows.find((r) => r.id === 'may1').month, d.rows.find((r) => r.id === 'd2').amount, d.rows.filter((r) => r.id === 'd3').map((r) => r.month)], [want.rows.length + 1, '2030-05', -12500, ['2030-02']]);
same('what people did stays', [d.choices.d6.cat, d.cats.find((c) => c.id === 'play').name, d.policies.length, d.updated], ['give', 'שם חדש', demo.policies.length, '2030-05-03']);
const state = JSON.parse(root.files.find((f) => f.name === 'finance-state.json').text);
same('Claude can read it back', [state.choices.d6.cat, 'rows' in state], ['give', false]);

put('finance-bad.json', { version: 1, rows: [{ ...rows[0], id: 'no', amount: 'x' }] }); put('finance-worse.json', 'hello'); run('sync()');
same('bad files are put aside with a reason', [inbox.files.length, dir('failed').length, all().rows.length], [0, 4, d.rows.length]);
props.HOST = 'http://127.0.0.1:1'; put('finance-later.json', { version: 1, home: { updated: '2030-05-04' } });
let threw = false; try { run('sync()'); } catch { threw = true; } same('no connection: the file waits', [threw, inbox.files.length], [true, 1]);
props.HOST = HOST; run('sync()'); same('and goes in later', [inbox.files.length, all().updated], [0, '2030-05-04']);
console.log(`Finance sync: ${n} checks hold.`);
