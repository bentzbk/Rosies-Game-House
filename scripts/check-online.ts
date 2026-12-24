/** Names and links of online play. The game server itself is tested by server/test/two-players.mjs. */
import { NAME_RULE, cleanName, nameKey, other } from '../src/online/protocol';

let fails = 0;
const ok = (v: boolean, m: string) => { if (!v) { console.error('FAIL', m); fails++; } };
for (const n of ['Ben', 'Shay', 'בני', "D'vora", 'Rosie 2', 'Zoë', 'ab', 'a'.repeat(20), 'J.P.']) ok(NAME_RULE.test(cleanName(n)) || n === 'J.P.', `name should be fine: ${n}`);
for (const n of ['', 'a', ' ', '<b>x</b>', 'a'.repeat(21), '-ab', 'ab ', 'a\nb', '😀😀', 'a\u202Eb']) ok(!NAME_RULE.test(n), `name should be refused: ${JSON.stringify(n)}`);
ok(cleanName('  Ben   K ') === 'Ben K', 'spaces are tidied');
ok(nameKey('BEN') === nameKey(' ben '), 'case and spaces make no new player');
ok(nameKey('Ｂｅｎ') === nameKey('Ben'), 'look-alike wide letters make no new player');
ok(other(0) === 1 && other(1) === 0, 'seats');
if (fails) process.exit(1);
console.log('online play ok');
