// Slugs: plays whole computer-against-computer matches on every battlefield and checks the rules hold: matches
// end, nobody gets stuck inside the furniture, crawling sticks to surfaces, and everyone starts on dry ground.
import { MAPS, W, H, buildMask } from '../src/games/slugs/maps';
import { DT, Match, PHASE_MAX, R, SLIME, STEERS, TURN_TIME, USE, WEAPONS, crawl, free, mulberry, playTurn, supported, type TurnLog, type WeaponId } from '../src/games/slugs/sim';
import { Planner, type Skill } from '../src/games/slugs/ai';

let fails = 0;
const bad = (m: string) => { fails++; if (fails < 25) console.error('FAIL ' + m); };

/** Another device, given only the setup and what was done each turn, must end up with the very same match. */
function replay(m: Match, tag: string) {
  const logs = JSON.parse(JSON.stringify(m.history)) as TurnLog[], kept: Record<string, unknown> = {}, M = Math as unknown as Record<string, unknown>;
  // browsers may round these differently, so the rules must not lean on them
  for (const k of ['sin', 'cos', 'tan', 'atan', 'atan2', 'hypot', 'pow', 'exp', 'log', 'random']) { kept[k] = M[k]; M[k] = () => { throw new Error(`Math.${k} used in the rules`); }; }
  try {
    let o = new Match(m.setup);
    for (const l of logs) { replayed++; bytes += JSON.stringify(l).length; if (!playTurn(o, l)) { bad(`${tag}: replaying turn ${l.turn} gave a different match`); break; }
      // now and then, go on from a saved copy instead, the way another device would
      if (l.turn % 4 === 1 && o.phase !== 'over') {
        const q = new Match({ ...m.setup, seed: 1 }), text = JSON.stringify(o.save());
        saved = Math.max(saved, text.length);
        if (!q.load(JSON.parse(text)) || JSON.stringify(q.save()) !== text || q.sum() !== o.sum()) { bad(`${tag}: turn ${l.turn} did not survive saving`); break; }
        o = q;
      }
    }
    if (o.winner !== m.winner) bad(`${tag}: the replay has another winner`);
  } catch (e) { bad(`${tag}: ${String(e)}`); } finally { Object.assign(M, kept); }
}
let replayed = 0, bytes = 0, saved = 0;

function play(map: (typeof MAPS)[number]['id'], seed: number, teams: number, skill: Skill) {
  const m = new Match({ map, seed, teams: Array.from({ length: teams }, () => ({ cpu: true })), perTeam: teams > 2 ? 2 : 3, hotseat: false });
  const tag = `${map} seed ${seed} x${teams}`;
  if (m.slugs.length !== teams * (teams > 2 ? 2 : 3)) bad(`${tag}: only ${m.slugs.length} slugs placed`);
  for (const s of m.slugs) if (!free(m.mask, s.x, s.y, R - 1) || !supported(m.mask, s) || s.y > m.level - 30) bad(`${tag}: bad start for slug ${s.id}`);
  let steps = 0, turn = -1, since = 0, plan: Planner | null = null, walked = 0, worst = 0;
  const used: Partial<Record<WeaponId, number>> = {};
  let rockets = 0, struck = 0, drops = 0, opened = 0;
  while (m.phase !== 'over' && steps < 60 * 60 * 40) {
    if (m.phase === 'aim' && !m.fired) {
      if (turn !== m.turn) { turn = m.turn; since = steps; plan = new Planner(m, skill); walked = 0; }
      if (!plan!.done) { const t = performance.now(); plan!.work(3); worst = Math.max(worst, performance.now() - t); }
      else if (walked < plan!.best.steps) { m.move(plan!.best.dir); walked++; }
      else {
        const b = plan!.best;
        m.select(b.weapon);
        if (m.weapon !== b.weapon) bad(`${tag}: computer picked ${b.weapon} without ammo`);
        if (m.fire(b.ang, b.pow, b.at)) used[b.weapon] = (used[b.weapon] ?? 0) + 1;
        else if (m.slug.stuck) { m.weapon = 'lemon'; m.fire(-1.2, 0.5); }
      }
    }
    plan?.drive();
    m.step();
    steps++;
    for (const e of m.events) {
      if (e.e === 'crate') drops++; else if (e.e === 'open') opened++; else if (e.e === 'fire' && e.w === 'rocket') rockets++; else if (e.e === 'hit' && e.k === 'rocket' && m.slugs[e.id].team !== m.team) struck++;
    }
    if (steps - since === 60 * 60) bad(`${tag}: turn ${m.turn} is still going after a minute (${m.phase})`);
    m.events.length = 0;
    for (const s of m.slugs) {
      if (![s.x, s.y, s.vx, s.vy, s.hp].every(Number.isFinite)) bad(`${tag}: slug ${s.id} is not a number`);
      if (s.alive && s.stuck && !free(m.mask, s.x, s.y, R - 4)) bad(`${tag}: slug ${s.id} inside the scenery at ${s.x | 0},${s.y | 0} turn ${m.turn}`);
    }
  }
  if (m.holds) bad(`${tag}: ${m.holds} slugs never came to rest by themselves`);
  if (m.phase !== 'over') bad(`${tag}: never ended (turn ${m.turn}, ${m.phase})`);
  replay(m, tag);
  return { rockets, struck, drops, opened, turns: m.turn + 1, secs: steps * DT, winner: m.winner, used, worst };
}

for (const map of MAPS) {
  const mask = buildMask(map);
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i];
  const part = n / (W * H);
  if (part < 0.08 || part > 0.6) bad(`${map.id}: ${(part * 100).toFixed(0)}% solid`);
  const wins = [0, 0, 0, 0], used: Record<string, number> = {};
  let turns = 0, secs = 0, worst = 0, rockets = 0, struck = 0, drops = 0, opened = 0;
  const N = 6;
  for (let i = 0; i < N; i++) {
    const r = play(map.id, 1000 + i * 37, i === N - 1 ? 4 : 2, (i % 3) as Skill);
    rockets += r.rockets; struck += r.struck; drops += r.drops; opened += r.opened;
    turns += r.turns; secs += r.secs; worst = Math.max(worst, r.worst);
    if (r.winner >= 0) wins[r.winner]++;
    for (const [k, v] of Object.entries(r.used)) used[k] = (used[k] ?? 0) + v!;
  }
  console.log(`ok   ${map.id.padEnd(12)} ${(part * 100).toFixed(0)}% solid, ${(turns / N).toFixed(1)} turns a match, wins ${wins.join('/')}, worst think ${worst.toFixed(0)} ms, ${Object.entries(used).map(([k, v]) => `${k} ${v}`).join(', ')}; rockets ${struck} hits from ${rockets}, parcels ${opened} opened of ${drops}`);
}
console.log(`ok   replay: ${replayed} turns came out the same from their inputs alone, ${(bytes / replayed).toFixed(0)} bytes a turn; a saved match takes up to ${(saved / 1024).toFixed(1)} KB`);

// Every slug thrown onto blasted, jagged scenery comes to rest. (One that kept catching a sharp tip and slipping
// off again used to hold up the turn for ever.)
let thrown = 0, held = 0, loose = 0;
for (const map of MAPS) for (let seed = 1; seed <= 60; seed++) {
  const rnd = mulberry(seed * 7919);
  const m = new Match({ map: map.id, seed, teams: [{ cpu: true }, { cpu: true }], perTeam: 6, hotseat: false });
  const inner = m as unknown as { boom(x: number, y: number, k: string): void; nextTurn(): void };
  for (let i = 0; i < 22; i++) inner.boom(rnd() * W, 250 + rnd() * 550, ['lemon', 'soap', 'pop', 'paw'][Math.floor(rnd() * 4)]);
  for (const s of m.slugs) {
    s.hp = 80; s.stuck = false;
    do { s.x = 60 + rnd() * (W - 120); s.y = 60 + rnd() * 500; } while (!free(m.mask, s.x, s.y, R));
    s.vx = (rnd() - 0.5) * 900; s.vy = (rnd() - 0.5) * 600;
  }
  m.phase = 'settle';
  let done = false;
  inner.nextTurn = () => { done = true; };
  for (let i = 0; i < 60 * (PHASE_MAX + 2) && !done; i++) { m.step(); m.events.length = 0; }
  thrown += m.slugs.length; held += m.holds; if (!done) loose++;
}
if (loose) bad(`${loose} blasted fields never settled`);
if (held > 1) bad(`${held}/${thrown} thrown slugs had to be set down by the clock`);
console.log(`ok   settling: ${thrown} slugs thrown onto blasted scenery, ${held} set down by the clock`);

// The clock really does free a turn that cannot settle, and a slug it set down can still be hit and drown.
{
  const m = new Match({ map: 'bathroom', seed: 9, teams: [{ cpu: true }, { cpu: true }], perTeam: 3, hotseat: false });
  m.fire(-1.2, 0.3);
  const s = m.slugs[1];
  for (let i = 0; i < 60 * 40 && m.turn === 0; i++) { s.stuck = false; s.x = 700; s.y = 120; s.vx = s.vy = 0; m.step(); }
  if (m.turn === 0) bad('a slug that never lands still blocks the turn');
  s.stuck = s.held = true; s.y = m.level + 5; m.step();
  if (s.alive) bad('a slug set down by the clock cannot drown');
}

// A slug can crawl a full turn's slime from any start without coming off or going into the wall.
let short = 0, tried = 0, fell = 0;
for (const map of MAPS) for (let seed = 1; seed <= 6; seed++) {
  const m = new Match({ map: map.id, seed, teams: [{ cpu: true }, { cpu: true }], perTeam: 3, hotseat: false });
  for (const s of m.slugs) for (const dir of [1, -1] as const) {
    const b = { x: s.x, y: s.y, ux: s.ux, uy: s.uy };
    let i = 0;
    for (; i < SLIME / 2; i++) { if (!crawl(m.mask, b, dir)) break; if (!free(m.mask, b.x, b.y, R - 4)) { bad(`${map.id}: crawled into the wall`); break; } if (!supported(m.mask, b)) { fell++; break; } }
    tried++;
    if (i < SLIME / 2 && b.x > R + 4 && b.x < W - R - 4) short++;
  }
}
if (short > tried * 0.03) bad(`${short}/${tried} crawls got stuck`);
if (fell > tried * 0.02) bad(`${fell}/${tried} crawls came off the wall`);
console.log(`ok   crawling: ${tried} crawls, ${short} blocked`);

// Every weapon can be used by a person, takes its ammo once, and an idle turn times out.
for (const w of WEAPONS) {
  const m = new Match({ map: 'bathroom', seed: 5, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: true });
  if (m.phase !== 'pass') bad('pass-the-phone screen missing');
  m.ready();
  m.teams[0].ammo[w] ||= 1;
  m.select(w);
  const before = m.ammo();
  const at = USE[w] === 'place' ? { x: 700, y: 90 } : undefined;
  if (!m.fire(-1, 0.6, at)) bad(`${w}: would not fire`);
  if (m.fire(-1, 0.6, at)) bad(`${w}: fired twice in a turn`);
  if (Number.isFinite(before) && m.teams[0].ammo[w] !== before - 1) bad(`${w}: ammo not taken`);
  for (let i = 0; i < 60 * 30 && m.turn === 0; i++) m.step();
  if (m.turn !== 1) bad(`${w}: turn did not end`);
}
{
  const m = new Match({ map: 'yard', seed: 3, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
  for (let i = 0; i < 60 * (TURN_TIME + 4) && m.turn === 0; i++) m.step();
  if (m.turn !== 1) bad('idle turn did not time out');
}
// The rocket goes where it is steered, whatever that is, and always comes down in the end.
{
  const rnd = mulberry(77);
  let longest = 0;
  for (const map of MAPS) for (let i = 0; i < 40; i++) {
    const m = new Match({ map: map.id, seed: i + 1, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
    m.select('rocket');
    if (!m.fire(-Math.PI * rnd(), 1)) { bad(`${map.id}: rocket would not fire`); continue; }
    let n = 0;
    for (; m.turn === 0 && n < 60 * 40; n++) { if (i % 4 === 0) m.steer(Math.floor((n / 8) % STEERS)); else if (n % 15 === 0) m.steer(Math.floor(rnd() * STEERS)); if (i % 7 === 0 && n > 120) m.detonate(); m.step(); m.events.length = 0; }
    if (m.turn !== 1) bad(`${map.id}: rocket turn did not end`);
    longest = Math.max(longest, n);
  }
  const m = new Match({ map: 'yard', seed: 2, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
  m.mask.fill(0); for (const s of m.slugs) s.held = true;
  m.select('rocket'); m.fire(-Math.PI / 2, 1);
  for (let i = 0; i < 90; i++) { m.steer(0); m.step(); }
  if (!m.rocket || Math.abs(m.rocket.ang) > 0.01 || m.rocket.vx < 300) bad('rocket did not turn the way it was steered');
  console.log(`ok   rocket: 160 wild flights, longest turn ${(longest / 60).toFixed(0)} s`);
}
// Parcels land on something, and whoever touches one gets what is inside.
{
  let landed = 0, all = 0;
  for (const map of MAPS) for (let seed = 1; seed <= 25; seed++) {
    const m = new Match({ map: map.id, seed, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
    (m as unknown as { parcel(): void }).parcel();
    const c = m.crates[0];
    if (!c) { bad(`${map.id}: no room for a parcel`); continue; }
    all++;
    let got = false;
    for (let i = 0; i < 60 * 14 && !c.landed && !got; i++) { m.step(); got = !m.crates.includes(c); }
    if (c.landed || got) landed++;
    if (got) continue;
    const s = m.slug, before = m.teams[s.team].ammo[c.w];
    s.x = c.x; s.y = c.y - 10; m.step();
    if (m.crates.includes(c) || (Number.isFinite(before) && m.teams[s.team].ammo[c.w] !== before + c.n)) bad(`${map.id}: a slug on a parcel did not open it`);
  }
  if (landed < all) bad(`${all - landed}/${all} parcels never landed`);
  console.log(`ok   parcels: ${all} dropped, all landed`);
}
// A saved match comes from someone else's phone, so a broken one is turned away and changes nothing.
{
  const m = new Match({ map: 'yard', seed: 8, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false }), good = m.save(), sum = m.sum();
  const twist: ((q: ReturnType<Match['save']>) => unknown)[] = [
    () => null, () => ({}), () => [], (q) => ({ ...q, v: 2 }), (q) => ({ ...q, map: 'kitchen' }), (q) => ({ ...q, slugs: q.slugs.slice(1) }), (q) => ({ ...q, turn: -1 }), (q) => ({ ...q, cur: 99 }),
    (q) => ({ ...q, wind: 1e6 }), (q) => ({ ...q, level: null }), (q) => ({ ...q, holes: [[1, 2, 1e6, 0]] }), (q) => ({ ...q, crates: [[1, 2, 3, 0, 0, 1, 0, 77, 1]] }), (q) => ({ ...q, teams: [['x']] }), (q) => ({ ...q, slugs: q.slugs.map((r) => r.map(() => NaN)) }),
  ];
  for (const [i, f] of twist.entries()) if (m.load(f(JSON.parse(JSON.stringify(good))) as typeof good) || m.sum() !== sum) bad(`broken save ${i} was taken`);
  if (!m.load(good) || m.sum() !== sum) bad('a good save was turned away');
}
if (fails) { console.error(`${fails} slugs check(s) failed`); process.exit(1); }
console.log('slugs OK');
