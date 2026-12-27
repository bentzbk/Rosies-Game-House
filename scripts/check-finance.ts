// The finance dashboard's sums and rules, on made-up data.
import demo from '../public/dashboards/finance/demo.js';
import { apply, byMonth, byRules, catOf, charges, checkImport, csv, doubles, merge, monthsOf, pick, rename, sums, tripMoney } from '../public/dashboards/finance/logic.js';

let fails = 0;
const same = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.error(`FAIL ${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const d = demo as any;

const all = sums(d.rows, d), a = sums(pick(d, { who: 'a' }), d), b = sums(pick(d, { who: 'b' }), d);
for (const k of ['in', 'live', 'fun', 'save', 'give', 'left'] as const) same(`both people add up (${k})`, a[k] + b[k], all[k]);
const cards = d.rows.filter((r: { cat: string }) => r.cat === 'card').reduce((t: number, r: { amount: number }) => t + r.amount, 0);
const net = -d.rows.reduce((t: number, r: { amount: number }) => t + r.amount, 0);
same('itemized card bills are not counted twice', all.left, net + cards);
same('one month is part of the whole', monthsOf(d).reduce((t: number, m: string) => t + sums(pick(d, { month: m }), d).in, 0), all.in);

const row = { id: 'x', day: '2030-01-07', month: '2030-01', who: 'b', text: 'בית קפה הדוגמה', amount: 50, cat: 'out', from: '' }; // a Monday
same('a weekday rule', byRules(row, d.rules), 'lunch');
same('not at the weekend', byRules({ ...row, day: '2030-01-05' }, d.rules), 'out');
same('not for the other person', byRules({ ...row, who: 'a' }, d.rules), 'out');
same('over the limit', byRules({ ...row, text: 'משלוחי הדוגמה', amount: 201 }, d.rules), 'food');
same('at the limit', byRules({ ...row, text: 'משלוחי הדוגמה', amount: 200 }, d.rules), 'out');
same('a choice by hand wins', catOf(row, { ...d, choices: { x: { cat: 'play' } } }), 'play');

same('trip money: a tenth of the reports and of the deposits since', tripMoney(d), 900);
same('a policy charged above its price', charges(d.policies.find((p: { id: string }) => p.id === 'p5'), d)[0], { month: '2030-01', fixed: 200, extra: 30 });
same('rows are kept by month', [...byMonth(d.rows).values()].flat().length, d.rows.length);
same('double cover', doubles(d.policies), [{ person: 'Noa', cover: 'ניתוחים', ids: ['p1', 'p2'] }]);

const chosen = apply(d, { kind: 'choices', id: 'd1', value: { cat: 'play' } }), joined = apply(chosen, { kind: 'cats', id: 'play', value: rename(chosen, 'play', 'אוכל בחוץ') });
same('joining categories keeps the total', sums(joined.rows, joined).fun, sums(chosen.rows, chosen).fun);
same('joining moves choices', catOf(d.rows[0], joined), 'out');
same('renaming keeps the rest', rename(d, 'play', 'חדש'), { name: 'חדש', kind: 'fun', order: 10 });

// files
const { rows, cats, choices, ...home } = d, file = { version: 1, home, cats, rows, choices };
const refused = (what: string, f: unknown, now: unknown = null) => { let ok = false; try { checkImport(f, now as never); } catch { ok = true; } same(`refuses ${what}`, ok, true); };
const first = merge(null, checkImport(file, null));
same('a first file gives the same sums', sums(first.rows, first), all);
same('the same file again adds nothing', (({ fresh, again, cats: c }) => [fresh, again, c.length])(checkImport(file, first)), [0, rows.length, 0]);
const mine = apply(first, { kind: 'choices', id: 'd5', value: { cat: 'dog' } });
same('a choice by hand survives a file', merge(mine, checkImport({ ...file, choices: { d5: { cat: 'out' } } }, mine)).choices.d5.cat, 'dog');
same('a weekly file can hold rows only', checkImport({ version: 1, rows: [{ ...rows[0], id: 'new1' }] }, first).fresh, 1);
refused('another file', { rows });
refused('a first file without settings', { version: 1, rows, cats });
refused('an amount that is text', { ...file, rows: [{ ...rows[0], amount: '12' }] });
refused('an unknown person', { ...file, rows: [{ ...rows[0], who: 'z' }] });
refused('an unknown category', { ...file, rows: [{ ...rows[0], cat: 'zzz' }] });
refused('an id with a path in it', { ...file, rows: [{ ...rows[0], id: 'a/b' }] });
refused('the same id twice', { ...file, rows: [rows[0], rows[0]] });
refused('a question about nothing', { ...file, home: { ...home, questions: [{ id: 'q', rows: ['nope'], ask: '?' }] } });
refused('settings it does not know', { ...file, home: { ...home, extra: 1 } });
same('a formula stays text', csv([{ ...row, text: '=1+1' }], d).includes('"\'=1+1"'), true);
same('an amount stays a number', csv([{ ...row, amount: -5 }], d).includes('"-5"'), true);

if (fails) process.exit(1);
console.log('Finance: sums, rules, trip money, double cover, joining, files and export all hold.');
