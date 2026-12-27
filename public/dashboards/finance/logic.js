/**
 * The sums and rules behind the finance dashboard. No page code and no data in here, so scripts/check-finance.ts can test it.
 * An amount is positive when money goes out and negative when it comes in.
 * Kinds of category: in, live, fun, save, give, skip (a card bill whose purchases are listed one by one, so it isn't counted twice).
 */
export const KINDS = { in: 'Income', live: 'Living', fun: 'Fun', save: 'Savings', give: 'Donations', skip: 'Not counted' };

const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Sorting rules are data (they name real shops), so they live with the private data and never in this repository. */
export function byRules(row, rules) {
  const r = rules.find((x) =>
    (!x.text || row.text.toLowerCase().includes(x.text.toLowerCase())) && (!x.who || x.who === row.who) &&
    (x.over === undefined || row.amount > x.over) && (x.upTo === undefined || row.amount <= x.upTo) &&
    (!x.days || x.days.includes(weekday(row.day))));
  return r ? r.cat : row.cat;
}

/** A category that was joined to another points to it, so nothing else has to be rewritten. */
export function settle(id, d) {
  for (let i = 0; i < 20; i++) { const to = d.cats.find((c) => c.id === id)?.joined; if (!to) return id; id = to; }
  return id;
}
/** What someone chose by hand always wins over the rules. */
export const catOf = (row, d) => settle(d.choices[row.id]?.cat ?? byRules(row, d.rules), d);
export const kindOf = (cat, d) => d.cats.find((c) => c.id === cat)?.kind ?? 'live';
export const monthsOf = (d) => [...new Set(d.rows.map((r) => r.month))].sort();

export const pick = (d, { who = '', month = '' } = {}) => d.rows.filter((r) => (!who || r.who === who) && (!month || r.month === month));

export function sums(rows, d) {
  const s = { in: 0, live: 0, fun: 0, save: 0, give: 0 };
  for (const r of rows) { const k = kindOf(catOf(r, d), d); if (k !== 'skip') s[k] += k === 'in' ? -r.amount : r.amount; }
  return { ...s, spent: s.live + s.fun, left: s.in - s.live - s.fun - s.save - s.give };
}

/** Totals by any label, largest first. */
export function totals(rows, label) {
  const t = new Map();
  for (const r of rows) { const l = label(r), x = t.get(l) ?? { label: l, sum: 0, count: 0 }; x.sum += r.amount; x.count++; t.set(l, x); }
  return [...t.values()].sort((a, b) => b.sum - a.sum);
}

/** Trip money: a share of what went into savings that can be reached, for the whole home together. */
export function tripMoney(d) {
  const open = new Set(d.funds.filter((f) => f.open).map((f) => f.id));
  return d.deposits.filter((x) => open.has(x.fund) && x.day >= d.trip.from).reduce((t, x) => t + x.amount, 0) * d.trip.share;
}

/** The same cover for the same person in two policies is worth a look. */
export function doubles(policies) {
  const seen = new Map();
  for (const p of policies) for (const c of p.covers) for (const w of p.people) { const k = `${w}|${c}`; seen.set(k, [...(seen.get(k) ?? []), p.id]); }
  return [...seen].filter(([, ids]) => ids.length > 1).map(([k, ids]) => ({ person: k.split('|')[0], cover: k.split('|')[1], ids }));
}

/** Rename a category, or join it to another by giving it the other's name. Returns the category's new record. */
export function rename(d, id, name) {
  const { id: _, ...cat } = d.cats.find((c) => c.id === id), to = d.cats.find((c) => c.name === name && c.id !== id && !c.joined);
  return to ? { ...cat, joined: to.id } : { ...cat, name };
}

/** One change is one record (a choice or a category), so two people can work at the same time. Returns new data. */
export function apply(d, { kind, id, value }) {
  if (kind === 'choices') return { ...d, choices: { ...d.choices, [id]: value } };
  const cat = { id, ...value };
  return { ...d, cats: d.cats.some((c) => c.id === id) ? d.cats.map((c) => (c.id === id ? cat : c)) : [...d.cats, cat] };
}

const HOME = { people: Array.isArray, rules: Array.isArray, questions: Array.isArray, funds: Array.isArray, deposits: Array.isArray, policies: Array.isArray,
  trip: (x) => Number.isFinite(x?.share) && typeof x?.from === 'string', updated: (x) => typeof x === 'string' };
const ID = /^[A-Za-z0-9_-]{1,80}$/, isText = (x, n = 300) => typeof x === 'string' && x.length <= n;
/**
 * Checks a file before any of it is saved, and says what it would do. `d` is what is there now, or null.
 * The file: {version: 1, home: {...}, cats: [...], rows: [...], choices: {...}}. Everything but the version may be left out later on.
 * A choice someone already made is kept, whatever the file says.
 */
export function checkImport(file, d) {
  const bad = (why) => { throw new Error(why); };
  if (file?.version !== 1) bad('This isn’t a data file for the finance page.');
  const { home = {}, cats = [], rows = [], choices = {} } = file;
  if (![cats, rows].every(Array.isArray) || [home, choices].some((x) => !x || typeof x !== 'object' || Array.isArray(x))) bad('The file isn’t built the right way.');
  for (const [k, v] of Object.entries(home)) if (!Object.hasOwn(HOME, k) || !HOME[k](v)) bad(`The field ${k} isn’t right.`);
  if (!d) for (const k of Object.keys(HOME)) if (!(k in home)) bad(`The first file also needs the field ${k}.`);
  const once = (list, what) => { const ids = new Set(); for (const x of list) { if (!ID.test(x?.id ?? '')) bad(`A ${what} has no proper id.`); if (ids.has(x.id)) bad(`The id ${x.id} is there twice.`); ids.add(x.id); } return ids; };
  const catIds = new Set([...once(cats, 'category'), ...(d?.cats ?? []).map((c) => c.id)]), rowIds = new Set([...once(rows, 'transaction'), ...(d?.rows ?? []).map((r) => r.id)]);
  const who = new Set((home.people ?? d?.people ?? []).map((p) => p.id));
  for (const c of cats) if (!isText(c.name, 80) || !c.name || !Object.hasOwn(KINDS, c.kind) || (c.joined && !catIds.has(c.joined))) bad(`The category ${c.id} isn’t right.`);
  for (const r of rows) if (!/^\d{4}-\d{2}-\d{2}$/.test(r.day) || !/^\d{4}-\d{2}$/.test(r.month) || !who.has(r.who) || !isText(r.text) || !isText(r.from) || !Number.isFinite(r.amount) || !catIds.has(r.cat)) bad(`The transaction ${r.id} isn’t right.`);
  for (const [id, c] of Object.entries(choices)) if (!rowIds.has(id) || !catIds.has(c?.cat) || (c.note !== undefined && !isText(c.note, 500))) bad(`The choice for ${id} isn’t right.`);
  for (const r of home.rules ?? []) if (!catIds.has(r.cat)) bad('A sorting rule points to a category that isn’t there.');
  for (const q of home.questions ?? []) if (!isText(q.ask, 600) || !(q.rows ?? [q.row]).every((id) => rowIds.has(id))) bad('A question points to a transaction that isn’t there.');
  for (const f of home.funds ?? []) if (!isText(f.name) || !who.has(f.who) || typeof f.open !== 'boolean' || (f.balance !== null && !Number.isFinite(f.balance))) bad(`The fund ${f.id} isn’t right.`);
  for (const x of [...(home.deposits ?? []), ...(home.policies ?? []).map((p) => ({ amount: p.month }))]) if (!Number.isFinite(x.amount)) bad('A deposit or a policy has no amount.');
  const had = new Set((d?.rows ?? []).map((r) => r.id)), kept = Object.fromEntries(Object.entries(choices).filter(([id]) => !d?.choices[id]));
  return { home, cats: cats.filter((c) => !d?.cats.some((x) => x.id === c.id)), rows, choices: kept, fresh: rows.filter((r) => !had.has(r.id)).length, again: rows.filter((r) => had.has(r.id)).length };
}
export function merge(d, x) {
  const base = d ?? { cats: [], rows: [], choices: {} }, rows = new Map([...base.rows, ...x.rows].map((r) => [r.id, r]));
  return { ...base, ...x.home, cats: [...base.cats, ...x.cats], rows: [...rows.values()], choices: { ...x.choices, ...base.choices } };
}

/** For a spreadsheet. A text that starts like a formula is kept as plain text. */
export function csv(rows, d) {
  const cell = (v) => { const s = typeof v === 'number' ? String(v) : String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&"); return `"${s.replaceAll('"', '""')}"`; };
  const name = (id) => d.cats.find((c) => c.id === id)?.name ?? id;
  return '\uFEFF' + [['Date', 'Month', 'Who', 'Description', 'Amount', 'Category', 'Source', 'Note'],
    ...rows.map((r) => [r.day, r.month, d.people.find((p) => p.id === r.who)?.name, r.text, r.amount, name(catOf(r, d)), r.from, d.choices[r.id]?.note])]
    .map((l) => l.map(cell).join(',')).join('\r\n');
}
