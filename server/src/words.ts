/** What the server says to people, in their own language. English is the key; whatever has no Hebrew here stays English. */
export type Lang = 'en' | 'he';
export const readLang = (v: unknown): Lang | null => (v === 'he' || v === 'en' ? v : null);
/** The page asks in its own language (Accept-Language); a browser's own list counts by its first entry. */
export const askedIn = (req: Request): Lang => (/^\s*(he|iw)\b/i.test(req.headers.get('Accept-Language') ?? '') ? 'he' : 'en');

const HE: Record<string, string> = {
  "That didn't go through. Reload the page and try again.": 'זה לא עבר. צריך לטעון את הדף מחדש ולנסות שוב.',
  'Too many tries. Wait an hour and try again.': 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד שעה.',
  'That sign-in ran out. Try again.': 'ההתחברות הזאת כבר לא בתוקף. אפשר לנסות שוב.',
  'That sign-in ran out. Go back to the game and try again.': 'ההתחברות הזאת כבר לא בתוקף. חוזרים למשחק ומנסים שוב.',
  'Too many new players today. Try again tomorrow.': 'הצטרפו היום יותר מדי שחקנים חדשים. אפשר לנסות שוב מחר.',
  'Pick a name of 2 to 20 letters or numbers.': 'צריך שם של 2 עד 20 אותיות או ספרות.',
  'Only admins can do this.': 'רק מנהלים יכולים לעשות את זה.',
  "That player isn't here any more.": 'השחקן הזה כבר לא כאן.',
  'Nothing to do.': 'אין מה לעשות.',
  "The accounts of the house's owners can't be changed.": 'אי אפשר לשנות את החשבונות של בעלי הבית.',
  "Only the house's owners can do this.": 'רק בעלי הבית יכולים לעשות את זה.',
  "Only the house's owners can change another admin.": 'רק בעלי הבית יכולים לשנות מנהל אחר.',
  'Allow them first.': 'קודם צריך לאשר אותם.',
  'Too many changes for one day. Try again tomorrow.': 'יותר מדי שינויים ליום אחד. אפשר לנסות שוב מחר.',
  'Enough alerts for today.': 'מספיק התראות להיום.',
  "That heart didn't go through. Try again.": 'הלב לא עבר. אפשר לנסות שוב.',
  "That's 200 hearts in a day. The next one can go tomorrow.": 'זה כבר 200 לבבות ביום אחד. הבא יוכל לצאת מחר.',
  'Too many phones linked today. Try again tomorrow.': 'חיברתם היום יותר מדי טלפונים. אפשר לנסות שוב מחר.',
  "That's a lot of switching for one day. It works again tomorrow.": 'זה המון הדלקות וכיבויים ליום אחד. מחר זה יעבוד שוב.',
  "That's a lot of new games for one day. Finish a few first.": 'זה המון משחקים חדשים ליום אחד. קודם מסיימים כמה.',
  'You have 60 games going. Finish or cancel a few first.': 'יש לכם 60 משחקים פתוחים. קודם מסיימים או מבטלים כמה.',
  'That link is broken.': 'הקישור הזה לא תקין.',
  "Google sign-in isn't switched on yet.": 'ההתחברות עם גוגל עוד לא הופעלה.',
  'Too much at once.': 'יותר מדי בבת אחת.',
  'Nothing here.': 'אין כאן כלום.',
  'That message was garbled.': 'ההודעה הגיעה משובשת.',
  'Sign in first.': 'קודם צריך להתחבר.',
  'Ben or Shay has to say yes first.': 'קודם צריך אישור מבן או משי.',
  "This account can't play here.": 'החשבון הזה לא יכול לשחק כאן.',
  'Sign in with Google.': 'צריך להתחבר עם גוגל.',
  "This invite isn't open any more. Ask for a new one.": 'ההזמנה הזאת כבר לא פתוחה. אפשר לבקש חדשה.',
  'Something went wrong on our side. Try again.': 'משהו השתבש אצלנו. אפשר לנסות שוב.',
  "Google's answer didn't check out. Try signing in again.": 'התשובה מגוגל לא עברה את הבדיקה. אפשר לנסות להתחבר שוב.',
  "Google isn't answering. Try again in a minute.": 'גוגל לא עונה. אפשר לנסות שוב בעוד דקה.',
  "Google hasn't confirmed that account's email address yet.": 'גוגל עוד לא אימתה את כתובת המייל של החשבון הזה.',
  "Alerts for the home lists aren't switched on yet.": 'ההתראות של רשימות הבית עוד לא הופעלו.',
  "This account isn't on the home lists.": 'החשבון הזה לא מחובר לרשימות הבית.',
  "This browser's alerts can't be used here.": 'אי אפשר להשתמש כאן בהתראות של הדפדפן הזה.',
  'That game exists already.': 'המשחק הזה כבר קיים.',
  'Pick a game.': 'צריך לבחור משחק.',
  'Someone else already took this invite. Ask for a new one.': 'מישהו אחר כבר לקח את ההזמנה הזאת. אפשר לבקש חדשה.',
  'This game has already started.': 'המשחק הזה כבר התחיל.',
  "This game isn't here any more.": 'המשחק הזה כבר לא כאן.',
  "That didn't go through. Try again.": 'זה לא עבר. אפשר לנסות שוב.',
  'This game is over.': 'המשחק הזה נגמר.',
  "The game hasn't started yet.": 'המשחק עוד לא התחיל.',
  "It isn't your move.": 'עכשיו לא תורכם.',
  "It isn't your turn.": 'עכשיו לא תורכם.',
  "That move isn't allowed.": 'המהלך הזה לא חוקי.',
  "That turn didn't come through.": 'התור הזה לא עבר.',
  'They still have time to come back.': 'עוד יש לצד השני זמן לחזור.',
  "This game isn't over yet.": 'המשחק הזה עוד לא נגמר.',
  "That one isn't in the house any more.": 'המכשיר הזה כבר לא בבית.',
  'The phone at home that does the switching is offline, so nothing was changed.': 'הטלפון בבית שמפעיל את המכשירים לא מחובר, אז שום דבר לא השתנה.',
  'Not a page.': 'זה לא דף.',
};
/** The same with a name in it. */
const PARTS: [RegExp, string][] = [
  [/^(.+) doesn't play online here any more\.$/, 'אי אפשר להתחיל משחק עם $1: החשבון כבר לא פעיל כאן.'],
  [/^(.+) can't do that\.$/, '$1: הפעולה הזאת לא אפשרית.'],
  [/^The phone at home didn't answer\. Check whether (.+) did it before you try again\.$/, 'הטלפון בבית לא ענה. כדאי לבדוק מה קרה עם $1 לפני שמנסים שוב.'],
  [/^(.+) is offline\. Is it switched off at the wall\?$/, '$1: אין חיבור. אולי זה כבוי בקיר?'],
  [/^(.+) didn't do it\. Try again\.$/, '$1: זה לא הצליח. אפשר לנסות שוב.'],
];
export function say(message: string, lang: Lang): string {
  if (lang !== 'he') return message;
  if (Object.hasOwn(HE, message)) return HE[message];
  for (const [en, he] of PARTS) if (en.test(message)) return message.replace(en, he);
  return message;
}
/** An alert is written in both languages, and each phone gets the one of the person it belongs to. */
export type Both = Record<Lang, string>;
export const both = (en: string, he: string): Both => ({ en, he });
