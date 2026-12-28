import { KINDS, apply, catOf, charges, csv, doubles, kindOf, monthsOf, pick, rename, sums, totals, tripMoney } from './logic.js';
import { isDemo, open, save, signIn } from './source.js';

/** Name, picture and the colour behind it, as the apps on the phone (home/2-index.html). The colours are in finance.css. */
const VIEWS = { all: ['Overview', '📊'], sort: ['Sort', '🏷️'], save: ['Savings', '🌱'], trip: ['Trips', '🧳'], cover: ['Insurance', '☂️'] };
const st = { view: 'all', who: '', month: '', cat: '', text: '', managing: false, drafts: {}, policy: '' };
let d = null, gate = null, late = false;

const $ = (id) => document.getElementById(id);
/** Every text goes in as text, never as HTML, because it comes from banks and from people. */
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.filter((x) => x != null && x !== false));
  return e;
}
const money = (n, cls = '') => el('span', { class: `m ${cls}` }, `${n < 0 ? '−' : ''}₪${Math.round(Math.abs(n)).toLocaleString('en-US')}`);
const card = (title, ...kids) => el('section', { class: 'card' }, el('h2', {}, title), ...kids);
/** The big card on top of a page: one number, and the smaller ones under it. */
const hero = (look, name, n, parts = [], note = '') => el('section', { class: `card hero ${look}` }, el('h2', {}, name), el('b', { class: 'big' }, money(n)), note && none(note),
  parts.length > 0 && el('div', { class: 'parts' }, ...parts.map(([t, x, cls]) => el('div', {}, el('small', {}, t), el('b', {}, money(x, cls))))));
const none = (text) => el('p', { class: 'mu' }, text);
const monthName = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
const dayName = (x) => new Date(`${x}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Shops and categories are often in Hebrew. Each keeps its own direction, so the English around it stays in order. */
const bdi = (text) => el('bdi', {}, text);
const dots = (...parts) => parts.filter(Boolean).flatMap((x, i) => [i ? ' · ' : '', bdi(x)]);
const tripName = (id) => cat(id).name.replace(/^\S+\s?[:–-]\s/, '');
/** Transactions and categories arrive separately, so a new category can be a moment late. */
const cat = (id) => d.cats.find((c) => c.id === id) ?? { id, name: '…', kind: 'live' };
const person = (id) => d.people.find((p) => p.id === id)?.name ?? '';
const wide = (e, share) => { e.style.width = `${Math.max(0, Math.min(100, share * 100))}%`; return e; };
const line = (name, value, small) => el('div', { class: 'line' }, el('span', {}, bdi(name), small && el('small', {}, ...dots(...small))), value);

let hush;
const say = (text) => { $('say').textContent = text; clearTimeout(hush); hush = setTimeout(() => { $('say').textContent = ''; }, 4000); };
/** Shown at once and then saved. If saving fails, what was there comes back. */
async function change(one, text) {
  if (!isDemo && !navigator.onLine) { say('You’re offline, so the change wasn’t saved.'); return draw(); }
  const before = d; d = apply(d, one); draw();
  try { await save(one); say(text); } catch { d = before; draw(); say('The change wasn’t saved. Try again.'); }
}
const choose = (row, id, note) => change({ kind: 'choices', id: row.id, value: { cat: id, ...(note ? { note } : {}) } }, `Saved: ${cat(id).name}`);
const live = () => d.cats.filter((c) => !c.joined);
const catSelect = (value, label, props = {}) => {
  const s = el('select', { 'aria-label': label, ...props });
  for (const [k, name] of Object.entries(KINDS)) { const L = live().filter((c) => c.kind === k); if (L.length) s.append(el('optgroup', { label: name }, ...L.map((c) => el('option', { value: c.id }, c.name)))); }
  s.value = value; return s;
};

const pages = {
  all() {
    const rows = pick(d, st), s = sums(rows, d), of = (...k) => rows.filter((r) => k.includes(kindOf(catOf(r, d), d)));
    const by = monthsOf(d).filter((m) => !st.month || m === st.month).map((m) => ({ m, s: sums(pick(d, { who: st.who, month: m }), d) }));
    const top = Math.max(1, ...by.flatMap(({ s: x }) => [x.in, x.live + x.fun + x.save + x.give]));
    const spent = totals(of('live', 'fun'), (r) => catOf(r, d)), most = spent[0]?.sum || 1;
    const list = (T, empty) => (T.length ? T.map((t) => line(t.label, money(t.sum))) : [none(empty)]);
    return [
      hero('sky', st.month ? `Spent in ${monthName(st.month)}` : 'Spent so far', s.spent, [['Came in', s.in], ['Saved', s.save], ['Donated', s.give], ...(st.who ? [['Left', s.left, s.left < 0 ? 'bad' : '']] : [])], 'Not counting savings and donations'),
      card('📅 Month by month',
        el('div', { class: 'key' }, ...['in', 'live', 'fun', 'save', 'give'].map((k) => el('span', { class: `k-${k}` }, KINDS[k]))),
        ...by.map(({ m, s: x }) => el('div', { class: 'mon', role: 'img', 'aria-label': `${monthName(m)}: income ${Math.round(x.in)}, living ${Math.round(x.live)}, fun ${Math.round(x.fun)}, savings ${Math.round(x.save)}, donations ${Math.round(x.give)}` },
          el('b', {}, monthName(m)), el('div', { class: 'bar' }, wide(el('i', { class: 'k-in' }), x.in / top)),
          el('div', { class: 'bar' }, ...['live', 'fun', 'save', 'give'].map((k) => wide(el('i', { class: `k-${k}` }), x[k] / top)))))),
      el('div', { class: 'two' },
        card('💸 Where the money goes', ...(spent.length ? spent.map((t) => el('button', { class: 'cat', onclick: () => { Object.assign(st, { view: 'sort', cat: t.label, text: '' }); draw(); scrollTo(0, 0); } },
          el('span', {}, bdi(cat(t.label).name), money(t.sum)), el('span', { class: `meter k-${kindOf(t.label, d)}` }, wide(el('i'), t.sum / most)))) : [none('Nothing spent in this period.')])),
        el('div', { class: 'stack' },
          card('🤝 Donations', ...list(totals(of('give'), (r) => r.text), 'No donations in this period.')),
          card('🏖️ Vacations', ...list(totals(rows.filter((r) => catOf(r, d).startsWith('trip-')), (r) => tripName(catOf(r, d))), 'No vacations in this period.')))),
      payslips(),
      sources(),
    ].filter(Boolean);
  },
  sort() {
    // A question can be about several transactions (the same shop again and again). It stays open until each of them has an answer.
    const open = d.questions.map((q) => ({ ...q, rows: (q.rows ?? [q.row]).map((id) => d.rows.find((r) => r.id === id)).filter((r) => r && !d.choices[r.id] && (!st.who || r.who === st.who)) })).filter((q) => q.rows.length);
    const holder = el('div');
    const list = () => {
      const t = st.text.trim().toLowerCase();
      const L = pick(d, st).filter((r) => (st.cat ? catOf(r, d) === st.cat : kindOf(catOf(r, d), d) !== 'skip') && (!t || `${r.text} ${cat(catOf(r, d)).name} ${Math.abs(r.amount)}`.toLowerCase().includes(t))).sort((a, b) => b.day.localeCompare(a.day));
      holder.replaceChildren(none(L.length === 1 ? '1 transaction' : `${L.length} transactions`), ...L.map((r) => el('div', { class: 'row' },
        el('span', {}, bdi(r.text), el('small', {}, ...dots(dayName(r.day), person(r.who), r.from, d.choices[r.id]?.note))),
        money(-r.amount, r.amount < 0 ? 'plus' : ''), catSelect(catOf(r, d), `Category: ${r.text}`, { onchange: (e) => choose(r, e.target.value, d.choices[r.id]?.note) }))));
    };
    const filter = el('select', { 'aria-label': 'Filter by category', onchange: (e) => { st.cat = e.target.value; list(); } }, el('option', { value: '' }, 'All categories'), ...live().map((c) => el('option', { value: c.id }, c.name)));
    filter.value = st.cat;
    const find = el('input', { type: 'search', dir: 'auto', placeholder: 'Search', 'aria-label': 'Search by name, category or amount', oninput: (e) => { st.text = e.target.value; list(); } }); find.value = st.text;
    list();
    return [
      open.length > 0 && card('🙋 We need your help', ...open.map((q) => {
        const was = st.drafts[q.id] ??= {}, s = catSelect(was.cat ?? catOf(q.rows[0], d), q.ask, { onchange: () => { was.cat = s.value; } }), note = el('input', { dir: 'auto', placeholder: 'Note (optional)', 'aria-label': 'Note', oninput: () => { was.note = note.value; } });
        note.value = was.note ?? '';
        return el('div', { class: 'ask' }, el('p', { dir: 'auto' }, el('b', {}, q.ask)), ...q.rows.map((x) => el('p', {}, ...dots(x.text, dayName(x.day)), ' · ', money(Math.abs(x.amount)))), s, note, el('button', { class: 'b', onclick: async () => { const [to, why] = [s.value, note.value.trim()]; for (const x of q.rows) await choose(x, to, why); } }, 'Save'));
      })),
      card('🧾 Transactions', el('div', { class: 'tools' }, find, filter), el('div', { class: 'tools' },
        el('button', { class: 'g', 'aria-expanded': String(st.managing), onclick: () => { st.managing = !st.managing; draw(); } }, 'Edit categories'),
        el('button', { class: 'g', onclick: download }, 'Download')), st.managing && manage(), holder),
    ].filter(Boolean);
  },
  save() {
    const F = d.funds.filter((f) => !st.who || f.who === st.who);
    const total = (open) => F.filter((f) => f.open === open).reduce((t, f) => t + f.balance, 0);
    const part = (title, open) => { const L = F.filter((f) => f.open === open); return card(title, ...(L.length ? L.map((f) => el('div', { class: 'item' }, line(f.name, Number.isFinite(f.balance) ? money(f.balance) : none('No report yet'), [person(f.who), Number.isFinite(f.year) && `${f.year}% this year`, f.asOf && `as of ${dayName(f.asOf)}`]),
      (f.facts?.length || f.note) && el('details', {}, el('summary', {}, 'Details'), ...(f.facts ?? []).map((x) => x.list ?? x).map(([n, v]) => el('p', { class: 'fact' }, el('small', {}, n), bdi(v))), f.note && el('p', { class: 'mu', dir: 'auto' }, f.note)))) : [none('No savings here.')])); };
    return [hero('leaf', '🌱 Active savings', total(true), [['Pension and study funds', total(false)]]), part('🔓 Active', true), part('🔐 Long term', false), d.tips?.length > 0 && card('🔎 Worth a look', ...d.tips.map((t) => el('p', { class: 'flag', dir: 'auto' }, t)))].filter(Boolean);
  },
  trip() {
    const T = totals(d.rows.filter((r) => catOf(r, d).startsWith('trip-')), (r) => tripName(catOf(r, d)));
    return [hero('rose', '🧳 Our trip money', tripMoney(d)), card('🏖️ Trips so far', ...T.map((t) => line(t.label, money(t.sum))))];
  },
  cover() {
    const name = (id) => d.policies.find((p) => p.id === id).name, month = d.policies.reduce((t, p) => t + p.month, 0);
    return [hero('dusk', '☂️ Insurance each month', month, [['Each year', month * 12]]),
      card('📄 Policies', ...doubles(d.policies).map((x) => el('p', { class: 'flag' }, '⚠️ Covered twice? ', bdi(x.person), ' has ', bdi(x.cover), ' in both ', bdi(name(x.ids[0])), ' and ', bdi(name(x.ids[1])), '.')),
        ...d.policies.map(policy))];
  },
};

function manage() {
  const name = el('input', { dir: 'auto', placeholder: 'New category', 'aria-label': 'Name of the new category' }), kind = el('select', { 'aria-label': 'Kind' }, ...Object.entries(KINDS).filter(([k]) => k !== 'skip').map(([k, n]) => el('option', { value: k }, n)), el('option', { value: 'trip' }, 'Vacation'));
  kind.value = 'live';
  const add = () => { const typed = name.value.trim(), trip = kind.value === 'trip', n = trip && typed ? `Trip: ${typed}` : typed; if (!n) return say('Give the category a name.'); if (live().some((c) => c.name === n)) return say('There is already a category with this name.');
    change({ kind: 'cats', id: `${trip ? 'trip' : 'c'}-${crypto.randomUUID()}`, value: { name: n, kind: trip ? 'fun' : kind.value, order: d.cats.length } }, `Added: ${n}`); };
  return el('div', { class: 'ask' }, none('Give a category the name of another one of the same kind, and the two become one.'), el('div', { class: 'edit' }, name, kind), el('button', { class: 'b', onclick: add }, 'Add'),
    ...live().filter((c) => c.kind !== 'skip').map((c) => { const i = el('input', { 'aria-label': `Name of ${c.name}`, dir: 'auto', onchange: () => { const n = i.value.trim(), other = live().find((x) => x.name === n && x.id !== c.id);
      if (!n || n === c.name) { i.value = c.name; return; } if (other && other.kind !== c.kind) { i.value = c.name; say('Only categories of the same kind can be joined.'); return; } if (st.cat === c.id && other) st.cat = other.id; change({ kind: 'cats', id: c.id, value: rename(d, c.id, n) }, other ? 'The two are one now.' : 'Renamed.'); } });
      i.value = c.name; return el('div', { class: 'edit' }, i, none(KINDS[c.kind])); }));
}
function download() {
  const a = el('a', { href: URL.createObjectURL(new Blob([csv(pick(d, st), d)], { type: 'text/csv' })), download: 'finance.csv' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** Where everything comes from, and how far it goes. */
const sources = () => d.sources?.length > 0 && card('🔄 Where the data comes from', ...d.sources.map((s) => line(s.name, el('span', { class: `pill ${s.state}` }, { yes: 'Up to date', part: 'Partly', no: 'Missing' }[s.state] ?? ''), [s.note])));
function payslips() {
  const L = (d.payslips ?? []).filter((p) => (!st.who || p.who === st.who) && (!st.month || p.month === st.month)); if (!L.length) return null;
  const t = (k) => L.reduce((a, p) => a + (p[k] ?? 0), 0);
  return card('💼 Payslips', el('div', { class: 'parts' }, ...[['Before tax', 'gross'], ['Taxes', 'tax'], ['Pension and study', 'saved'], ['After all', 'net']].map(([n, k]) => el('div', {}, el('small', {}, n), el('b', {}, money(t(k)))))),
    el('details', {}, el('summary', {}, 'Month by month'), ...L.toReversed().map((p) => el('div', { class: 'line' }, el('span', {}, `${monthName(p.month)} · `, bdi(person(p.who)), el('small', {}, 'Before tax ', money(p.gross), ' · taxes ', money(p.tax), p.extra > 0 && ' · reserve duty ', p.extra > 0 && money(p.extra))), money(p.net)))));
}
/** A policy: its price, what was really charged, and a form to correct it. */
function policy(p) {
  const C = charges(p, d), extra = C.reduce((t, c) => t + c.extra, 0);
  const form = () => {
    const price = el('input', { type: 'number', min: 0, step: '0.01', 'aria-label': 'Price a month' }), until = el('input', { type: 'date', 'aria-label': 'Renewal' }), covers = el('input', { dir: 'auto', 'aria-label': 'What it covers', placeholder: 'What it covers, with commas' }), note = el('input', { dir: 'auto', 'aria-label': 'Note', placeholder: 'Note' });
    price.value = p.month; until.value = p.until ?? ''; covers.value = p.covers.join(', '); note.value = p.note ?? '';
    return el('div', { class: 'ask' }, price, until, covers, note, el('button', { class: 'b', onclick: () => {
      const month = Number(price.value); if (!(month >= 0) || price.value === '') return say('Write a price, or 0.');
      const next = { ...p, month, guess: month === p.month ? !!p.guess : false, until: until.value, covers: covers.value.split(',').map((x) => x.trim()).filter(Boolean), note: note.value.trim() };
      st.policy = ''; change({ kind: 'policies', value: d.policies.map((x) => (x.id === p.id ? next : x)) }, 'Saved.');
    } }, 'Save'), el('button', { class: 'g', onclick: () => { st.policy = ''; draw(); } }, 'Cancel'));
  };
  return el('div', { class: 'item' }, line(p.name, money(p.month), [p.people.join(', '), p.covers.join(', '), p.guess && 'price is an estimate', p.until && `until ${dayName(p.until)}`]), p.note && el('p', { class: 'mu', dir: 'auto' }, p.note),
    st.policy === p.id ? form() : el('details', {}, el('summary', {}, C.length ? 'Charges' : 'No charges found'), ...C.toReversed().map((c) => el('div', { class: 'line' }, el('span', {}, monthName(c.month), c.extra > 0.5 && el('small', {}, 'Above the price: ', money(c.extra))), money(c.fixed + c.extra))),
      extra > 0.5 && none('Above the price is what using it cost, such as a share in a treatment.'), el('button', { class: 'g', onclick: () => { st.policy = p.id; draw(); } }, 'Edit')));
}
const GATES = {
  loading: () => [none('Loading…')],
  signin: () => [card('🔒 The household’s money', none('This page is private. Sign in with your Google account to open it.'), el('button', { class: 'b', onclick: enter }, 'Sign in with Google'))],
  denied: (g) => [card('This account can’t open the page', none(`${g.email} isn’t on the finance page’s list.`), el('a', { class: 'g', href: '../../home/#signout' }, 'Sign out'))],
  empty: () => [card('🌱 Nothing here yet', none('The first data is on its way. It appears here by itself.'))],
  error: () => [card('The data didn’t load', none('Check your connection and try again.'), el('button', { class: 'b', onclick: () => location.reload() }, 'Try again'))],
};
async function enter() { try { await signIn(); } catch (e) { if (!/popup-closed|cancelled-popup/.test(e?.code)) say('Signing in didn’t work. Try again.'); } }

function draw() {
  late = false;
  $('band').hidden = !!gate;
  $('fresh').textContent = !gate && d?.updated ? `Updated ${dayName(d.updated)}` : '';
  if (gate) { $('months').hidden = true; $('content').replaceChildren(...GATES[gate.is](gate)); return; }
  $('who').replaceChildren(...[...d.people, { id: '', name: 'Both' }].map((p) => el('button', { 'aria-pressed': String(st.who === p.id), onclick: () => { st.who = p.id; draw(); } }, p.name)));
  $('views').replaceChildren(...Object.entries(VIEWS).map(([k, [n, icon]]) => el('button', { class: `v-${k}`, 'aria-current': st.view === k ? 'page' : undefined, onclick: () => { st.view = k; st.cat = ''; st.text = ''; draw(); } }, el('i', { 'aria-hidden': 'true' }, icon), n)));
  $('who').hidden = ['trip', 'cover'].includes(st.view); // these two are always for the whole home
  $('months').hidden = !['all', 'sort'].includes(st.view);
  $('months').replaceChildren(...['', ...monthsOf(d)].map((m) => el('button', { 'aria-pressed': String(st.month === m), onclick: () => { st.month = m; draw(); } }, m ? monthName(m) : 'All')));
  $('content').replaceChildren(...pages[st.view]());
}
$('demo').hidden = !isDemo;
// News from the other person waits while someone here is in the middle of a field.
const busy = () => $('content').contains(document.activeElement) && document.activeElement.matches('input,select');
$('content').addEventListener('focusout', () => setTimeout(() => { if (late && !busy()) draw(); }));
open({
  data: (next) => { const was = gate; d = next; gate = null; if (!was && busy()) late = true; else draw(); },
  gate: (is, more = {}) => { if (is !== 'error' || !d) { d = null; gate = { is, ...more }; draw(); } else say('The connection stopped. What you see may be out of date.'); },
}).catch(() => { gate = { is: 'error' }; draw(); });
