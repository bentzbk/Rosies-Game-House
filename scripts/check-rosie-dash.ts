// Every Rosie Dash level must be finishable by a simple bot, and must have bones, cats, springs and a loop.
import { LEVELS, buildLevel } from '../src/games/rosie-dash/levels';
import { Run, bot } from '../src/games/rosie-dash/sim';

let failures = 0;
const dt = 1 / 240;
for (const def of LEVELS) {
  const lv = buildLevel(def);
  const r = new Run(lv);
  const ev: Record<string, number> = {};
  let deaths = 0, at = 0;
  while (!r.won && r.t < 200) {
    r.step(dt, bot(r));
    for (const e of r.events.splice(0)) ev[e] = (ev[e] ?? 0) + 1;
    if (r.dead) { deaths++; at = r.x; break; }
  }
  const note = `${def.id}: ${r.won ? 'finished' : r.dead ? 'died at x=' + at.toFixed(0) : 'timeout x=' + r.x.toFixed(0)} in ${r.t.toFixed(1)}s (par ${def.par}), bones ${r.got.size}/${lv.bones.length}, loops ${ev.loop ?? 0}/${lv.loops.length}, cats ${r.killed.size}/${lv.cats.length}, springs ${ev.spring ?? 0}`;
  console.log(note);
  if (!r.won) { console.error('FAIL ' + note); failures++; }
  if (r.won && (ev.loop ?? 0) < lv.loops.length) { console.error('FAIL loops not completed ' + def.id); failures++; }
}
if (failures) process.exit(1);
console.log('ok');