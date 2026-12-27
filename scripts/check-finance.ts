// The finance dashboard's sums and rules, on made-up data.
import demo from '../public/dashboards/finance/demo.js';
import { byRules, catOf, csv, doubles, pick, rename, sums, tripMoney } from '../public/dashboards/finance/logic.js';

let fails = 0;
const same = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.error(`FAIL ${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const d = demo as any;

const all = sums(d.rows, d), a = sums(pick(d, { who: 'a' }), d), b = sums(pick(d, { who: 'b' }), d);
for (const k of ['in', 'live', 'fun', 'save', 'give', 'left'] as const) same(`both people add up (${k})`, a[k] + b[k], all[k]);
const cards = d.rows.filter((r: { cat: string }) => r.cat === 'card').reduce((t: number, r: { amount: number }) => t + r.amount, 0);
const net = -d.rows.reduce((t: number, r: { amount: number }) => t + r.amount, 0);
same('itemized card bills are not counted twice', all.left, net + cards);
same('one month is part of the whole', d.months.reduce((t: number, m: string) => t + sums(pick(d, { month: m }), d).in, 0), all.in);

const row = { id: 'x', day: '2030-01-07', month: '2030-01', who: 'b', text: 'בית קפה הדוגמה', amount: 50, cat: 'out', from: '' }; // a Monday
same('a weekday rule', byRules(row, d.rules), 'lunch');
same('not at the weekend', byRules({ ...row, day: '2030-01-05' }, d.rules), 'out');
same('not for the other person', byRules({ ...row, who: 'a' }, d.rules), 'out');
same('over the limit', byRules({ ...row, text: 'משלוחי הדוגמה', amount: 201 }, d.rules), 'food');
same('at the limit', byRules({ ...row, text: 'משלוחי הדוגמה', amount: 200 }, d.rules), 'out');
same('a choice by hand wins', catOf(row, { ...d, choices: { x: { cat: 'play' } } }), 'play');

same('trip money is a tenth of the open savings', tripMoney(d), 1200);
same('double cover', doubles(d.policies), [{ person: 'נועה', cover: 'ניתוחים', ids: ['p1', 'p2'] }]);

const chosen = { ...d, choices: { d1: { cat: 'play' } } }, joined = rename(chosen, 'play', 'אוכל בחוץ');
same('joining categories keeps the total', sums(joined.rows, joined).fun, sums(chosen.rows, chosen).fun);
same('joining moves choices', joined.choices.d1.cat, 'out');
same('a formula stays text', csv([{ ...row, text: '=1+1' }], d).includes('"\'=1+1"'), true);
same('an amount stays a number', csv([{ ...row, amount: -5 }], d).includes('"-5"'), true);

if (fails) process.exit(1);
console.log('Finance: sums, rules, trip money, double cover, joining and export all hold.');
