import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'squeegee',
  title: t('Squeegee Survival', 'מגב ההצלה'),
  room: 'bathroom',
  spot: 'bathroom-floor',
  blurb: t('Squeegee the flood back to the drain. Keep the shelves dry!', 'דוחפים את המים עם המגב אל הניקוז. לא נותנים למדפים להירטב!'),
  status: 'ready',
};