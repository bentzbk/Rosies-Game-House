// Slugs: plays whole computer-against-computer matches on every battlefield and checks the rules hold: matches
// end, nobody gets stuck inside the furniture, crawling sticks to surfaces, and everyone starts on dry ground.
import { MAPS, W, H, buildMask } from '../src/games/slugs/maps';
import { DT, Match, PHASE_MAX, R, SLIME, STEERS, TURN_TIME, USE, WEAPONS, crawl, free, mulberry, playTurn, supported, type TurnLog, type WeaponId } from '../src/games/slugs/sim';
import { Planner, type Skill } from '../src/games/slugs/ai';
import { NAMES, TEAMS, WEAPON_NAME } from '../src/games/slugs/actors';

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
  let turtles = 0, bites = 0;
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
      if (e.e === 'fire' && e.w === 'turtle') turtles++; else if (e.e === 'boom' && e.k === 'turtle') bites++;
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
  return { turtles, bites, rockets, struck, drops, opened, turns: m.turn + 1, secs: steps * DT, winner: m.winner, used, worst };
}

for (const map of MAPS) {
  const mask = buildMask(map);
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i];
  const part = n / (W * H);
  if (part < 0.08 || part > 0.6) bad(`${map.id}: ${(part * 100).toFixed(0)}% solid`);
  const wins = [0, 0, 0, 0], used: Record<string, number> = {};
  let turns = 0, secs = 0, worst = 0, turtles = 0, bites = 0, rockets = 0, struck = 0, drops = 0, opened = 0;
  const N = 6;
  for (let i = 0; i < N; i++) {
    const r = play(map.id, 1000 + i * 37, i === N - 1 ? 4 : 2, (i % 3) as Skill);
    turtles += r.turtles; bites += r.bites;
    rockets += r.rockets; struck += r.struck; drops += r.drops; opened += r.opened;
    turns += r.turns; secs += r.secs; worst = Math.max(worst, r.worst);
    if (r.winner >= 0) wins[r.winner]++;
    for (const [k, v] of Object.entries(r.used)) used[k] = (used[k] ?? 0) + v!;
  }
  console.log(`ok   ${map.id.padEnd(12)} ${(part * 100).toFixed(0)}% solid, ${(turns / N).toFixed(1)} turns a match, wins ${wins.join('/')}, worst think ${worst.toFixed(0)} ms, ${Object.entries(used).map(([k, v]) => `${k} ${v}`).join(', ')}; rockets ${struck} hits from ${rockets}, parcels ${opened} opened of ${drops}, turtles ${bites} went off of ${turtles}`);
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
    () => null, (q) => ({ ...q, turtles: null }), (q) => ({ ...q, turtles: { ammo: [1], out: [] } }), (q) => ({ ...q, turtles: { ammo: [1, 1], out: [[1, 2]] } }), () => ({}), () => [], (q) => ({ ...q, v: 2 }), (q) => ({ ...q, map: 'kitchen' }), (q) => ({ ...q, slugs: q.slugs.slice(1) }), (q) => ({ ...q, turn: -1 }), (q) => ({ ...q, cur: 99 }),
    (q) => ({ ...q, wind: 1e6 }), (q) => ({ ...q, level: null }), (q) => ({ ...q, holes: [[1, 2, 1e6, 0]] }), (q) => ({ ...q, crates: [[1, 2, 3, 0, 0, 1, 0, 77, 1]] }), (q) => ({ ...q, teams: [['x']] }), (q) => ({ ...q, slugs: q.slugs.map((r) => r.map(() => NaN)) }),
  ];
  for (const [i, f] of twist.entries()) if (m.load(f(JSON.parse(JSON.stringify(good))) as typeof good) || m.sum() !== sum) bad(`broken save ${i} was taken`);
  if (!m.load(good) || m.sum() !== sum) bad('a good save was turned away');
}
// A turtle settles in, waits through quiet turns and a save, wakes when a slug comes near, warns, and goes off once.
{
  let set = 0, swam = 0, left = 0, all = 0;
  for (const map of MAPS) for (let seed = 1; seed <= 15; seed++) {
    const fresh = () => new Match({ map: map.id, seed, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
    let m = fresh();
    const tag = `${map.id} seed ${seed}`;
    m.select('turtle'); m.fire(seed % 2 ? -0.7 : -2.4, 0.3 + (seed % 5) * 0.17);
    if (m.teams[0].ammo.turtle !== 1) bad(`${tag}: the turtle was not taken from the supply`);
    all++;
    const seen: string[] = [];
    const run = (secs: number, f: () => boolean) => { for (let i = 0; i < 60 * secs && !f(); i++) { m.step(); for (const e of m.events) if (['tuck', 'wake', 'swim'].includes(e.e) || (e.e === 'boom' && e.k === 'turtle')) seen.push(e.e); m.events.length = 0; } };
    run(30, () => m.turn === 1);
    if (m.turn !== 1) { bad(`${tag}: the turtle's turn did not end`); continue; }
    if (seen.includes('swim')) { swam++; continue; }
    if (seen.includes('boom')) { if (m.turtles.length) bad(`${tag}: a turtle is still there after going off`); continue; }
    if (!seen.length && !m.turtles.length) { left++; continue; } // out of the room
    if (m.turtles.length !== 1 || !m.turtles[0].landed) { bad(`${tag}: the turtle did not settle`); continue; }
    set++;
    const o = fresh();
    if (!o.load(JSON.parse(JSON.stringify(m.save()))) || o.sum() !== m.sum()) bad(`${tag}: the turtle was lost in a save`);
    m = o; seen.length = 0;
    const q = m.turtles[0], s = m.slugs.find((v) => v.id !== m.cur)!;
    run(1, () => false);
    if (seen.length) bad(`${tag}: the turtle woke up by itself`);
    s.x = q.x + 30; s.y = q.y - 14; const hp = s.hp;
    run(0.5, () => false);
    if (seen.join() !== 'wake' || s.hp !== hp) bad(`${tag}: no warning (${seen})`);
    run(2, () => false);
    if (seen.filter((v) => v === 'boom').length !== 1 || m.turtles.length || (s.alive && s.hp >= hp)) bad(`${tag}: the turtle did not go off as it should (${seen}, ${hp} to ${s.hp})`);
  }
  if (set < all * 0.35) bad(`only ${set}/${all} turtles stayed where they were thrown`);
  console.log(`ok   turtles: ${all} thrown, ${set} settled in, ${swam} swam off, ${left} flew out of the room`);
}
// Crawling into a turtle hurts and ends the turn, and a blast wakes the turtles around it one after another.
{
  const m = new Match({ map: 'living-room', seed: 3, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false }), s = m.slug, hp = s.hp;
  m.turtles.push({ id: 900, x: s.x + 20, y: s.y, vy: 0, dir: 1, landed: true, t: -1 });
  for (let i = 0; i < 70; i++) m.step();
  if (s.hp >= hp || (m.turn === 0 && m.phase === 'aim')) bad('sitting on a turtle did not end the turn');
  const n = new Match({ map: 'yard', seed: 4, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
  n.mask.fill(0); for (let x = 0; x < W; x++) n.mask[400 * W + x] = 1; for (const v of n.slugs) { v.held = true; v.y = 100; }
  for (let i = 0; i < 5; i++) n.turtles.push({ id: 901 + i, x: 300 + i * 60, y: 388, vy: 0, dir: 1, landed: true, t: -1 });
  n.skip(); (n as unknown as { boom(x: number, y: number, k: string): void }).boom(290, 380, 'lemon');
  for (let i = 0; i < 60 * 12 && n.turn === 0; i++) n.step();
  if (n.turtles.length || n.turn !== 1) bad(`a row of turtles did not go off in turn (${n.turtles.length} left)`);
}
// Matches from before there were turtles go on, and what a phone with that older Slugs reads has nothing it doesn't know.
{
  const m = new Match({ map: 'kitchen', seed: 6, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false }), { turtles: _, ...old } = m.save();
  m.turtles.push({ id: 900, x: 400, y: 300, vy: 0, dir: 1, landed: true, t: -1 }); m.holes.push([400, 300, 56, 'roomba']);
  const q = m.save();
  if (q.teams.some((r) => r.length !== 12) || q.holes.some((r) => r[3] > 10 || r[3] < 0) || q.crates.some((r) => r[7] > 10)) bad('an older phone could not read a saved match');
  const f = new Match(m.setup);
  if (!f.load(old) || f.teams[0].ammo.turtle !== 2) bad('a match from before the turtles did not open');
}
// Two phones may show the game in different languages (and one may have an older version), so a match must be the same
// in both: the same number whatever the language, and no words in what is sent. Change SAME only together with the rules.
{
  const SAME = [2848512040, 1202562924, 2863518287, 2448533818], sent: string[] = [];
  if (NAMES.length !== 12) bad(`${NAMES.length} slug names; saved matches count on 12`);
  MAPS.forEach((map, i) => {
    const rnd = mulberry(i + 1), m = new Match({ map: map.id, seed: 4321, teams: [{ cpu: false }, { cpu: false }], perTeam: 3, hotseat: false });
    let sums = 0;
    for (let k = 0; k < 6 && m.phase !== 'over'; k++) {
      const turn = m.turn, w = WEAPONS[k * 2 % WEAPONS.length], ang = -Math.PI * Math.round(rnd() * 100) / 100, pow = 0.3 + Math.round(rnd() * 60) / 100;
      for (let q = 0; q < 40; q++) { m.move(k % 2 ? 1 : -1); m.step(); }
      m.select(w);
      if (!m.fire(ang, pow, USE[m.weapon] === 'place' ? { x: 700, y: 90 } : undefined)) m.skip();
      for (let q = 0; q < 60 * 60 && m.turn === turn && !m.events.some((e) => e.e === 'over'); q++) m.step();
      sums = (Math.imul(sums, 31) + m.sum()) >>> 0;
    }
    sent.push(JSON.stringify([m.save(), m.history]));
    if (sums !== SAME[i]) bad(`${map.id}: the same turns now give ${sums}, not ${SAME[i]}`);
  });
  const words = [...NAMES, ...TEAMS.map((q) => q.name), ...Object.values(WEAPON_NAME), ...MAPS.map((q) => q.name)];
  for (const q of sent) if (/[\u0590-\u05ff]/.test(q) || words.some((v) => q.includes(`"${v}"`))) bad('a word that is shown to players is sent between phones');
  console.log('ok   language: a match is the same, and wordless, in English and in Hebrew');
}
if (fails) { console.error(`${fails} slugs check(s) failed`); process.exit(1); }
console.log('slugs OK');
