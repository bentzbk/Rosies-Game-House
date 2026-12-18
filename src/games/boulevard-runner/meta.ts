import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'boulevard-runner',
  title: t('Jerusalem Boulevard Runner', 'ריצה בשדרות ירושלים'),
  room: 'yard',
  spot: 'street-door',
  blurb: t('Walk Rosie down Jerusalem Boulevard. Dodge bikes and the light rail.', 'טיול עם רוזי בשדרות ירושלים. צריך להתחמק מאופניים ומהרכבת הקלה.'),
  status: 'ready',
};