// Rosie's Big Walk: the world is connected, every stop and biscuit is reachable, and two bots play every walk and
// every dog. The sharp bot must be able to win; the sloppy bot has a floor early on AND a ceiling later (not too easy).
import { DISTRICTS, H, HOME, W, blocked, buildings, distances, idx, signs, solid } from '../src/games/rosie-walk/world';
import { WALKS, newWalk, walkDef } from '../src/games/rosie-walk/walk';
import { GARDENS } from '../src/games/rosie-walk/gardens';
import { newPlay, steps, bushAt, burrowAt } from '../src/games/rosie-walk/bones';
import { DOGS } from '../src/games/rosie-walk/dogs';
import { playDog, playWalk } from './rosie-walk-bots';

let fail = 0;
const bad = (m: string) => { console.error('FAIL ' + m); fail++; };
const t0 = Date.now();

const all = distances(HOME);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid[idx(x, y)] && all[idx(x, y)] < 0) bad(`tile ${x},${y} unreachable`);
if (blocked(Math.floor(HOME.x), Math.floor(HOME.y))) bad('the walk starting point is blocked');
if (buildings.some((b) => b.home)) bad('the new public world must not identify a home');
if (signs.length < 50) bad(`only ${signs.length} street signs`);
for (const s of signs) if (blocked(Math.floor(s.x), Math.floor(s.y))) bad(`sign ${s.en} stands in something`);
for (const d of DISTRICTS) if (blocked(d.x, d.y) && blocked(d.x + 1, d.y) && blocked(d.x, d.y + 2)) bad(`${d.name}: middle is closed`);

for (let i = 0; i < WALKS + 3; i++)
  for (let s = 1; s <= 4; s++) {
    const w = newWalk(i, s), d = distances(DISTRICTS[w.def.district].start);
    const ok = (n: string, p: { x: number; y: number }) => { if (d[idx(Math.floor(p.x), Math.floor(p.y))] < 0) bad(`walk ${i + 1} seed ${s}: ${n} unreachable`); };
    w.stops.forEach((p) => ok(p.kind, p));
    w.dots.forEach((p) => ok('biscuit', p));
    if (w.allBiscuits < 10) bad(`walk ${i + 1} seed ${s}: only ${w.allBiscuits} biscuits`);
    if (i < 1 && !w.trash.length) bad(`walk 1 seed ${s} has no garbage to learn on`);
  }

if (new Set(GARDENS.map((g) => g.join())).size !== GARDENS.length) bad('two gardens are the same');
if (GARDENS.length < DOGS.length) bad('every dog needs a garden of its own');
DOGS.forEach((dog, id) => {
  const a = newPlay(id, 1), d = steps(a, a.p.x, a.p.y);
  if (bushAt(a, a.p.x, a.p.y) || bushAt(a, a.o.x, a.o.y)) bad(`${dog.name}: a dog starts in a bush`);
  for (let y = 0; y < a.gh; y++) {
    if (a.grid[y].length !== a.gw) bad(`${dog.name}: crooked garden`);
    for (let x = 0; x < a.gw; x++) if (!bushAt(a, x, y) && !burrowAt(a, x, y) && d[y * a.gw + x] > 90) bad(`${dog.name}: square ${x},${y} is closed off`);
  }
});
for (const d of DISTRICTS) if (blocked(Math.floor(d.start.x), Math.floor(d.start.y))) bad(`${d.name}: the start is blocked`);

DOGS.forEach((dog, id) => {
  const rate = (skill: number, n: number) => { let k = 0; for (let s = 1; s <= n; s++) if (playDog(id, s, skill).won) k++; return k / n; };
  const A = rate(1, 30), B = rate(0, 30);
  console.log(`${dog.name.padEnd(12)} ${`x${dog.fast} bark ${dog.loud}`.padEnd(16)} sharp ${(A * 100).toFixed(0).padStart(3)}%  sloppy ${(B * 100).toFixed(0).padStart(3)}%`);
  if (A < 0.7) bad(`${dog.name}: sharp bot wins only ${(A * 100).toFixed(0)}%`);
  if (id < 3 && B < 0.5) bad(`${dog.name}: too hard for a first dog`);
  if (id > 7 && B > 0.8) bad(`${dog.name}: too easy`);
});

for (let i = 0; i < WALKS; i++) {
  const run = (skill: number, n: number) => {
    let win = 0, time = 0, mo = 0, bd = 0;
    const why: Record<string, number> = {};
    for (let s = 1; s <= n; s++) {
      const r = playWalk(i, s, skill);
      mo += r.moments;
      bd += r.bad;
      time += r.time / n;
      if (r.w.status === 'won') win++;
      else why[r.w.why] = (why[r.w.why] ?? 0) + 1;
    }
    return { r: win / n, time, mo: mo / n, bd: bd / Math.max(1, mo), why };
  };
  const A = run(1, 8), B = run(0, 10);
  console.log(`walk ${String(i + 1).padStart(2)} ${walkDef(i).name.padEnd(28)} sharp ${(A.r * 100).toFixed(0).padStart(3)}% ${A.time.toFixed(0)}s moments ${A.mo.toFixed(1)} lost ${(A.bd * 100).toFixed(0)}% | sloppy ${(B.r * 100).toFixed(0).padStart(3)}% moments ${B.mo.toFixed(1)} lost ${(B.bd * 100).toFixed(0)}% ${JSON.stringify(B.why)}`);
  if (A.r < 0.6) bad(`walk ${i + 1}: sharp bot wins only ${(A.r * 100).toFixed(0)}%`);
  if (i < 2 && B.r < 0.6) bad(`walk ${i + 1}: too hard for a first walk`);
  if (i > 10 && B.r > 0.8) bad(`walk ${i + 1} too easy: sloppy bot wins ${(B.r * 100).toFixed(0)}%`);
}
console.log(`ms ${Date.now() - t0}`);
if (fail) { console.error(`${fail} rosie-walk check(s) failed`); process.exit(1); }
console.log('rosie-walk OK');
