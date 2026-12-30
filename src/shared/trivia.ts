/**
 * Time-out trivia (Tidy the Closet, and solo Slugs and yard race). Each question has three answers; the first is the
 * right one and the gate shuffles them. Everyone gets these, children too, so keep every question friendly.
 * Add more freely: ids must be unique and stay stable.
 */
import { t } from './kidsMode';

export interface TriviaQuestion { id: string; q: string; answers: [string, string, string] }

export const TRIVIA: TriviaQuestion[] = [
  { id: 'bone', q: t('Which treat does Rosie like best?', 'איזה פינוק רוזי הכי אוהבת?'), answers: [t('A bone', 'עצם'), t('A shoe', 'נעל'), t('An umbrella', 'מטרייה')] },
  { id: 'turtle', q: t('What does a turtle carry on its back?', 'מה הצב נושא על הגב?'), answers: [t('Its shell', 'שריון'), t('A backpack', 'תיק גב'), t('A sofa', 'ספה')] },
  { id: 'legs-spider', q: t('How many legs does a spider have?', 'כמה רגליים יש לעכביש?'), answers: [t('Eight', 'שמונה'), t('Six', 'שש'), t('Ten', 'עשר')] },
  { id: 'octopus', q: t('How many arms does an octopus have?', 'כמה זרועות יש לתמנון?'), answers: [t('Eight', 'שמונה'), t('Four', 'ארבע'), t('Twelve', 'שתים עשרה')] },
  { id: 'closet', q: t('Where do clean shirts go when you tidy up?', 'איפה שמים חולצות נקיות כשמסדרים?'), answers: [t('In the closet', 'בארון'), t('In the fridge', 'במקרר'), t('Under the bed', 'מתחת למיטה')] },
  { id: 'planet', q: t('Which planet is closest to the Sun?', 'איזה כוכב לכת הכי קרוב לשמש?'), answers: [t('Mercury', 'חמה'), t('Mars', 'מאדים'), t('Saturn', 'שבתאי')] },
  { id: 'purple', q: t('What do you get when you mix blue and red?', 'איזה צבע מקבלים כשמערבבים כחול ואדום?'), answers: [t('Purple', 'סגול'), t('Green', 'ירוק'), t('Orange', 'כתום')] },
  { id: 'chess-start', q: t('Which colour moves first in chess?', 'איזה צבע מתחיל בשחמט?'), answers: [t('White', 'לבן'), t('Black', 'שחור'), t('Whoever is hungrier', 'מי שיותר רעב')] },
  { id: 'chess-knight', q: t('Which chess piece can jump over others?', 'איזה כלי שחמט יכול לקפוץ מעל כלים אחרים?'), answers: [t('The knight', 'הפרש'), t('The rook', 'הצריח'), t('The bishop', 'הרץ')] },
  { id: 'slug-snail', q: t('What does a snail have that a slug has not?', 'מה יש לחילזון ואין לחשופית?'), answers: [t('A big shell', 'קונכייה גדולה'), t('Wings', 'כנפיים'), t('Shoes', 'נעליים')] },
  { id: 'cat-purr', q: t('What is it called when a cat hums happily?', 'איך קוראים לזמזום של חתול מרוצה?'), answers: [t('Purring', 'גרגור'), t('Barking', 'נביחה'), t('Quacking', 'געגוע')] },
  { id: 'rabbit-baby', q: t('How does a bunny get around?', 'איך ארנב מתקדם?'), answers: [t('It hops', 'בקפיצות'), t('It slithers', 'בזחילה'), t('By bus', 'באוטובוס')] },
  { id: 'jaffa-orange', q: t('Which fruit made Jaffa famous?', 'איזה פרי פרסם את יפו בעולם?'), answers: [t('The orange', 'התפוז'), t('The banana', 'הבננה'), t('The apple', 'התפוח')] },
  { id: 'jaffa-sea', q: t('Which sea is next to Jaffa?', 'איזה ים נמצא ליד יפו?'), answers: [t('The Mediterranean', 'הים התיכון'), t('The Red Sea', 'ים סוף'), t('The Dead Sea', 'ים המלח')] },
  { id: 'challah', q: t('What is challah?', 'מה זו חלה?'), answers: [t('Braided bread', 'לחם קלוע'), t('A kind of soup', 'סוג של מרק'), t('A dance', 'ריקוד')] },
  { id: 'candles', q: t('How many candles are lit on the last night of Hanukkah, with the shamash?', 'כמה נרות דולקים בערב האחרון של חנוכה, כולל השמש?'), answers: [t('Nine', 'תשעה'), t('Seven', 'שבעה'), t('Twelve', 'שנים עשר')] },
  { id: 'hummus', q: t('What is hummus made from?', 'ממה מכינים חומוס?'), answers: [t('Chickpeas', 'מגרגירי חומוס'), t('Potatoes', 'מתפוחי אדמה'), t('Rice', 'מאורז')] },
  { id: 'dog-nose', q: t('What can dogs do far better than people?', 'מה כלבים עושים הרבה יותר טוב מבני אדם?'), answers: [t('Smell', 'מריחים'), t('Count', 'סופרים'), t('Fold laundry', 'מקפלים כביסה')] },
  { id: 'honey', q: t('Who makes honey?', 'מי מייצר דבש?'), answers: [t('Bees', 'דבורים'), t('Ants', 'נמלים'), t('Butterflies', 'פרפרים')] },
  { id: 'days', q: t('How many days are there in a leap year?', 'כמה ימים יש בשנה מעוברת לועזית?'), answers: ['366', '365', '360'] },
  { id: 'ice', q: t('What does water turn into when it freezes?', 'למה הופכים מים כשהם קופאים?'), answers: [t('Ice', 'לקרח'), t('Steam', 'לאדים'), t('Juice', 'למיץ')] },
  { id: 'triangle', q: t('How many sides does a triangle have?', 'כמה צלעות יש למשולש?'), answers: [t('Three', 'שלוש'), t('Four', 'ארבע'), t('Five', 'חמש')] },
  { id: 'whale', q: t('What is the biggest animal in the world?', 'מה החיה הגדולה בעולם?'), answers: [t('The blue whale', 'הלווייתן הכחול'), t('The elephant', 'הפיל'), t('Rosie after dinner', 'רוזי אחרי ארוחת ערב')] },
  { id: 'pyramids', q: t('In which country is the Great Pyramid of Giza?', 'באיזו מדינה נמצאת הפירמידה הגדולה של גיזה?'), answers: [t('Egypt', 'מצרים'), t('Greece', 'יוון'), t('Italy', 'איטליה')] },
];
