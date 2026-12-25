/**
 * What gets thrown: cleans up the shopping list, picks a drawing for each item by its words (English or Hebrew),
 * and supplies the made-up practice list and the things that are not on the list. No DOM, no storage.
 */

export type Section = 'produce' | 'dairy' | 'bakery' | 'meat' | 'pantry' | 'drinks' | 'house' | 'other';
export type Kind =
  | 'tomato' | 'apple' | 'orange' | 'lemon' | 'onion' | 'garlic' | 'potato' | 'carrot' | 'cucumber' | 'pepper' | 'eggplant'
  | 'banana' | 'avocado' | 'lettuce' | 'herbs' | 'broccoli' | 'mushroom' | 'grapes' | 'strawberry' | 'melon' | 'corn'
  | 'milk' | 'tub' | 'cheese' | 'butter' | 'eggs' | 'icecream'
  | 'bread' | 'pita' | 'cookie'
  | 'chicken' | 'meat' | 'fish' | 'sausage'
  | 'sack' | 'pasta' | 'can' | 'jar' | 'oil' | 'shaker' | 'cereal' | 'coffee' | 'tea' | 'chocolate' | 'chips' | 'nuts'
  | 'water' | 'juice' | 'soda' | 'wine' | 'beer'
  | 'roll' | 'soap' | 'spray' | 'sponge' | 'trashbags' | 'battery' | 'bulb' | 'toothpaste' | 'tissues' | 'foil' | 'pet' | 'candle' | 'medicine' | 'flower'
  | 'sock' | 'duck' | 'ticket' | 'parcel';

export interface Item {
  id: number;
  /** Exactly what the list says. */
  text: string;
  kind: Kind;
  section: Section;
}

const SECTIONS: Record<Exclude<Section, 'other'>, Kind[]> = {
  produce: ['tomato', 'apple', 'orange', 'lemon', 'onion', 'garlic', 'potato', 'carrot', 'cucumber', 'pepper', 'eggplant', 'banana', 'avocado', 'lettuce', 'herbs', 'broccoli', 'mushroom', 'grapes', 'strawberry', 'melon', 'corn', 'flower'],
  dairy: ['milk', 'tub', 'cheese', 'butter', 'eggs', 'icecream'],
  bakery: ['bread', 'pita', 'cookie'],
  meat: ['chicken', 'meat', 'fish', 'sausage'],
  pantry: ['sack', 'pasta', 'can', 'jar', 'oil', 'shaker', 'cereal', 'coffee', 'tea', 'chocolate', 'chips', 'nuts'],
  drinks: ['water', 'juice', 'soda', 'wine', 'beer'],
  house: ['roll', 'soap', 'spray', 'sponge', 'trashbags', 'battery', 'bulb', 'toothpaste', 'tissues', 'foil', 'pet', 'candle', 'medicine'],
};
export const SECTION_ORDER: Section[] = ['produce', 'dairy', 'bakery', 'meat', 'pantry', 'drinks', 'house', 'other'];
const SECTION_OF = new Map<Kind, Section>();
for (const s of Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]) for (const k of SECTIONS[s]) SECTION_OF.set(k, s);
export const sectionOf = (k: Kind): Section => SECTION_OF.get(k) ?? 'other';

/** First match wins, so packaged things ("tomato paste", "orange juice") come before the plain ingredient. */
const WORDS: [Kind, string, string][] = [
  ['foil', 'foil|baking paper|parchment|cling ?film|plastic wrap', 'נייר כסף|נייר אלומיניום|נייר אפי|ניילון נצמד'],
  ['tissues', 'tissue|wipe|napkin|diaper|nappy|nappies', 'מגבונ|טישו|ממחטות|מפיות|חיתול'],
  ['roll', 'toilet paper|toilet roll|paper towel|kitchen roll|loo roll', 'נייר טואלט|נייר סופג|מגבות נייר|נייר'],
  ['toothpaste', 'tooth ?paste|tooth ?brush|floss', 'משחת שיניים|מברש|מברשת שיניים|חוט דנטלי'],
  ['trashbags', '(?:trash|garbage|bin|freezer|sandwich|zip ?lock) ?bag|bin liner', 'שקיות|שקית'],
  ['pet', 'dog|cat|kibble|litter|pet food|bone', 'כלב|כלבה|כלבים|רוזי|חתול|חתולים|בונזו|דוגלי|עצם'],
  ['medicine', 'medicine|pill|vitamin|plaster|band-?aid|painkiller|aspirin|paracetamol|ibuprofen', 'תרופ|כדור|כדורי|ויטמינ|פלסטר|אקמול|נורופן'],
  ['battery', 'batter(?:y|ie)', 'סולל'],
  ['bulb', 'bulb', 'נורה|נורות'],
  ['candle', 'candle|match(?:es)?', 'נר|נרות|גפרור'],
  ['spray', 'spray|window cleaner|cleaner', 'ספריי|תרסיס|מנקה|חומר ניקוי'],
  ['sponge', 'sponge|scrubber|scourer|cloth', 'ספוג|ספוגי|סקוץ|מטלית|מטליות|סמרטוט'],
  ['soap', 'soap|shampoo|conditioner|detergent|bleach|softener|washing powder|dishwasher|shower gel|deodorant|sun ?screen', 'סבון|שמפו|מרכך|אקונומיק|אבקת כביסה|נוזל|טבליות|מדיח|דאודורנט|קרם'],
  ['icecream', 'ice ?cream|popsicle|ice lolly', 'גלידה|גלידות|ארטיק|קרטיב'],
  ['juice', 'juice|squash|lemonade|smoothie', 'מיץ|מיצ|לימונדה'],
  ['soda', 'coke|cola|soft drink|sprite|fanta|energy drink', 'קולה|משקה|ספרייט|פאנטה'],
  ['wine', 'wine|prosecco|champagne|vodka|whisk(?:e)?y|arak|gin|rum', 'יין|יינ|וודקה|ויסקי|ערק|קאווה'],
  ['beer', 'beer|cider', 'בירה|בירות'],
  ['water', 'water|soda|sparkling', 'מים|סודה'],
  ['cereal', 'cereal|corn ?flakes|granola|muesli|oat(?:meal)?|porridge', 'קורנפלקס|דגני|גרנולה|שיבולת|קוואקר|מוזלי'],
  ['coffee', 'coffee|espresso|capsule', 'קפה|קפסולות|אספרסו'],
  ['tea', 'tea|tea ?bag|chamomile', 'תה|קמומיל'],
  ['chocolate', 'chocolate|cocoa|candy|candies|sweet|gum', 'שוקולד|קקאו|סוכרי|סוכריות|ממתק|מסטיק'],
  ['chips', 'chip|crisp|cracker|pretzel|popcorn|bamba|bissli|snack', "חטיף|חטיפי|ביסלי|במבה|צ'?יפס|פופקורן|קרקר|בייגלה"],
  ['can', 'tuna|canned|can|tin|tinned|tomato (?:paste|puree)|crushed tomato(?:e)?|chopped tomato(?:e)?|coconut milk|coconut cream|chick ?pea|beans', 'טונה|שימורי|קופסת|פחית|רסק|חלב קוקוס|קרם קוקוס|גרגירי|שעועית'],
  ['jar', 'peanut butter|almond butter|jam|honey|tahini|tehina|olive(?!s? oil)|pickle|ketchup|mayo|mayonnaise|mustard|sauce|spread|nutella|date syrup|silan|pesto|salsa', "חמאת בוטנים|ריבה|ריבת|דבש|טחינה|זיתים|חמוצים|קטשופ|מיונז|חרדל|רוטב|ממרח|סילאן|פסטו|סחוג|אריסה"],
  ['oil', 'oil|vinegar|soy|tabasco|hot sauce', 'שמן|חומץ|סויה|טבסקו'],
  ['shaker', 'black pepper|salt|spice|cumin|paprika|cinnamon|turmeric|oregano|za.?atar|baking powder|yeast|vanilla', 'פלפל שחור|מלח|תבלינ|תבלין|כמון|פפריקה|קינמון|כורכום|אורגנו|זעתר|אבקת אפי|שמרים|וניל'],
  ['pasta', 'pasta|spaghetti|noodle|macaroni|penne|lasagn[ae]|gnocchi', 'פסטה|ספגטי|אטריות|נודלס|מקרוני|פנה|לזניה|ניוקי'],
  ['sack', 'rice|flour|sugar|couscous|lentil|bulgur|quinoa|semolina|bread ?crumb|corn ?flour|starch', 'אורז|קמח|סוכר|קוסקוס|עדשים|פתיתים|בורגול|קינואה|סולת|פירורי|קורנפלור'],
  ['nuts', 'nut|walnut|almond|cashew|peanut|pecan|pistachio|seed|raisin|date', 'אגוז|אגוזי|שקד|שקדים|קשיו|בוטנים|פקאן|פיסטוק|גרעינ|צימוק|תמר|תמרים'],
  ['eggs', 'egg', 'ביצה|ביצים'],
  ['tub', 'yog(?:h)?urt|cottage|sour cream|cream cheese|hummus|houmous|labane|labneh|pudding|cream', 'יוגורט|קוטג|שמנת|חומוס|לבנה|מעדן|מעדני|סלט'],
  ['cheese', 'cheese|mozzarella|parmesan|feta|cheddar|halloumi|gouda', 'גבינה|גבינת|גבינות|גבנ|מוצרלה|פרמזן|פטה|צ.?דר|חלומי|בולגרית|צהובה'],
  ['butter', 'butter|margarine|tofu', 'חמאה|מרגרינה|טופו'],
  ['milk', 'milk|kefir', 'חלב|קפיר|משקה שיבולת'],
  ['pita', 'pita|tortilla|wrap|flat ?bread|laff?a', 'פיתה|פיתות|טורטייה|טורטיות|לאפה|לאפות'],
  ['bread', 'bread|challah|baguette|bun|roll|toast|bagel|loaf|loaves', 'לחם|לחמני|חלה|חלות|באגט|טוסט'],
  ['cookie', 'cookie|biscuit|cake|croissant|pastr(?:y|ie)|muffin|wafer', 'עוגה|עוגת|עוגיות|עוגיי|ביסקוויט|קרואסון|מאפה|מאפים|ופל'],
  ['chicken', 'chicken|turkey|schnitzel|wing|drumstick', 'עוף|הודו|שניצל|כנפיים|פרגי'],
  ['sausage', 'sausage|hot ?dog|salami|pastrami|ham|bacon', 'נקניק|סלמי|פסטרמה|בייקון'],
  ['fish', 'fish|salmon|cod|tilapia|sardine|shrimp|herring', 'דג|דגים|סלמון|אמנון|סרדינ|שרימפס|הרינג'],
  ['meat', 'meat|beef|steak|mince|kebab|lamb|burger|entrecote', 'בשר|סטייק|טחון|קבב|כבש|המבורגר|אנטריקוט'],
  ['corn', 'corn', 'תירס'],
  ['potato', 'potato(?:e)?|yam', 'תפוחי אדמה|תפוח אדמה|תפוד|תפודים|בטטה|בטטות'],
  ['tomato', 'tomato(?:e)?', 'עגבני'],
  ['apple', 'apple|pear|peach|plum|nectarine|mango(?:e)?|fruit', 'תפוח|אגס|אפרסק|שזיפ|נקטרינ|מנגו|פירות|פרי'],
  ['orange', 'orange|clementine|mandarin|tangerine|grapefruit|persimmon', 'תפוז|קלמנטינ|מנדרינ|אשכולית|אשכוליות|פומל|אפרסמון'],
  ['lemon', 'lemon|lime', 'לימון|לימונים|ליים'],
  ['onion', 'onion|shallot|leek|scallion', 'בצל|כרישה|שאלוט'],
  ['garlic', 'garlic|ginger', "שום|ג'?ינג'?ר"],
  ['carrot', 'carrot|parsnip', 'גזר'],
  ['cucumber', 'cucumber|zucchini|courgette|squash', 'מלפפון|קישוא'],
  ['pepper', 'pepper|chil(?:l)?i|jalape.o', "פלפל|גמבה|צ'?ילי|חלפיניו"],
  ['eggplant', 'eggplant|aubergine|beet(?:root)?', 'חציל|סלק'],
  ['banana', 'banana', 'בננה|בננות'],
  ['avocado', 'avocado(?:e)?', 'אבוקדו'],
  ['broccoli', 'broccoli|cauliflower', 'ברוקולי|כרובית'],
  ['lettuce', 'lettuce|salad|spinach|cabbage|kale|rocket|arugula|chard|celery|vegetable|greens', 'חסה|כרוב|תרד|קייל|רוקט|מנגולד|סלרי|ירק|ירקות'],
  ['herbs', 'parsley|coriander|cilantro|mint|dill|basil|herb|thyme|rosemary', 'פטרוזיליה|כוסברה|נענע|שמיר|בזיליקום|עשבי|תימין|רוזמרין'],
  ['mushroom', 'mushroom', 'פטרי'],
  ['grapes', 'grape|blueberr(?:y|ie)|cherr(?:y|ie)', 'ענבים|אוכמני|דובדבנ|פירות יער'],
  ['strawberry', 'strawberr(?:y|ie)|raspberr(?:y|ie)|berr(?:y|ie)', 'תות|תותים|פטל'],
  ['melon', 'melon|watermelon|pineapple|pumpkin', 'אבטיח|מלון|אננס|דלעת'],
  ['flower', 'flower|pot plant|potting soil', 'פרחים|פרח|עציץ|זר|אדמה'],
];
const HE_START = '(?:^|[^\\u05d0-\\u05ea])[והבל]?';
// a short Hebrew word has to stand alone (נר, תה, דג); a longer one may be a stem (עגבני…)
const he = (words: string) => words.split('|').map((w) => (w.replace(/[^\u05d0-\u05ea]/g, '').length <= 3 ? `${w}(?![\\u05d0-\\u05ea])` : w)).join('|');
const RULES: [Kind, RegExp][] = WORDS.map(([k, en, h]) => [k, new RegExp(`\\b(?:${en})(?:s|es)?\\b|${HE_START}(?:${he(h)})`, 'i')]);

export const hasHebrew = (s: string) => /[\u05d0-\u05ea]/.test(s);
export function kindOf(text: string): Kind {
  const s = text.replace(/[\u05f3\u2019`]/g, "'").replace(/[\u0591-\u05c7]/g, '');
  for (const [k, re] of RULES) if (re.test(s)) return k;
  return 'parcel';
}

const tidy = (s: string) => s.replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
const same = (s: string) => tidy(s).toLocaleLowerCase();

/** The list as it will be played: blanks and repeats dropped, everything else kept word for word. */
export function toItems(texts: readonly unknown[]): Item[] {
  const seen = new Set<string>();
  const out: Item[] = [];
  for (const raw of texts) {
    if (typeof raw !== 'string') continue;
    const text = tidy(raw);
    if (!text || seen.has(same(text))) continue;
    seen.add(same(text));
    const kind = kindOf(text);
    out.push({ id: out.length, text, kind, section: sectionOf(kind) });
  }
  return out;
}

/** A made-up list for anyone who isn't signed in, or has nothing to buy. */
export const PRACTICE: [en: string, he: string][] = [
  ['Tomatoes', 'עגבניות'], ['Milk', 'חלב'], ['Eggs', 'ביצים'], ['Bread', 'לחם'], ['Lemons', 'לימונים'],
  ['Toilet paper', 'נייר טואלט'], ['Coffee', 'קפה'], ['Yellow cheese', 'גבינה צהובה'], ['Dish soap', 'סבון כלים'], ['Dog food', 'אוכל לכלבה'],
];

const DECOYS: [en: string, he: string][] = [
  ['Pineapple', 'אננס'], ['Batteries', 'סוללות'], ['Eggplant', 'חציל'], ['Popcorn', 'פופקורן'], ['Sardines', 'סרדינים'], ['Mushrooms', 'פטריות'],
  ['Mustard', 'חרדל'], ['Noodles', 'אטריות'], ['Croissants', 'קרואסונים'], ['Ice cream', 'גלידה'], ['Candles', 'נרות'], ['Broccoli', 'ברוקולי'],
  ['Beer', 'בירה'], ['Tea bags', 'תה'], ['Light bulbs', 'נורות'], ['Salami', 'סלמי'], ['Strawberries', 'תותים'], ['Cola', 'קולה'], ['Bananas', 'בננות'], ['Foil', 'נייר כסף'],
];
/** Never groceries, so there is always something that can't be on the list. */
const SILLY: [en: string, he: string, kind: Kind][] = [
  ['One left sock', 'גרב שמאל אחת', 'sock'], ['A tram ticket', 'כרטיס לרכבת הקלה', 'ticket'], ['A bath duck', 'ברווז לאמבטיה', 'duck'],
];

/** `n` things that are not on the list and don't look like anything on it. Ids are negative. */
export function decoysFor(items: readonly Item[], n: number, rnd: () => number): Item[] {
  const kinds = new Set(items.map((i) => i.kind));
  const heShare = items.length ? items.filter((i) => hasHebrew(i.text)).length / items.length : 0;
  const pool: Item[] = [];
  const add = (en: string, h: string, kind: Kind) => { if (!kinds.has(kind)) pool.push({ id: 0, text: rnd() < heShare ? h : en, kind, section: 'other' }); };
  for (const [en, h] of DECOYS) add(en, h, kindOf(en));
  const silly = SILLY.map(([en, h, kind]) => ({ id: 0, text: rnd() < heShare ? h : en, kind, section: 'other' as Section })).filter((s) => !kinds.has(s.kind));
  shuffle(pool, rnd); shuffle(silly, rnd);
  const out = [...silly.slice(0, 1), ...pool, ...silly.slice(1)].slice(0, n);
  return shuffle(out, rnd).map((d, i) => ({ ...d, id: -1 - i }));
}

export function shuffle<T>(a: T[], rnd: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
