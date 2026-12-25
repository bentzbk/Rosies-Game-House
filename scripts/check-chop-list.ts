/**
 * Chop List check, with made-up items only:
 * - every item flies up at least once, whatever the list's length and however badly it is played;
 * - what got away the last time is what the end screen shows, and nothing is lost between the two lists;
 * - round 3 mixes in things that aren't on the list and don't look like anything on it, and only those cost points;
 * - names stay on the board, blanks and repeats are dropped, English and Hebrew find the right drawing;
 * - only open rows of the Shopping list are read, and the file that reads them has no way to write.
 */
import { readFileSync } from 'node:fs';
import { PRACTICE, decoysFor, kindOf, seeded, toItems, type Item } from '../src/games/chop-list/list';
import { Sim, segDist, type SimEvent } from '../src/games/chop-list/sim';
import { DRAW } from '../src/games/chop-list/art';
import { openItems, problemOf } from '../src/games/chop-list/household';
import { KIDS_GAME_IDS } from '../src/shared/kidsMode';

let fail = 0;
const ok = (cond: unknown, msg: string) => { if (!cond) { console.error('FAIL ' + msg); fail++; } };

// ---- words and drawings
const want: [string, string][] = [
  ['Tomatoes', 'tomato'], ['cherry tomatoes x2', 'grapes|tomato'], ['Tomato paste', 'can'], ['Orange juice', 'juice'], ['oranges', 'orange'], ['Toilet paper', 'roll'], ['Peanut butter', 'jar'], ['butter', 'butter'],
  ['Eggplant', 'eggplant'], ['12 eggs', 'eggs'], ['Corn flakes', 'cereal'], ['Olive oil', 'oil'], ['olives', 'jar'], ['Black pepper', 'shaker'], ['red pepper', 'pepper'], ['Milk 3%', 'milk'], ['Coconut milk', 'can'], ['Dog food', 'pet'], ['Steak', 'meat'], ['Tea', 'tea'], ['Bread rolls', 'bread'],
  ['עגבניות', 'tomato'], ['רסק עגבניות', 'can'], ['מיץ תפוזים', 'juice'], ['תפוחי אדמה', 'potato'], ['תפוחים', 'apple'], ['נייר טואלט', 'roll'], ['חלב 3%', 'milk'], ['ביצים L', 'eggs'], ['שמן זית', 'oil'], ['פלפל שחור', 'shaker'], ['גמבה', 'pepper'], ['תה', 'tea'], ['תותים', 'strawberry'],
  ['סבון כלים', 'soap'], ['אוכל לכלבה', 'pet'], ['קפה', 'coffee'], ['גבינה צהובה', 'cheese'], ['לחם', 'bread'], ['נרות', 'candle'], ['במבה', 'chips'], ['and something nobody expected', 'parcel'], ['משהו אחר לגמרי', 'parcel'],
];
for (const [text, kinds] of want) ok(kinds.split('|').includes(kindOf(text)), `"${text}" is drawn as ${kindOf(text)}, expected ${kinds}`);
for (const [en, he] of PRACTICE) { ok(kindOf(en) !== 'parcel' && kindOf(en) === kindOf(he), `practice item ${en} / ${he} gets two drawings: ${kindOf(en)}, ${kindOf(he)}`); }
const cleaned = toItems([' Milk ', 'milk', '', '   ', null, 7, 'Bread\n(brown)', '\u202eחלב']);
ok(cleaned.length === 3 && cleaned[0].text === 'Milk' && cleaned[1].text === 'Bread (brown)' && cleaned[2].text === 'חלב', 'blanks, repeats and stray characters');

// ---- reading the list
const rows = [
  { type: 'list', list: 'Shopping', text: 'Pretend plums', done: false, who: 'A' }, { type: 'list', list: 'Shopping', text: 'Bought already', done: true },
  { type: 'list', list: 'Home', text: 'Fix the shelf', done: false }, { type: 'bill', text: 'A bill', done: false }, { type: 'list', list: 'Shopping', text: '  ', done: false }, { type: 'list', list: 'Shopping', done: false },
  { type: 'list', list: 'Shopping', text: 'שזיפים' },
];
ok(JSON.stringify(openItems(rows)) === JSON.stringify(['Pretend plums', 'שזיפים']), 'only open Shopping rows are read');
ok(problemOf('auth/popup-closed-by-user') === undefined && problemOf('auth/popup-blocked') === 'blocked' && problemOf('auth/unauthorized-domain') === 'site' && problemOf('x') === 'failed', 'sign-in problems');
const reader = readFileSync(new URL('../src/games/chop-list/household.ts', import.meta.url), 'utf8');
ok(!/\b(addDoc|setDoc|updateDoc|deleteDoc|writeBatch|runTransaction|localStorage|console\.)/.test(reader), 'the reader has no call that writes, saves or logs');
ok(!KIDS_GAME_IDS.has('chop-list'), 'kids mode never asks for the household sign-in');

// ---- whole games
type Player = (s: Sim, rnd: () => number) => void;
const cutAll: Player = (s) => { for (const f of s.flyers) if (f.t > f.dur * 0.35 && !f.decoy) { const p = s.pos(f); s.slash(p.x - 60, p.y, p.x + 60, p.y + 4); s.endSwipe(); } };
const cutEverything: Player = (s) => { for (const f of s.flyers) if (f.t > f.dur * 0.35) { const p = s.pos(f); s.slash(p.x - 60, p.y, p.x + 60, p.y + 4); s.endSwipe(); } };
const nothing: Player = () => {};
const clumsy: Player = (s, rnd) => { if (rnd() < 0.05) { const x = rnd() * s.w, y = rnd() * s.h; s.slash(x - 80, y, x + 80, y + 30); s.endSwipe(); } };

const made = (n: number) => toItems(Array.from({ length: n }, (_, i) => (i % 3 ? PRACTICE[i % PRACTICE.length][i % 2] + ` ${i}` : `Made-up thing ${i}`)));
let longest = 0;
function run(items: Item[], w: number, h: number, seed: number, play: Player) {
  const s = new Sim(items, w, h, seed), rnd = seeded(seed + 99), ev: SimEvent[] = [];
  let time = 0;
  const flew = new Map<number, number>();
  while (s.phase !== 'done' && time < 900) {
    s.step(1 / 60); time += 1 / 60; play(s, rnd);
    for (const e of s.events.splice(0)) { ev.push(e); if (e.type === 'launch') flew.set(e.f.item.id, (flew.get(e.f.item.id) ?? 0) + 1); }
    for (const f of s.flyers) {
      const p = s.pos(f);
      if (p.x - f.room / 2 < 0 || p.x + f.room / 2 > w) { ok(false, `a name leaves the side of a ${w}x${h} board (${items.length} items)`); return { s, ev, flew, time }; }
      // side by side near the top, where names are read, no two may touch
      if (f.t > f.dur * 0.42 && f.t < f.dur * 0.6) for (const g of s.flyers) if (g !== f && g.t > g.dur * 0.42 && g.t < g.dur * 0.6 && Math.abs(s.pos(g).x - p.x) < f.room - 6) { ok(false, `two names overlap on a ${w}x${h} board (${items.length} items, round ${f.round + 1})`); return { s, ev, flew, time }; }
      if (p.y - s.size * 0.5 * p.scale < 40) { ok(false, `a drawing goes under the score on a ${w}x${h} board`); return { s, ev, flew, time }; }
    }
  }
  ok(s.phase === 'done', `game ends (${items.length} items, ${w}x${h}, seed ${seed})`);
  longest = Math.max(longest, time);
  return { s, ev, flew, time };
}
for (const [w, h] of [[320, 568], [390, 760], [430, 900], [760, 360], [1280, 720]])
  for (const n of [1, 2, 3, 7, 12, 25, 60])
    for (const [name, play] of [['perfect', cutAll], ['everything', cutEverything], ['asleep', nothing], ['clumsy', clumsy]] as const) {
      const items = made(n), { s, ev, flew, time } = run(items, w, h, n * 7 + w, play);
      const at = `${name}, ${n} items, ${w}x${h}`;
      ok(items.every((i) => (flew.get(i.id) ?? 0) >= 1 && s.shown.has(i.id)), `every item flies (${at})`);
      ok(s.got.length + s.missed.length === n, `the end screen holds the whole list (${at})`);
      const rounds = ev.filter((e) => e.type === 'round').length; ok(rounds === 3, `three rounds (${at})`);
      const lastWord = new Map<number, boolean>();
      for (const e of ev) if (e.type === 'cut') lastWord.set(e.f.item.id, true); else if (e.type === 'drop' && !e.f.decoy) lastWord.set(e.f.item.id, false);
      ok(items.every((i) => lastWord.get(i.id) === s.got.includes(i)), `got and missed follow the last throw (${at})`);
      const decoys = ev.filter((e) => e.type === 'launch' && e.f.decoy);
      ok(decoys.length >= 4 && decoys.every((e) => e.type === 'launch' && e.f.round === 2 && !items.some((i) => i.kind === e.f.item.kind || i.text === e.f.item.text)), `look-alikes stay off the board (${at})`);
      if (name === 'perfect') { ok(!s.missed.length && s.wrong === 0 && s.score > 0, `a perfect game misses nothing (${at})`); if (w === 390) console.log(`ok   ${String(n).padStart(2)} items: perfect game ${time.toFixed(0)} s, score ${s.score}`); }
      if (name === 'asleep') ok(!s.got.length && s.score === 0 && items.every((i) => (flew.get(i.id) ?? 0) >= 2), `a dropped item comes round again (${at})`);
      if (name === 'everything') ok(s.wrong === decoys.length, `cutting what isn't on the list counts as wrong (${at})`);
    }
// two at once in one swipe pay extra, once
{
  const s = new Sim(made(12), 390, 760, 5);
  while (s.flyers.filter((f) => f.t > 0.6).length < 2) s.step(1 / 60);
  const [a, b] = s.flyers.map((f) => s.pos(f)); s.events.length = 0;
  s.slash(a.x, a.y, b.x, b.y); s.endSwipe(); s.endSwipe();
  ok(s.events.filter((e) => e.type === 'combo').length === 1 && s.bestCombo === 2 && s.score === 30, `one swipe through two pays a bonus once (score ${s.score})`);
}
ok(segDist(0, 5, -10, 0, 10, 0) === 5 && segDist(20, 0, -10, 0, 10, 0) === 10, 'distance to a swipe');
// Hebrew lists get Hebrew look-alikes
ok(decoysFor(toItems(PRACTICE.map((p) => p[1])), 6, seeded(3)).every((d) => /[\u05d0-\u05ea]/.test(d.text)), 'Hebrew list, Hebrew look-alikes');
for (const k of Object.keys(DRAW)) ok(typeof DRAW[k as keyof typeof DRAW] === 'function', k);

if (fail) { console.error(`${fail} Chop List check(s) failed`); process.exit(1); }
console.log(`ok   longest game ${longest.toFixed(0)} s (60 items, nothing cut)`);
console.log('Chop List OK');
