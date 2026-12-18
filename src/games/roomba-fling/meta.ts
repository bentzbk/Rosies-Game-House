import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'roomba-fling',
  title: t('Roomba Fling', 'זריקת הרומבה'),
  room: 'living-room',
  spot: 'living-floor',
  blurb: t('Fling the Roomba across the living room and clean the floor.', 'זורקים את הרומבה בסלון ומנקים את הרצפה.'),
  status: 'ready',
};