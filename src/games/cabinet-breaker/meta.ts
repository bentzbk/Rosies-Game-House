import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'cabinet-breaker',
  title: t('Cabinet Breaker', 'שוברים ארונות'),
  room: 'kitchen',
  spot: 'kitchen-cabinets',
  blurb: t('Bounce a lemon to smash the dishes, pots and pans off the kitchen shelves.', 'מקפיצים לימון ושוברים צלחות, סירים ומחבתות מהמדפים במטבח.'),
  status: 'ready',
};