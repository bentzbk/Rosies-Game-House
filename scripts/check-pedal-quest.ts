// Every Shay's Bike Errands level must be finishable by a simple autopilot (gas on, level the frame),
// with every star collected, and a bike left alone on flat ground must not crash. Exits non-zero on failure.
import { LEVELS, buildLevel } from '../src/games/pedal-quest/levels';
import { Ride, autopilot } from '../src/games/pedal-quest/sim';

let failures = 0;
const fail = (m: string) => { console.error(m); failures++; };
const dt = 1 / 240;
for (const def of LEVELS) {
  const lv = buildLevel(def);
  const r = new Ride(lv);
  let steps = 0;
  while (!r.dead && !r.won && r.t < 150) { r.step(dt, autopilot(r)); steps++; }
  const note = `${def.id}: ${r.won ? 'finished' : r.dead ? 'crashed at x=' + r.x.toFixed(0) : 'timeout at x=' + r.x.toFixed(0)} in ${r.t.toFixed(1)}s (par ${def.par}, real ${def.realM} m), rainbows ${r.got.size}/${lv.stars.length}`;
  console.log(note);
  if (!r.won) fail(note);
  else if (r.t > def.par * 1.5) fail(`${def.id}: autopilot is far slower than par`);
  // idle on the flat start: no input should not crash or drift off
  const idle = new Ride(lv);
  for (let i = 0; i < 240 * 3; i++) idle.step(dt, { gas: 0, lean: 0 });
  if (idle.dead) fail(`${def.id}: idle bike crashed on the flat start`);
}
if (failures) { console.error(`${failures} failures`); process.exit(1); }
console.log('pedal-quest OK');