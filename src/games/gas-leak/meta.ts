import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'gas-leak',
  title: t('Gas Leak', 'דליפת גז'),
  room: 'living-room',
  spot: 'living-windows',
  blurb: t('Aim the fans and blow the gas out before it reaches Bentzi.', 'מכוונים את המאווררים ומעיפים את הגז החוצה לפני שהוא מגיע לבנצי.'),
  status: 'ready',
};