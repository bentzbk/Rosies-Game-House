/**
 * Made-up data. Nobody's name, shop, amount or account here is real, and nothing real belongs in this file.
 * The private data will have the same shape.
 */
const people = [{ id: 'a', name: 'Noa' }, { id: 'b', name: 'Omer' }];
const cats = [['pay', 'משכורת', 'in'], ['other-in', 'הכנסה אחרת', 'in'], ['rent', 'שכירות וחשבונות', 'live'], ['food', 'סופר ומזון', 'live'],
  ['lunch', 'ארוחות צהריים', 'live'], ['dog', 'הכלב', 'live'], ['health', 'בריאות', 'live'], ['ride', 'תחבורה', 'live'], ['cover', 'ביטוחים', 'live'],
  ['out', 'אוכל בחוץ', 'fun'], ['play', 'פנאי ובילוי', 'fun'], ['trip-sea', 'חופשה: אי הדוגמה', 'fun'], ['trip-hill', 'חופשה: הר הדוגמה', 'fun'],
  ['save', 'חיסכון', 'save'], ['give', 'תרומות', 'give'], ['card', 'חיוב כרטיס מפורט', 'skip']].map(([id, name, kind], order) => ({ id, name, kind, order }));
const months = ['2030-01', '2030-02', '2030-03', '2030-04'];
const rows = [];
const add = (m, day, who, text, amount, cat, from = 'כרטיס לדוגמה') => rows.push({ id: `d${rows.length + 1}`, day: `${m}-${String(day).padStart(2, '0')}`, month: m, who, text, amount, cat, from });
months.forEach((m, i) => {
  const bank = 'בנק לדוגמה';
  add(m, 1, 'a', 'משכורת, חברה לדוגמה', -12000, 'pay', bank);
  add(m, 1, 'b', 'משכורת, סטודיו לדוגמה', -12000, 'pay', bank);
  add(m, 2, 'b', 'שכר דירה', 5000, 'rent', bank);
  add(m, 3, 'a', 'חשמל ומים', 380 + i * 25, 'rent', bank);
  add(m, 4, 'a', 'סופר הדוגמה', 610 + i * 30, 'food');
  add(m, 11, 'b', 'סופר הדוגמה', 540 - i * 20, 'food');
  add(m, 19, 'a', 'משלוחי הדוגמה', 320, 'out');
  add(m, 21, 'b', 'משלוחי הדוגמה', 95, 'out');
  add(m, 7, 'b', 'בית קפה הדוגמה', 48, 'out');
  add(m, 9, 'b', 'בית קפה הדוגמה', 62, 'out');
  add(m, 12, 'a', 'מסעדת הדוגמה', 260 + i * 15, 'out');
  add(m, 14, 'a', 'קולנוע הדוגמה', 90, 'play');
  add(m, 15, 'b', 'מזון לכלב', 210, 'dog');
  add(m, 16, 'a', 'אוטובוס ורכבת', 140, 'ride');
  add(m, 17, 'b', 'בית מרקחת הדוגמה', 75 + i * 10, 'health');
  add(m, 18, 'a', 'ביטוח לדוגמה', 230, 'cover', bank);
  add(m, 20, 'a', 'הפקדה לקופה פתוחה', 1500, 'save', bank);
  add(m, 20, 'b', 'הפקדה לקופה פתוחה', 1500, 'save', bank);
  add(m, 22, 'a', 'עמותת הדוגמה', 600, 'give', bank);
  add(m, 23, 'b', 'מקלט הדוגמה', 500, 'give', bank);
  add(m, 10, 'a', 'חיוב כרטיס', 2050 + i * 60, 'card', bank);
});
add('2030-02', 13, 'a', 'טיסות לאי הדוגמה', 1900, 'trip-sea');
add('2030-02', 24, 'b', 'מלון באי הדוגמה', 1650, 'trip-sea');
add('2030-04', 6, 'b', 'צימר בהר הדוגמה', 1100, 'trip-hill');
add('2030-03', 8, 'a', 'וטרינר הדוגמה', 450, 'dog');
add('2030-04', 24, 'a', 'חנות לא מוכרת 17', 340, 'play');
add('2030-04', 25, 'b', 'העברה נכנסת', -200, 'other-in', 'בנק לדוגמה');
const id = (text) => rows.find((r) => r.text === text).id;

export default {
  people, cats, rows,
  updated: '2030-04-26',
  rules: [
    { text: 'משלוחי הדוגמה', over: 200, cat: 'food' },
    { text: 'בית קפה הדוגמה', who: 'b', days: [0, 1, 2, 3, 4], cat: 'lunch' },
  ],
  choices: {},
  questions: [{ id: 'q1', row: id('חנות לא מוכרת 17'), ask: 'What did you buy here?' }, { id: 'q3', rows: rows.filter((r) => r.text === 'קולנוע הדוגמה').map((r) => r.id), ask: 'Is this always a night out?' }, { id: 'q2', row: id('העברה נכנסת'), ask: 'What was this transfer for?' }],
  funds: [
    { id: 'f1', name: 'קופה פתוחה לדוגמה', who: 'a', open: true, balance: 42000, year: 3.1, asOf: '2030-03-31', facts: [['Track', 'מניות לדוגמה'], ['Fee', '0.4%'], ['Money out', 'בכל זמן']], note: 'קופה מומצאת.' },
    { id: 'f2', name: 'תיק השקעות לדוגמה', who: 'b', open: true, balance: 38000, year: 2.4, asOf: '2030-03-31' },
    { id: 'f3', name: 'פנסיה לדוגמה', who: 'a', open: false, balance: 90000, year: 4.0, asOf: '2030-03-31' },
    { id: 'f4', name: 'קרן השתלמות לדוגמה', who: 'b', open: false, balance: 35000, year: 3.6, asOf: '2030-03-31' },
    { id: 'f5', name: 'פנסיה בלי דוח לדוגמה', who: 'b', open: false, balance: null, year: null, asOf: null },
  ],
  trip: { share: 0.1, base: [{ label: 'January to February', amount: 6000 }], live: { from: '2030-03-01', who: 'a', words: ['הפקדה לקופה'] } },
  payslips: months.map((month) => ({ who: 'a', month, gross: 17000, tax: 3400, saved: 1600, net: 12000, extra: 0 })),
  tips: ['דמי הניהול בקרן לדוגמה גבוהים מהמקובל.'],
  sources: [{ name: 'בנק לדוגמה', note: 'עד 26.04', state: 'yes' }, { name: 'כרטיס לדוגמה', note: 'חיוב אחד בלי פירוט', state: 'part' }, { name: 'דוח פנסיה לדוגמה', note: 'לא הועלה', state: 'no' }],
  policies: [
    { id: 'p1', name: 'בריאות לדוגמה', people: ['Noa', 'Omer'], covers: ['ניתוחים', 'תרופות'], month: 130, until: '2030-12-31' },
    { id: 'p2', name: 'בריאות נוספת לדוגמה', people: ['Noa'], covers: ['ניתוחים'], month: 45, until: '2030-09-30' },
    { id: 'p5', name: 'ביטוח חודשי לדוגמה', who: 'a', people: ['Noa'], covers: [], month: 200, until: '', match: '^ביטוח לדוגמה$', usage: '', note: 'החיוב גבוה מהמחיר.' },
    { id: 'p3', name: 'דירה לדוגמה', people: ['Home'], covers: ['תכולה', 'צד שלישי'], month: 55, until: '2030-06-30' },
    { id: 'p4', name: 'כלב לדוגמה', people: ['The dog'], covers: ['וטרינר'], month: 70, guess: true, until: '' },
  ],
};
