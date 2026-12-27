/**
 * The sums and rules behind the finance dashboard. No page code and no data in here, so scripts/check-finance.ts can test it.
 * An amount is positive when money goes out and negative when it comes in.
 * Kinds of category: in, live, fun, save, give, skip (a card bill whose purchases are listed one by one, so it isn't counted twice).
 */
export const KINDS = { in: 'הכנסה', live: 'חיים', fun: 'בילויים', save: 'חיסכון', give: 'תרומה', skip: 'לא נספר' };

const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Sorting rules are data (they name real shops), so they live with the private data and never in this repository. */
export function byRules(row, rules) {
  const r = rules.find((x) =>
    (!x.text || row.text.toLowerCase().includes(x.text.toLowerCase())) && (!x.who || x.who === row.who) &&
    (x.over === undefined || row.amount > x.over) && (x.upTo === undefined || row.amount <= x.upTo) &&
    (!x.days || x.days.includes(weekday(row.day))));
  return r ? r.cat : row.cat;
}

/** What someone chose by hand always wins over the rules. */
export const catOf = (row, d) => d.choices[row.id]?.cat ?? byRules(row, d.rules);
export const kindOf = (cat, d) => d.cats.find((c) => c.id === cat)?.kind ?? 'live';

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

/** Rename a category, or join two by giving one the other's name. Returns new data. */
export function rename(d, id, name) {
  const to = d.cats.find((c) => c.name === name && c.id !== id);
  if (!to) return { ...d, cats: d.cats.map((c) => (c.id === id ? { ...c, name } : c)) };
  const move = (o) => (o.cat === id ? { ...o, cat: to.id } : o);
  return { ...d, cats: d.cats.filter((c) => c.id !== id), rows: d.rows.map(move), rules: d.rules.map(move),
    choices: Object.fromEntries(Object.entries(d.choices).map(([k, v]) => [k, move(v)])) };
}

/** For a spreadsheet. A text that starts like a formula is kept as plain text. */
export function csv(rows, d) {
  const cell = (v) => { const s = typeof v === 'number' ? String(v) : String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&"); return `"${s.replaceAll('"', '""')}"`; };
  const name = (id) => d.cats.find((c) => c.id === id)?.name ?? id;
  return '\uFEFF' + [['תאריך', 'חודש', 'מי', 'תיאור', 'סכום', 'קטגוריה', 'מקור', 'הערה'],
    ...rows.map((r) => [r.day, r.month, d.people.find((p) => p.id === r.who)?.name, r.text, r.amount, name(catOf(r, d)), r.from, d.choices[r.id]?.note])]
    .map((l) => l.map(cell).join(',')).join('\r\n');
}
