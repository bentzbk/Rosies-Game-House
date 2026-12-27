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

/** Trip money: a share of what went into savings that can be reached. `base` is from the reports, and since `live.from` it follows the transactions. */
export function tripMoney(d) {
  const { share, base, live } = d.trip, words = live.words;
  return (base.reduce((t, x) => t + x.amount, 0) + d.rows.filter((r) => r.who === live.who && r.day >= live.from && kindOf(catOf(r, d), d) === 'save' && words.some((w) => r.text.includes(w)))
    .reduce((t, r) => t + r.amount, 0)) * share;
}

const pattern = (text) => { try { return text ? new RegExp(text) : null; } catch { return null; } };
/** What was really charged for a policy, month by month: up to its price is the policy, anything above it (or found by `usage`) is what using it cost. */
export function charges(policy, d) {
  const own = pattern(policy.match), use = pattern(policy.usage), by = new Map();
  for (const r of d.rows) {
    if (policy.who && r.who !== policy.who || kindOf(catOf(r, d), d) === 'skip') continue;
    const mine = own?.test(r.text), used = !mine && use?.test(r.text); if (!mine && !used) continue;
    const x = by.get(r.month) ?? { month: r.month, paid: 0, used: 0 }; x[mine ? 'paid' : 'used'] += r.amount; by.set(r.month, x);
  }
  return [...by.values()].sort((a, b) => a.month.localeCompare(b.month)).map(({ month, paid, used }) => { const fixed = Math.min(paid, policy.month || paid); return { month, fixed, extra: paid - fixed + used }; });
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
  if (kind === 'policies') return { ...d, policies: value };
  const cat = { id, ...value };
  return { ...d, cats: d.cats.some((c) => c.id === id) ? d.cats.map((c) => (c.id === id ? cat : c)) : [...d.cats, cat] };
}

const HOME = { people: Array.isArray, rules: Array.isArray, questions: Array.isArray, funds: Array.isArray, policies: Array.isArray,
  trip: (x) => Number.isFinite(x?.share) && Array.isArray(x?.base) && x.base.every((b) => Number.isFinite(b.amount)) && Array.isArray(x?.live?.words) && typeof x.live.from === 'string', updated: (x) => typeof x === 'string' };
/** These may be missing. */
const MORE = { payslips: Array.isArray, sources: Array.isArray, tips: Array.isArray };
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
  for (const [k, v] of Object.entries(home)) if (!(Object.hasOwn(HOME, k) ? HOME[k](v) : Object.hasOwn(MORE, k) && MORE[k](v))) bad(`The field ${k} isn’t right.`);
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
  for (const p of home.policies ?? []) if (!isText(p.name) || !Number.isFinite(p.month) || ![p.people, p.covers].every(Array.isArray)) bad(`The policy ${p.id} isn’t right.`);
  for (const p of home.payslips ?? []) if (!who.has(p.who) || !['gross', 'tax', 'saved', 'net'].every((k) => Number.isFinite(p[k]))) bad(`The payslip of ${p.month} isn’t right.`);
  const had = new Set((d?.rows ?? []).map((r) => r.id)), kept = Object.fromEntries(Object.entries(choices).filter(([id]) => !d?.choices[id]));
  return { home, cats: cats.filter((c) => !d?.cats.some((x) => x.id === c.id)), rows, choices: kept, fresh: rows.filter((r) => !had.has(r.id)).length, again: rows.filter((r) => had.has(r.id)).length };
}
/** The rows as they are stored: one record a month, so opening the page reads a handful of records and not every transaction. */
export function byMonth(rows) {
  const m = new Map();
  for (const { month, ...r } of rows) m.set(month, [...(m.get(month) ?? []), r]);
  return m;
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
