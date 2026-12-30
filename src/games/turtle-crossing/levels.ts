/**
 * The twelve levels. `best` is the fewest trips; scripts/check-turtle-crossing.ts proves each one with the solver
 * and checks that they get harder: never fewer trips than the level before, and always easier to get lost in.
 */
import { t } from '../../shared/kidsMode';
import type { Kind, Rules } from './logic';

export interface Level extends Rules {
  best: number;
  name: () => string;
  /** What is new, shown before the level the first time. */
  tip: () => string;
}

const cast = (n: Partial<Record<Kind, number>>): Kind[] => (Object.keys(n) as Kind[]).flatMap((k) => new Array<Kind>(n[k]!).fill(k));

export const LEVELS: Level[] = [
  {
    cast: cast({ rosie: 1, rabbit: 1 }), seats: 1, stone: 0, best: 3,
    name: () => t('Dog and bunny', 'כלבה וארנב'),
    tip: () => t('Everyone wants to be on the other side of the turtle pool. Bentzi paddles, and only one friend fits on the float with him.', 'כולם רוצים לעבור לצד השני של בריכת הצבים. בנצי חותר, ויש לידו מקום רק לחבר אחד על המצוף.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 1, plant: 1 }), seats: 1, stone: 0, best: 7,
    name: () => t('The old riddle', 'החידה הישנה'),
    tip: () => t('Rosie goes for the rabbits, and the rabbits go for the plants, but only when Bentzi isn’t there. You can bring someone back, too.', 'רוזי רודפת אחרי הארנבים, והארנבים אוכלים את הצמחים, אבל רק כשבנצי לא לידם. אפשר גם להחזיר מישהו.'),
  },
  {
    cast: cast({ rosie: 1, bone: 1, rabbit: 1, plant: 1 }), seats: 1, stone: 0, best: 7,
    name: () => t('Rosie’s bone', 'העצם של רוזי'),
    tip: () => t('Rosie has a bone. When it’s next to her she’s busy chewing and leaves the rabbits alone. The bone has to cross as well.', 'לרוזי יש עצם. כשהעצם לידה היא עסוקה בלעיסה ועוזבת את הארנבים בשקט. גם העצם צריכה לעבור.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 2, plant: 3 }), seats: 2, stone: 0, best: 7,
    name: () => t('The big float', 'המצוף הגדול'),
    tip: () => t('A bigger float! Now two friends fit next to Bentzi. There are more of them, too.', 'מצוף גדול יותר! עכשיו יש מקום לשני חברים ליד בנצי. אבל גם יש יותר חברים.'),
  },
  {
    cast: cast({ rosie: 1, bone: 1, rabbit: 1, plant: 2, pot: 1 }), seats: 2, stone: 0, best: 9,
    name: () => t('The lemon tree', 'עץ הלימון'),
    tip: () => t('The lemon tree is heavy: it takes two places on the float. Rabbits like it as much as any other plant.', 'עץ הלימון כבד ותופס שני מקומות על המצוף. הארנבים אוהבים אותו כמו כל צמח אחר.'),
  },
  {
    cast: cast({ rosie: 1, bone: 1, rabbit: 2, plant: 1 }), seats: 1, stone: 0, best: 11,
    name: () => t('Back to one', 'שוב מקום אחד'),
    tip: () => t('The small float is back, with one place. The bone will come in handy.', 'המצוף הקטן חזר, ויש בו מקום אחד. העצם תעזור מאוד.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 1, plant: 1, pot: 2 }), seats: 2, stone: 0, best: 11,
    name: () => t('Two lemon trees', 'שני עצי לימון'),
    tip: () => t('Two heavy trees and one hungry rabbit.', 'שני עצים כבדים וארנב אחד רעב.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 2, pot: 2 }), seats: 2, stone: 1, best: 11,
    name: () => t('The turtles’ stone', 'האבן של הצבים'),
    tip: () => t('The turtles lend you their stone in the middle of the pool. One friend can wait there while you paddle.', 'הצבים משאילים לכם את האבן שלהם באמצע הבריכה. חבר אחד יכול לחכות עליה בזמן שחותרים.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 1, plant: 3 }), seats: 1, stone: 1, best: 11,
    name: () => t('Salad bar', 'בר סלטים'),
    tip: () => t('Three plants, one rabbit, and one place on the float. The stone is yours again.', 'שלושה צמחים, ארנב אחד ומקום אחד על המצוף. האבן שוב לרשותכם.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 2, plant: 2, pot: 1 }), seats: 2, stone: 1, best: 11,
    name: () => t('Full yard', 'חצר מלאה'),
    tip: () => t('Six friends, two places and one stone.', 'שישה חברים, שני מקומות ואבן אחת.'),
  },
  {
    cast: cast({ rosie: 1, bone: 1, rabbit: 3, plant: 1 }), seats: 1, stone: 1, best: 13,
    name: () => t('Three bunnies and a bone', 'שלושה ארנבים ועצם'),
    tip: () => t('One place, one stone, one bone, and three rabbits.', 'מקום אחד, אבן אחת, עצם אחת ושלושה ארנבים.'),
  },
  {
    cast: cast({ rosie: 1, rabbit: 2, plant: 2, pot: 2 }), seats: 2, stone: 1, best: 15,
    name: () => t('Moving day', 'עוברים דירה'),
    tip: () => t('The whole yard is moving. Take your time, this one is hard!', 'כל החצר עוברת צד. לא למהר, השלב הזה קשה!'),
  },
];

/** Three stars for the fewest trips, two for being close, one for getting there. With a hint, two at most. */
export const starsFor = (lv: Level, trips: number, hinted: boolean) => Math.min(hinted ? 2 : 3, trips <= lv.best ? 3 : trips <= lv.best + 4 ? 2 : 1);
