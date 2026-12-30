/** The dogs Rosie can befriend: how they look and how they play. */
import { t } from '../../shared/kidsMode';
export interface Look {
  coat: string; patch: string; head: string; blaze?: string; ear: 'flop' | 'point' | 'curl';
  tail: 'thin' | 'curl' | 'bushy' | 'stub'; size: number; leg: number; body: number; collar: string; spots?: boolean; bandana?: string;
}
export interface DogDef {
  name: string; line: string; look: Look;
  /** How fast it runs (1 is usual), and how far its bark reaches in squares (0: it does not bark). */
  fast: number; loud: number;
  /** Hebrew needs to know. */
  girl?: true;
}
const L = (o: Partial<Look>): Look => ({
  coat: '#d9a566', patch: '#8a5a2e', head: '#d9a566', ear: 'flop', tail: 'thin', size: 1, leg: 1, body: 1, collar: '#d9483b', ...o,
});

export const ROSIE_LOOK: Look = L({ coat: '#f6f3ea', patch: '#1b1a1d', head: '#1b1a1d', blaze: '#f6f3ea', leg: 1.15, collar: '#1f9aa6', spots: true });

export const DOGS: DogDef[] = [
  { name: t('Falafel', 'פלאפל'), line: t('Round, friendly and slow.', 'עגול, חברותי ואיטי.'), fast: 1, loud: 0,
    look: L({ coat: '#c98f4e', head: '#b57a3c', body: 1.2, leg: 0.8, tail: 'curl' }) },
  { name: t('Pitzi', 'פיצי'), line: t('Tiny legs, enormous dreams of bones.', 'רגליים קטנטנות, חלומות ענקיים על עצמות.'), fast: 0.95, loud: 0,
    look: L({ coat: '#f1dfc0', head: '#e8cfa4', size: 0.72, ear: 'point', tail: 'bushy', collar: '#c0386a' }) },
  { name: t('Shoko', 'שוקו'), line: t('Would rather have a ball, but a bone will do.', 'מעדיף כדור, אבל גם עצם זה בסדר.'), fast: 1.05, loud: 0,
    look: L({ coat: '#6b4128', head: '#5d3722', size: 1.08, collar: '#e8b23a' }) },
  { name: t('Zaatar', 'זעתר'), line: t('Yaps. Run when the red circle shows!', 'נבחן קטן. כשמופיע עיגול אדום, בורחים!'), fast: 1, loud: 1.9,
    look: L({ coat: '#b9ab8c', head: '#8b8064', size: 0.88, ear: 'point', tail: 'stub', bandana: '#4d8a4a' }) },
  { name: t('Limon', 'לימון'), line: t('Gets the zoomies and cannot stop.', 'מקבל שיגעון ריצה ולא מצליח לעצור.'), fast: 1.12, loud: 0,
    look: L({ coat: '#edbf5d', head: '#edbf5d', blaze: '#fff6e0', patch: '#fff6e0', leg: 0.55, body: 1.25, ear: 'point', tail: 'stub', collar: '#2f8f86' }) },
  { name: t('Baron', 'ברון'), line: t('A gentleman the size of a sofa, with a bark to match.', 'ג׳נטלמן בגודל של ספה, והנביחה בהתאם.'), fast: 1.14, loud: 2.6,
    look: L({ coat: '#6c7480', head: '#5c6470', size: 1.35, leg: 1.2, ear: 'point', collar: '#e9e2cf' }) },
  { name: t('Nana', 'ננה'), line: t('Old, curly and sly. Waits for you, then barks.', 'זקנה, מתולתלת וערמומית. מחכה שתתקרבו, ואז נובחת.'), girl: true, fast: 1.02, loud: 2.4,
    look: L({ coat: '#eeeae2', head: '#e2ddd2', ear: 'curl', tail: 'bushy', collar: '#8c5aa8' }) },
  { name: t('Burekas', 'בורקס'), line: t('Messy, hungry, fast on short legs.', 'מבולגן, רעב ומהיר על רגליים קצרות.'), fast: 1.05, loud: 1.9,
    look: L({ coat: '#e9dcc8', patch: '#a8673a', head: '#a8673a', blaze: '#f4ead8', body: 1.3, leg: 0.65, tail: 'stub', collar: '#26546e' }) },
  { name: t('Tahini', 'טחינה'), line: t('The fastest thing in the neighbourhood.', 'הכי מהירה בשכונה.'), girl: true, fast: 1.12, loud: 0,
    look: L({ coat: '#d8c9a8', head: '#c9b78f', leg: 1.35, size: 1.02 }) },
  { name: t('Kookoo', 'קוקו'), line: t('You can hear this one from the sea.', 'את הנביחה שלו שומעים עד הים.'), fast: 1, loud: 2.6,
    look: L({ coat: '#7f8a96', head: '#59636e', blaze: '#f3f3ef', patch: '#f3f3ef', ear: 'point', tail: 'curl', size: 1.08, collar: '#1f9aa6' }) },
  { name: t('Sardine', 'סרדין'), line: t('Slippery, spotty, never where you think.', 'חלקלק ומנוקד, אף פעם לא איפה שחושבים.'), fast: 1, loud: 2,
    look: L({ coat: '#f4f1e8', patch: '#2c2c30', head: '#f4f1e8', spots: true, collar: '#e8b23a' }) },
  { name: t('The Captain', 'הקפטן'), line: t('Rules every bone for miles around.', 'שולט בכל העצמות בסביבה.'), fast: 1, loud: 2.5,
    look: L({ coat: '#3a3330', head: '#2b2623', blaze: '#b07a44', patch: '#b07a44', size: 1.25, tail: 'bushy', bandana: '#c23b32' }) },
  { name: t('Melon', 'מלון'), line: t('Sweet, spotty and always hungry.', 'מתוק, מנוקד ותמיד רעב.'), fast: 0.95, loud: 2.2,
    look: L({ coat: '#f0e6d0', patch: '#c97b4a', head: '#c97b4a', blaze: '#f7efe0', spots: true, body: 1.1, collar: '#4d8a4a' }) },
  { name: t('Bamba', 'במבה'), line: t('Small, golden, gone before you blink.', 'קטנה וזהובה, ונעלמת לפני שמספיקים למצמץ.'), girl: true, fast: 1.14, loud: 0,
    look: L({ coat: '#e6b25a', head: '#dba349', size: 0.75, ear: 'curl', tail: 'curl', collar: '#c23b32' }) },
  { name: t('Goal', 'גול'), line: t('Lives behind the stadium. Never stops running.', 'גר ליד האצטדיון ולא מפסיק לרוץ.'), fast: 1, loud: 1.9,
    look: L({ coat: '#2f2f35', patch: '#f3f3ef', head: '#2f2f35', blaze: '#f3f3ef', leg: 1.2, collar: '#e0492f' }) },
  { name: t('Striker', 'סטרייקר'), line: t('Takes the shortest way, every time.', 'תמיד בוחר בדרך הכי קצרה.'), fast: 1.04, loud: 2.4,
    look: L({ coat: '#b86b3c', head: '#a65c30', ear: 'point', leg: 1.25, tail: 'thin', collar: '#f3f3ef' }) },
  { name: t('Antika', 'אנטיקה'), line: t('Sleeps in the market. Knows every burrow.', 'ישנה בשוק ומכירה כל מחילה.'), girl: true, fast: 0.97, loud: 2.6,
    look: L({ coat: '#9c8f80', head: '#857868', ear: 'flop', size: 1.1, tail: 'bushy', bandana: '#8c5aa8' }) },
  { name: t('Shekel', 'שקל'), line: t('Goes for the gold.', 'רץ ישר לזהב.'), fast: 1.02, loud: 2,
    look: L({ coat: '#d8b15a', head: '#c79d45', blaze: '#fff1c8', patch: '#fff1c8', ear: 'point', body: 1.15, leg: 0.7, collar: '#1f9aa6' }) },
  { name: t('Surfer', 'גולש'), line: t('Wet, happy and very hard to catch.', 'רטוב, שמח, ולכו תתפסו אותו.'), fast: 1.02, loud: 1.8,
    look: L({ coat: '#efe4cf', head: '#e3d4b8', ear: 'curl', tail: 'bushy', size: 1.1, collar: '#e8746a' }) },
  { name: t('Yonah', 'יונה'), line: t('The old dog of the port. The last and the best.', 'הכלב הזקן של הנמל. האחרון והכי טוב.'), fast: 0.97, loud: 2.6,
    look: L({ coat: '#4a4f58', head: '#3b4048', blaze: '#e6e2d8', patch: '#e6e2d8', size: 1.3, tail: 'curl', bandana: '#1f4f94' }) },
];