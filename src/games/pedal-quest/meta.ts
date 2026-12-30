import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'pedal-quest',
  title: t("Shay's Bike Errands", 'הסידורים של שי באופניים'),
  room: 'yard',
  spot: 'street-door',
  blurb: t('Bike physics. Get Shay to the pool, pilates, the beach and more. Ben and Rosie are out there somewhere.', 'רוכבים עם שי לבריכה, לפילאטיס, לים ולעוד מקומות. בן ורוזי מחכים איפשהו בדרך.'),
  status: 'ready',
};