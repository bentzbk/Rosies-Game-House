// Proves Pool Crossing: every level can be solved, its `best` really is the fewest trips, the levels get harder,
// a hint always leads out from anywhere you can get to, and each new thing is needed where it is brought in.
import { LEVELS, starsFor } from '../src/games/turtle-crossing/levels';
import { Game, TIMES, readSaved, type Event } from '../src/games/turtle-crossing/game';
import { places } from '../src/games/turtle-crossing/scene';
import { W, WIDTH } from '../src/games/turtle-crossing/art';
import { idsAt, keyOf, moves, paddle, placesOf, refuse, sizeOf, solve, solved, start, troubleAmong, type Kind, type Rules, type State } from '../src/games/turtle-crossing/logic';

let fail = 0;
const ok = (v: unknown, what: string) => { if (!v) { console.error('FAIL ' + what); fail++; } };

// ---- the rules
{
  const r: Rules = { cast: ['rosie', 'rabbit', 'plant', 'pot', 'bone'], seats: 2, stone: 1 };
  const eats = (...ids: number[]) => { const x = troubleAmong(r, ids, 'near'); return x ? `${x.eater}>${x.food}` : ''; };
  ok(eats(0, 1) === 'rosie>rabbit', 'Rosie goes for the rabbit');
  ok(eats(1, 2) === 'rabbit>plant' && eats(1, 3) === 'rabbit>pot', 'the rabbit goes for plants and the lemon tree');
  ok(!eats(0, 1, 4) && !eats(0, 2, 3) && !eats(2, 3, 4) && !eats(1), 'a bone keeps Rosie busy, and plants and Rosie get along');
  ok(eats(0, 1, 2, 4) === 'rabbit>plant', 'the bone does nothing for the plants');
  const s = start(r);
  ok(refuse(r, s, { load: [0, 3], to: 'far' }) === 'full' && !refuse(r, s, { load: [3], to: 'far' }), 'the lemon tree fills both places');
  ok(refuse(r, s, { load: [0, 1], to: 'stone' }) === 'stone' && !refuse(r, s, { load: [0], to: 'stone' }), 'one friend fits on the stone');
  ok(refuse(r, s, { load: [], to: 'near' }) === 'same' && refuse({ ...r, stone: 0 }, s, { load: [], to: 'stone' }) === 'nowhere', 'no trips to nowhere');
  const over = paddle(r, s, { load: [4], to: 'far' });
  ok(over.trouble?.place === 'near' && over.state.at[4] === 'far', 'trouble is where he left');
  ok(refuse(r, over.state, { load: [0], to: 'near' }) === 'away', 'nobody boards from the other side');
}

/** Every safe state, and how many trips someone paddling about at random would need: how easy it is to get lost. */
function survey(r: Rules) {
  const index = new Map<string, number>(), list: State[] = [], next: number[][] = [];
  const id = (s: State) => { const k = keyOf(r, s); let i = index.get(k); if (i === undefined) { i = list.length; index.set(k, i); list.push(s); next.push([]); } return i; };
  id(start(r));
  for (let i = 0; i < list.length; i++) {
    if (solved(list[i])) continue;
    for (const m of moves(r, list[i])) { const p = paddle(r, list[i], m); if (!p.trouble) next[i].push(id(p.state)); }
  }
  const h = new Float64Array(list.length);
  for (let round = 0, change = 1; change > 1e-4 && round < 50000; round++) {
    change = 0;
    for (let i = 0; i < list.length; i++) {
      if (solved(list[i]) || !next[i].length) continue;
      let v = 1;
      for (const j of next[i]) v += h[j] / next[i].length;
      change = Math.max(change, Math.abs(v - h[i]));
      h[i] = v;
    }
  }
  return { list, lost: h[0] };
}

let trips = 0, lost = 0;
const met = new Set<Kind | 'stone' | 'big'>();
LEVELS.forEach((lv, n) => {
  const name = `level ${n + 1} (${lv.name()})`, path = solve(lv, start(lv));
  ok(path, `${name} can be solved`);
  if (!path) return;
  ok(path.length === lv.best, `${name}: the fewest trips are ${path.length}, not ${lv.best}`);
  // play it through
  let s = start(lv);
  for (const m of path) { ok(!refuse(lv, s, m), `${name}: the solution's trips can all set off`); const p = paddle(lv, s, m); ok(!p.trouble, `${name}: nobody is eaten on the way`); s = p.state; }
  ok(solved(s), `${name}: the solution ends with everyone across`);
  // a hint from anywhere
  const { list, lost: l } = survey(lv);
  ok(list.every((x) => solve(lv, x)), `${name}: there is a way on from every safe place (${list.length})`);
  ok(list.every((x) => placesOf(lv).every((p) => p === x.float || !troubleAmong(lv, idsAt(x, p), p)) && sizeOf(lv, idsAt(x, 'stone')) <= lv.stone), `${name}: every safe place is safe`);
  // harder every time
  ok(path.length >= trips, `${name}: at least as many trips as the one before`);
  ok(l > lost, `${name}: easier to get lost in than the one before (${l.toFixed(0)} after ${lost.toFixed(0)})`);
  trips = path.length; lost = l;
  // new things
  if (lv.stone && !met.has('stone')) ok(!solve({ ...lv, stone: 0 }, start({ ...lv, stone: 0 })), `${name}: the stone is needed`);
  if (lv.seats > 1 && !met.has('big')) ok(!solve({ ...lv, seats: 1 }, start(lv)), `${name}: the big float is needed`);
  if (lv.stone) met.add('stone');
  if (lv.seats > 1) met.add('big');
  ok(lv.cast.length <= 7 && sizeOf(lv, lv.cast.map((_, i) => i)) <= 10, `${name}: fits on the bank`);
  ok(starsFor(lv, lv.best, false) === 3 && starsFor(lv, lv.best, true) === 2 && starsFor(lv, lv.best + 2, false) === 2 && starsFor(lv, 99, false) === 1, `${name}: stars`);
  console.log(`ok   ${String(n + 1).padStart(2)}  ${String(path.length).padStart(2)} trips  ${String(Math.round(l)).padStart(4)} at random  ${String(list.length).padStart(3)} places  ${lv.name()}`);
});
ok(LEVELS.length === 12, 'twelve levels');

// ---- playing: tap, paddle, undo, hint, mishap, and coming back later
const wait = (g: Game, sec: number) => { for (let i = 0; i < sec * 60; i++) g.tick(1 / 60); };
LEVELS.forEach((lv, n) => {
  // following the hints alone gets everyone across
  const g = new Game(n);
  for (let i = 0; i < 40 && g.phase === 'idle'; i++) { g.help(); const h = g.hint!; for (const k of h.load) g.tap(k); ok(g.aboard.length === h.load.length && !g.can(h.to) && !g.dangers.length, `level ${n + 1}: the hint can be followed`); g.go(h.to); wait(g, 1.3); }
  ok(g.phase === 'won' && g.trips === lv.best && g.stars === 2, `level ${n + 1}: hints lead to the end, for two stars`);
  // everyone has room, on the picture too
  const at = places(lv);
  lv.cast.forEach((k, i) => { ok(at[i].x - WIDTH[k] / 2 >= 2 && at[i].x + WIDTH[k] / 2 <= W - 2, `level ${n + 1}: ${k} stands inside the picture`); at.forEach((b, j) => { if (j > i && b.row === at[i].row) ok(Math.abs(b.x - at[i].x) >= (WIDTH[k] + WIDTH[lv.cast[j]]) / 2, `level ${n + 1}: nobody stands on anybody`); }); });
});
{
  const heard: Event[] = [], g = new Game(1); g.onEvent = (e) => heard.push(e);
  g.tap(1); g.tap(2); ok(g.aboard.join() === '2', 'with one place, the next one tapped takes it'); g.tap(2); ok(!g.aboard.length, 'tapped again, off the float');
  ok(g.dangers.length === 2, 'both dangers are shown before he goes'); g.tap(0); ok(g.dangers.length === 1 && g.dangers[0].eater === 'rabbit', 'with Rosie along, the plant is still in danger');
  g.go('far'); wait(g, TIMES.oops + 0.1); ok(g.phase === 'oops' && heard.includes('munch'), 'the rabbit eats the plant'); g.tap(1); g.go('near'); ok(g.phase === 'oops', 'nothing else happens meanwhile');
  wait(g, TIMES.act); ok(g.phase === 'lost' && g.trips === 0, 'a mishap is not a trip'); g.undo(); ok(g.phase === 'idle' && g.aboard.join() === '0' && g.now.float === 'near', 'back to just before it');
  g.tap(1); g.go('far'); wait(g, 1.3); ok(g.trips === 1 && g.now.at[1] === 'far' && !g.aboard.length, 'across, and off the float'); g.tap(0); ok(g.note === 'other-side' && !g.aboard.length, 'Rosie is on the other side');
  ok(!g.can('near') && g.can('stone') === 'nowhere', 'back, but not to the stone here');
  const kept = readSaved(JSON.parse(JSON.stringify(g.save()))); ok(kept && new Game(1, kept).trips === 1, 'a level can be picked up again');
  g.go('near'); wait(g, 1.3); g.undo(); ok(g.trips === 1 && g.now.float === 'far', 'undo takes back one trip'); g.restart(); ok(g.trips === 0 && g.save() === null, 'from the start');
  const odd = JSON.parse(JSON.stringify(kept)); odd.states[1].at = ['far', 'far', 'near'];
  for (const bad of [null, 5, {}, { level: 99, states: [1, 2] }, { level: 1, states: 'x' }, { level: 1, states: [{}, {}] }, { level: 1, states: [{}, null] }, odd]) ok(readSaved(bad) === null, `a broken saved game is ignored: ${JSON.stringify(bad)}`);
}
if (fail) { console.error(`${fail} check(s) failed`); process.exit(1); }
console.log('Pool Crossing OK');
