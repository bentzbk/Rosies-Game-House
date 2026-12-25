import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'chop-list',
  title: t('Chop List', 'חותכים לקניות'),
  room: 'kitchen',
  spot: 'kitchen-fridge',
  blurb: t('Your shopping list flies out of the bag. Chop it, and remember it at the store.', 'רשימת הקניות עפה מהסל. חותכים אותה, וזוכרים אותה בחנות.'),
  status: 'ready',
};
