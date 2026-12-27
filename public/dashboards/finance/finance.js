import { KINDS, apply, catOf, checkImport, csv, doubles, kindOf, merge, monthsOf, pick, rename, sums, totals, tripMoney } from './logic.js';
import { isDemo, open, save, saveImport, signIn } from './source.js';

/** Name, picture and the colour behind it, as the apps on the phone (home/2-index.html). The colours are in finance.css. */
const VIEWS = { all: ['סקירה', '📊'], sort: ['מיון', '🏷️'], save: ['חסכונות', '🌱'], trip: ['טיולים', '🧳'], cover: ['ביטוחים', '☂️'] };
const st = { view: 'all', who: '', month: '', cat: '', text: '', managing: false, drafts: {} };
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
const monthName = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('he-IL', { month: 'long', timeZone: 'UTC' });
const dayName = (x) => x.split('-').reverse().join('.');
const cat = (id) => d.cats.find((c) => c.id === id);
const person = (id) => d.people.find((p) => p.id === id)?.name ?? '';
const wide = (e, share) => { e.style.width = `${Math.max(0, Math.min(100, share * 100))}%`; return e; };
const line = (name, value, small) => el('div', { class: 'line' }, el('span', {}, name, small && el('small', {}, small)), value);

let hush;
const say = (text) => { $('say').textContent = text; clearTimeout(hush); hush = setTimeout(() => { $('say').textContent = ''; }, 4000); };
/** Shown at once and then saved. If saving fails, what was there comes back. */
async function change(one, text) {
  if (!isDemo && !navigator.onLine) { say('אין חיבור לאינטרנט, אז השינוי לא נשמר.'); return draw(); }
  const before = d; d = apply(d, one); draw();
  try { await save(one); say(text); } catch { d = before; draw(); say('השינוי לא נשמר. נסו שוב.'); }
}
const choose = (row, id, note) => change({ kind: 'choices', id: row.id, value: { cat: id, ...(note ? { note } : {}) } }, `נשמר: ${cat(id).name}`);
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
      hero('sky', st.month ? `יצא ב${monthName(st.month)}` : 'יצא עד עכשיו', s.spent, [['נכנס', s.in], ['נחסך', s.save], ['נתרם', s.give], ...(st.who ? [['נשאר', s.left, s.left < 0 ? 'bad' : '']] : [])], 'הוצאות, בלי חיסכון ותרומות'),
      card('📅 חודש אחרי חודש',
        el('div', { class: 'key' }, ...['in', 'live', 'fun', 'save', 'give'].map((k) => el('span', { class: `k-${k}` }, k === 'in' ? 'הכנסות' : k === 'give' ? 'תרומות' : KINDS[k]))),
        ...by.map(({ m, s: x }) => el('div', { class: 'mon', role: 'img', 'aria-label': `${monthName(m)}: הכנסות ${Math.round(x.in)}, חיים ${Math.round(x.live)}, בילויים ${Math.round(x.fun)}, חיסכון ${Math.round(x.save)}, תרומות ${Math.round(x.give)}` },
          el('b', {}, monthName(m)), el('div', { class: 'bar' }, wide(el('i', { class: 'k-in' }), x.in / top)),
          el('div', { class: 'bar' }, ...['live', 'fun', 'save', 'give'].map((k) => wide(el('i', { class: `k-${k}` }), x[k] / top)))))),
      el('div', { class: 'two' },
        card('💸 לאן הולך הכסף', ...(spent.length ? spent.map((t) => el('button', { class: 'cat', onclick: () => { Object.assign(st, { view: 'sort', cat: t.label, text: '' }); draw(); scrollTo(0, 0); } },
          el('span', {}, cat(t.label).name, money(t.sum)), el('span', { class: `meter k-${kindOf(t.label, d)}` }, wide(el('i'), t.sum / most)))) : [none('אין הוצאות בתקופה הזו.')])),
        el('div', { class: 'stack' },
          card('🤝 תרומות לפי מקבל', ...list(totals(of('give'), (r) => r.text), 'אין תרומות בתקופה הזו.')),
          card('🏖️ חופשות', ...list(totals(rows.filter((r) => catOf(r, d).startsWith('trip-')), (r) => cat(catOf(r, d)).name.replace('חופשה: ', '')), 'אין הוצאות על חופשות בתקופה הזו.')))),
      importCard(),
    ];
  },
  sort() {
    const open = d.questions.map((q) => ({ ...q, row: d.rows.find((r) => r.id === q.row) })).filter((q) => q.row && !d.choices[q.row.id] && (!st.who || q.row.who === st.who));
    const holder = el('div');
    const list = () => {
      const t = st.text.trim().toLowerCase();
      const L = pick(d, st).filter((r) => (st.cat ? catOf(r, d) === st.cat : kindOf(catOf(r, d), d) !== 'skip') && (!t || `${r.text} ${cat(catOf(r, d)).name} ${Math.abs(r.amount)}`.toLowerCase().includes(t))).sort((a, b) => b.day.localeCompare(a.day));
      holder.replaceChildren(none(`${L.length} תנועות`), ...L.map((r) => el('div', { class: 'row' },
        el('span', {}, r.text, el('small', {}, `${dayName(r.day)} · ${person(r.who)} · ${r.from}${d.choices[r.id]?.note ? ` · ${d.choices[r.id].note}` : ''}`)),
        money(-r.amount, r.amount < 0 ? 'plus' : ''), catSelect(catOf(r, d), `קטגוריה: ${r.text}`, { onchange: (e) => choose(r, e.target.value, d.choices[r.id]?.note) }))));
    };
    const filter = el('select', { 'aria-label': 'סינון לפי קטגוריה', onchange: (e) => { st.cat = e.target.value; list(); } }, el('option', { value: '' }, 'כל הקטגוריות'), ...live().map((c) => el('option', { value: c.id }, c.name)));
    filter.value = st.cat;
    const find = el('input', { type: 'search', placeholder: 'חיפוש שם או סכום', 'aria-label': 'חיפוש', oninput: (e) => { st.text = e.target.value; list(); } }); find.value = st.text;
    list();
    return [
      open.length > 0 && card('🙋 צריך את העזרה שלכם', ...open.map((q) => {
        const was = st.drafts[q.id] ??= {}, s = catSelect(was.cat ?? catOf(q.row, d), q.ask, { onchange: () => { was.cat = s.value; } }), note = el('input', { placeholder: 'הערה (לא חובה)', 'aria-label': 'הערה', oninput: () => { was.note = note.value; } });
        note.value = was.note ?? '';
        return el('div', { class: 'ask' }, el('p', {}, el('b', {}, q.ask)), el('p', {}, `${q.row.text} · ${dayName(q.row.day)} · `, money(Math.abs(q.row.amount))), s, note, el('button', { class: 'b', onclick: () => choose(q.row, s.value, note.value.trim()) }, 'שמירה'));
      })),
      card('🧾 תנועות', el('div', { class: 'tools' }, find, filter), el('div', { class: 'tools' },
        el('button', { class: 'g', 'aria-expanded': String(st.managing), onclick: () => { st.managing = !st.managing; draw(); } }, 'ניהול קטגוריות'),
        el('button', { class: 'g', onclick: download }, 'הורדה לאקסל (CSV)')), st.managing && manage(), holder),
    ].filter(Boolean);
  },
  save() {
    const F = d.funds.filter((f) => !st.who || f.who === st.who);
    const total = (open) => F.filter((f) => f.open === open).reduce((t, f) => t + f.balance, 0);
    const part = (title, open) => { const L = F.filter((f) => f.open === open); return card(title, ...(L.length ? L.map((f) => line(f.name, el('span', {}, money(f.balance)), `${person(f.who)} · תשואה מתחילת השנה ${f.year}% · נכון ל-${dayName(f.asOf)}`)) : [none('אין כאן חסכונות.')])); };
    return [hero('leaf', '🌱 חסכונות פעילים', total(true), [['פנסיה והשתלמות', total(false)]]), part('🔓 פעילים', true), part('🔐 לטווח ארוך', false)];
  },
  trip() {
    const T = totals(d.rows.filter((r) => catOf(r, d).startsWith('trip-')), (r) => cat(catOf(r, d)).name.replace('חופשה: ', ''));
    return [hero('rose', '🧳 כמה כסף יש לנו לטיולים', tripMoney(d)), card('🏖️ הטיולים עד עכשיו', ...T.map((t) => line(t.label, money(t.sum))))];
  },
  cover() {
    const name = (id) => d.policies.find((p) => p.id === id).name, month = d.policies.reduce((t, p) => t + p.month, 0);
    return [hero('dusk', '☂️ ביטוחים בחודש', month, [['בשנה', month * 12]]),
      card('📄 הפוליסות', ...doubles(d.policies).map((x) => el('p', { class: 'flag' }, `⚠️ כדאי לבדוק כפל: ${x.cover} עבור ${x.person} מופיע גם ב${name(x.ids[0])} וגם ב${name(x.ids[1])}.`)),
        ...d.policies.map((p) => line(p.name, el('span', {}, money(p.month)), `${p.people.join(', ')} · ${p.covers.join(', ')} · עד ${dayName(p.until)}`)))];
  },
};

function manage() {
  const name = el('input', { placeholder: 'קטגוריה חדשה', 'aria-label': 'שם הקטגוריה החדשה' }), kind = el('select', { 'aria-label': 'סוג' }, ...Object.entries(KINDS).filter(([k]) => k !== 'skip').map(([k, n]) => el('option', { value: k }, n)), el('option', { value: 'trip' }, 'חופשה'));
  kind.value = 'live';
  const add = () => { const typed = name.value.trim(), trip = kind.value === 'trip', n = trip && typed ? `חופשה: ${typed}` : typed; if (!n) return say('צריך לכתוב שם לקטגוריה.'); if (live().some((c) => c.name === n)) return say('כבר יש קטגוריה בשם הזה.');
    change({ kind: 'cats', id: `${trip ? 'trip' : 'c'}-${crypto.randomUUID()}`, value: { name: n, kind: trip ? 'fun' : kind.value, order: d.cats.length } }, `נוספה: ${n}`); };
  return el('div', { class: 'ask' }, none('אם נותנים לקטגוריה שם של קטגוריה אחרת מאותו סוג, השתיים מתאחדות.'), el('div', { class: 'edit' }, name, kind), el('button', { class: 'b', onclick: add }, 'הוספה'),
    ...live().filter((c) => c.kind !== 'skip').map((c) => { const i = el('input', { 'aria-label': `שם הקטגוריה ${c.name}`, onchange: () => { const n = i.value.trim(), other = live().find((x) => x.name === n && x.id !== c.id);
      if (!n || n === c.name) { i.value = c.name; return; } if (other && other.kind !== c.kind) { i.value = c.name; say('אפשר לאחד רק קטגוריות מאותו סוג.'); return; } if (st.cat === c.id && other) st.cat = other.id; change({ kind: 'cats', id: c.id, value: rename(d, c.id, n) }, other ? 'הקטגוריות אוחדו.' : 'השם שונה.'); } });
      i.value = c.name; return el('div', { class: 'edit' }, i, none(KINDS[c.kind])); }));
}
function download() {
  const a = el('a', { href: URL.createObjectURL(new Blob([csv(pick(d, st), d)], { type: 'text/csv' })), download: 'finance.csv' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** Reads a file, says what is in it, and saves only after a yes. */
function importCard() {
  const box = el('div'), file = el('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'קובץ נתונים', onchange: async () => {
    if (!file.files[0]) return;
    try {
      const x = checkImport(JSON.parse(await file.files[0].text()), d), s = sums(x.rows, merge(d, x));
      const go = el('button', { class: 'b', onclick: async () => {
        go.disabled = true; go.textContent = 'שומר…';
        try { await saveImport(x); if (isDemo) { d = merge(d, x); gate = null; } if (!gate) draw(); say('הנתונים נשמרו.'); } catch { go.disabled = false; go.textContent = 'ניסיון נוסף'; say('השמירה נעצרה באמצע. אפשר לנסות שוב עם אותו קובץ.'); }
      } }, 'שמירה');
      box.replaceChildren(el('div', { class: 'ask' }, el('p', {}, `${x.fresh} תנועות חדשות, ${x.again} תנועות שיתעדכנו, ${x.cats.length} קטגוריות חדשות.`),
        line('הכנסות בקובץ', money(s.in)), line('הוצאות בקובץ', money(s.spent)), line('חיסכון בקובץ', money(s.save)), line('תרומות בקובץ', money(s.give)), none('מה שכבר מיינתם ידנית לא ישתנה.'), go));
    } catch (e) { box.replaceChildren(el('p', { class: 'flag' }, e instanceof SyntaxError ? 'הקובץ לא נקרא. צריך קובץ JSON.' : e.message)); }
  } });
  return card(d ? '📥 עדכון נתונים' : '📥 הנתונים הראשונים', file, box);
}
const GATES = {
  loading: () => [none('טוען…')],
  signin: () => [card('🔒 הכספים של הבית', none('העמוד הזה פרטי. נכנסים עם חשבון הגוגל שלכם.'), el('button', { class: 'b', onclick: enter }, 'כניסה עם גוגל'))],
  denied: (g) => [card('אין לחשבון הזה גישה', none(`${g.email} לא ברשימה של עמוד הכספים.`), el('a', { class: 'g', href: '../../home/#signout' }, 'יציאה מהחשבון'))],
  empty: () => [importCard()],
  error: () => [card('הנתונים לא נטענו', none('בדקו את החיבור לאינטרנט ונסו שוב.'), el('button', { class: 'b', onclick: () => location.reload() }, 'ניסיון נוסף'))],
};
async function enter() { try { await signIn(); } catch (e) { if (!/popup-closed|cancelled-popup/.test(e?.code)) say('הכניסה לא הצליחה. נסו שוב.'); } }

function draw() {
  late = false;
  $('band').hidden = !!gate;
  $('fresh').textContent = !gate && d?.updated ? `עודכן ${dayName(d.updated)}` : '';
  if (gate) { $('months').hidden = true; $('content').replaceChildren(...GATES[gate.is](gate)); return; }
  $('who').replaceChildren(...[...d.people, { id: '', name: 'ביחד' }].map((p) => el('button', { 'aria-pressed': String(st.who === p.id), onclick: () => { st.who = p.id; draw(); } }, p.name)));
  $('views').replaceChildren(...Object.entries(VIEWS).map(([k, [n, icon]]) => el('button', { class: `v-${k}`, 'aria-current': st.view === k ? 'page' : undefined, onclick: () => { st.view = k; st.cat = ''; st.text = ''; draw(); } }, el('i', { 'aria-hidden': 'true' }, icon), n)));
  $('who').hidden = ['trip', 'cover'].includes(st.view); // these two are always for the whole home
  $('months').hidden = !['all', 'sort'].includes(st.view);
  $('months').replaceChildren(...['', ...monthsOf(d)].map((m) => el('button', { 'aria-pressed': String(st.month === m), onclick: () => { st.month = m; draw(); } }, m ? monthName(m) : 'הכול')));
  $('content').replaceChildren(...pages[st.view]());
}
$('demo').hidden = !isDemo;
// News from the other person waits while someone here is in the middle of a field.
const busy = () => $('content').contains(document.activeElement) && document.activeElement.matches('input,select');
$('content').addEventListener('focusout', () => setTimeout(() => { if (late && !busy()) draw(); }));
open({
  data: (next) => { const was = gate; d = next; gate = null; if (!was && busy()) late = true; else draw(); },
  gate: (is, more = {}) => { if (is !== 'error' || !d) { d = null; gate = { is, ...more }; draw(); } else say('החיבור נעצר. מה שמוצג אולי לא מעודכן.'); },
}).catch(() => { gate = { is: 'error' }; draw(); });
