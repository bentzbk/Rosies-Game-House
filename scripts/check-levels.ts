import { LEVEL_COUNT, POSE_LIBRARY, PUZZLE_LEVELS, generateLevel, relabel } from '../src/utils/puzzle';
import { editable, glue, keepHidden, presets, shown } from '../src/components/people';
import { setExtras } from '../src/shared/extras';
import { isHebrew, t } from '../src/shared/kidsMode';

const ok = (what: string, yes: boolean) => { if (!yes) { console.error(`FAIL: ${what}`); process.exitCode = 1; } };

for (let id = 1; id <= LEVEL_COUNT; id += 3) {
  const items: number[] = [], dogs: number[] = [];
  for (let i = 0; i < 300; i++) { const l = generateLevel(id); items.push(l.obstacles.length); dogs.push(l.dogCells.length); }
  const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  console.log(`night ${id}: items avg ${avg(items)} (min ${Math.min(...items)}, max ${Math.max(...items)}), Rosie avg ${avg(dogs)} squares`);
}

// Every text is in the language of this run.
const wrong = isHebrew() ? /[a-z]/i : /[\u0590-\u05ff]/;
const texts = [...POSE_LIBRARY.map((p) => p.name), ...PUZZLE_LEVELS.flatMap((l) => [l.title, l.name, l.subtitle, l.storyNote])];
for (const s of texts) ok(`"${s}" is in the wrong language or empty`, !!s && !wrong.test(s));

// A night saved before the language changed (or before nights had a name of their own) comes back whole, in the new words.
const l = PUZZLE_LEVELS[4];
const old = { ...l, title: 'Night 5: old', name: undefined, boyfriendPoses: l.boyfriendPoses.map((p) => ({ ...p, name: 'old' })) } as unknown as typeof l;
ok('a saved night gets its words back and keeps its layout', JSON.stringify(relabel(old)) === JSON.stringify(l));

// Guests see the default photos, the outdoor ones of Rosie and their own uploads; the household sees all of them.
const mine = 'assets/aistudio/bentzi1_dd19b061.jpeg', own = 'data:image/png;base64,AAAA';
const saved = { boyfriendName: 'Bentzi', girlfriendName: '', dogName: 'Rexi', boyfriendPhoto: mine, girlfriendPhoto: own, dogPhoto: 'assets/aistudio/Rosie1_686fbf46.jpeg' };
ok('guests pick from 1, 1 and 3 photos', [presets('boyfriendPhoto'), presets('girlfriendPhoto'), presets('dogPhoto')].map((p) => p.length).join() === '1,1,3');
const guest = shown(saved);
ok("guests don't see a personal photo", guest.boyfriendPhoto === 'assets/avatars/bentzi.jpg');
ok('guests keep their own upload and the outdoor Rosie', guest.girlfriendPhoto === own && guest.dogPhoto === saved.dogPhoto);
ok('names nobody changed follow the language, others stay', guest.boyfriendName === t('Bentzi', 'בנצי') && guest.girlfriendName === t('Shai', 'שי') && guest.dogName === 'Rexi' && editable(saved).girlfriendName === '');
ok("a guest's edit doesn't lose a hidden photo", keepHidden(saved, { ...editable(saved), dogName: 'Bo' }).boyfriendPhoto === mine);
ok('prefixes join names', glue('ל', 'שי') === 'לשי' && glue('ל', 'Bo') === 'ל־Bo');
setExtras({ text: {}, art: {}, trivia: [] }, false);
ok('the household sees every photo', shown(saved).boyfriendPhoto === mine && presets('dogPhoto').length === 9);
setExtras(null, false);
console.log(process.exitCode ? 'bed puzzle: something is wrong' : `bed puzzle: ${texts.length} texts, photos and saved nights fine`);
