/**
 * Mom's phone calls: small talk with multiple-choice replies. One reply in each set wraps the
 * conversation up (it counts toward ending the call); the others invite more chat (Mom asks
 * another question). A call ends after `needed` wrap-up replies.
 */

import { t } from '../../../shared/kidsMode';

export interface Reply {
  text: string;
  wrap: boolean;
}

export interface Line {
  mom: string;
  replies: Reply[];
}

export const LINES: Line[] = [
  {
    mom: t('Hi sweetie! Did you remember to buy flowers for the table?', 'היי מתוק! זכרת לקנות פרחים לשולחן?'),
    replies: [
      { text: t('Yes, they are in a vase already. Love you!', 'כן, הם כבר באגרטל. אוהב אותך!'), wrap: true },
      { text: t('Which ones did you like last time? Roses? Tulips?', 'אילו פרחים אהבת בפעם שעברה? ורדים? צבעונים?'), wrap: false },
      { text: t('Funny story, the florist told me about his cousin...', 'סיפור מצחיק, מוכר הפרחים סיפר לי על בן הדוד שלו...'), wrap: false },
    ],
  },
  {
    mom: t('Is Shai eating enough? He looked thin at Rosh Hashana.', 'שי אוכל מספיק? בראש השנה הוא נראה לי רזה.'),
    replies: [
      { text: t('He is eating great, I promise. Shabbat shalom!', 'אוכל נהדר, מבטיח. שבת שלום!'), wrap: true },
      { text: t('Well, he started this new diet, let me explain it...', 'אז ככה, הוא התחיל דיאטה חדשה, תני לי להסביר...'), wrap: false },
      { text: t('Thin? What do you mean by thin exactly?', 'רזה? מה זה בעצם רזה?'), wrap: false },
    ],
  },
  {
    mom: t('Your father wants to know if the urn is on yet.', 'אבא שואל אם המיחם כבר דולק.'),
    replies: [
      { text: t('All under control, tell him not to worry.', 'הכול בשליטה, תגידי לו שלא ידאג.'), wrap: true },
      { text: t('Put him on, I want to ask about his knee.', 'תני לי אותו רגע, רציתי לשאול מה שלום הברך.'), wrap: false },
      { text: t('Which urn, the big one or the small one?', 'איזה מיחם, הגדול או הקטן?'), wrap: false },
    ],
  },
  {
    mom: t('Did you see the photo I sent to the family group?', 'ראית את התמונה ששלחתי בקבוצה המשפחתית?'),
    replies: [
      { text: t('Gorgeous! I will reply after Shabbat.', 'מהממת! אענה אחרי שבת.'), wrap: true },
      { text: t('Which one? There were forty-two photos.', 'איזו מהן? היו שם ארבעים ושתיים.'), wrap: false },
      { text: t('Who was the man in the blue hat?', 'מי היה האיש עם הכובע הכחול?'), wrap: false },
    ],
  },
  {
    mom: t('How is Rosie? Is she being a good girl?', 'מה שלום רוזי? היא ילדה טובה?'),
    replies: [
      { text: t('She is perfect. Sends kisses. Bye Mom!', 'היא מושלמת. שולחת נשיקות. ביי אמא!'), wrap: true },
      { text: t('She ate a whole kugel last week, let me tell you...', 'בשבוע שעבר היא אכלה קוגל שלם, תשמעי סיפור...'), wrap: false },
      { text: t('Want me to put her on the phone?', 'להביא אותה לטלפון?'), wrap: false },
    ],
  },
  {
    mom: t('Are you coming for lunch tomorrow or not?', 'אתם באים מחר לצהריים או לא?'),
    replies: [
      { text: t('Yes, we will be there at one. Shabbat shalom!', 'כן, נהיה אצלכם באחת. שבת שלום!'), wrap: true },
      { text: t('Depends, what are you making?', 'תלוי, מה את מבשלת?'), wrap: false },
      { text: t('Maybe? Who else is coming?', 'אולי? מי עוד בא?'), wrap: false },
    ],
  },
  {
    mom: t('Your cousin Noa got engaged! Did you hear?', 'נועה, בת הדודה שלך, התארסה! שמעת?'),
    replies: [
      { text: t('Mazal tov! I will call her after Shabbat.', 'מזל טוב! אתקשר אליה אחרי שבת.'), wrap: true },
      { text: t('To who? Tell me everything.', 'עם מי? ספרי לי הכול.'), wrap: false },
      { text: t('Wait, wasn\'t she with that guy from Haifa?', 'רגע, היא לא הייתה עם ההוא מחיפה?'), wrap: false },
    ],
  },
  {
    mom: t('It\'s very windy here. Is it windy where you are?', 'איזו רוח יש פה! גם אצלכם?'),
    replies: [
      { text: t('A little. Stay warm! Love you, bye!', 'קצת. תתלבשי חם! אוהב אותך, ביי!'), wrap: true },
      { text: t('How windy? Like, chairs-flying windy?', 'כמה רוח? כזאת שמעיפה כיסאות?'), wrap: false },
      { text: t('Did you close the balcony door?', 'סגרת את הדלת של המרפסת?'), wrap: false },
    ],
  },
  {
    mom: t('Did you make the challah yourself this week?', 'השבוע הכנת את החלה בעצמך?'),
    replies: [
      { text: t('Braiding it right now, actually!', 'בדיוק באמצע הקליעה!'), wrap: true },
      { text: t('Can you send me your recipe again?', 'תשלחי לי שוב את המתכון?'), wrap: false },
      { text: t('Should I use more honey this time?', 'לשים הפעם יותר דבש?'), wrap: false },
    ],
  },
  {
    mom: t('Your father found a new doctor. Very nice man.', 'אבא מצא רופא חדש. איש מקסים.'),
    replies: [
      { text: t('Great news. Give him a hug for me!', 'איזה יופי. חיבוק לאבא!'), wrap: true },
      { text: t('What kind of doctor? Is something wrong?', 'איזה רופא? קרה משהו?'), wrap: false },
      { text: t('Is he single? Asking for a friend.', 'הוא רווק? שואל בשביל חבר.'), wrap: false },
    ],
  },
  {
    mom: t('I saw a sale on towels. Do you need towels?', 'ראיתי מבצע על מגבות. אתם צריכים מגבות?'),
    replies: [
      { text: t('We are fine on towels, thanks Mom!', 'יש לנו מספיק מגבות, תודה אמא!'), wrap: true },
      { text: t('What colours do they have?', 'באילו צבעים יש?'), wrap: false },
      { text: t('How big? Bath towels or hand towels?', 'באיזה גודל? לגוף או לידיים?'), wrap: false },
    ],
  },
  {
    mom: t('Are you wearing a sweater? It gets cold at night.', 'יש עליך סוודר? בלילה נהיה קר.'),
    replies: [
      { text: t('Yes, I have one on. Shabbat shalom!', 'כן, יש עליי. שבת שלום!'), wrap: true },
      { text: t('It is actually pretty warm today.', 'האמת שדי חם היום.'), wrap: false },
      { text: t('Which sweater do you mean?', 'על איזה סוודר את מדברת?'), wrap: false },
    ],
  },
  {
    mom: t('Did you call your grandmother this week?', 'התקשרת לסבתא השבוע?'),
    replies: [
      { text: t('Yesterday! She sounded great.', 'אתמול! היא נשמעה מצוין.'), wrap: true },
      { text: t('No... is she upset with me?', 'לא... היא כועסת עליי?'), wrap: false },
      { text: t('What is her new number again?', 'מה המספר החדש שלה, תזכירי לי?'), wrap: false },
    ],
  },
  {
    mom: t('I made too much soup. I\'ll send some with Dad.', 'יצא לי יותר מדי מרק. אשלח לכם קצת עם אבא.'),
    replies: [
      { text: t('Thank you! We have soup on the plata already.', 'תודה! כבר יש לנו מרק על הפלטה.'), wrap: true },
      { text: t('Which soup? The one with kneidlach?', 'איזה מרק? זה עם הקניידלך?'), wrap: false },
      { text: t('When is he coming? Should we wait?', 'מתי הוא מגיע? לחכות לו?'), wrap: false },
    ],
  },
];

export interface CallState {
  /** Indices into LINES in play order. */
  queue: number[];
  /** Current line (index into queue). */
  pos: number;
  /** Shuffled reply order for the current line. */
  replyOrder: number[];
  wraps: number;
  needed: number;
  chats: number;
}

/** Deterministic PRNG (mulberry32) so tests and replays are stable. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], r: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newCall(needed: number, r: () => number, avoid: number[] = []): CallState {
  const fresh = shuffle(
    LINES.map((_, i) => i).filter((i) => !avoid.includes(i)),
    r,
  );
  const rest = shuffle(
    LINES.map((_, i) => i).filter((i) => avoid.includes(i)),
    r,
  );
  return { queue: [...fresh, ...rest], pos: 0, replyOrder: shuffle([0, 1, 2], r), wraps: 0, needed, chats: 0 };
}

export const currentLine = (c: CallState): Line => LINES[c.queue[c.pos % c.queue.length]];

export const isOver = (c: CallState) => c.wraps >= c.needed;

/** Pick the reply shown at slot `slot` (0..2). Returns the new state and whether it was a wrap-up reply. */
export function answer(c: CallState, slot: number, r: () => number): { state: CallState; wrap: boolean } {
  const reply = currentLine(c).replies[c.replyOrder[slot]];
  const wrap = reply.wrap;
  const state: CallState = {
    ...c,
    pos: c.pos + 1,
    replyOrder: shuffle([0, 1, 2], r),
    wraps: c.wraps + (wrap ? 1 : 0),
    chats: c.chats + (wrap ? 0 : 1),
  };
  return { state, wrap };
}

/** Lines already used in a call, so the next call can prefer fresh ones. */
export const usedLines = (c: CallState) => c.queue.slice(0, c.pos);