import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'roomba-fling',
  title: t('Roomba Fling', 'מעיפים את הרומבה'),
  room: 'living-room',
  spot: 'living-floor',
  blurb: t('Fling the Roomba across the living room and clean the floor.', 'מעיפים את הרומבה ברחבי הסלון ומנקים את הרצפה.'),
  status: 'ready',
};