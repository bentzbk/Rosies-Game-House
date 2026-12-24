import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'slugs',
  title: t('Slugs', 'חשופיות'),
  room: 'bathroom',
  spot: 'bathroom-drain',
  blurb: t(
    'They came up the shower drain. Two slimy teams, one flooded house, and Rosie on call.',
    'הן עלו מהניקוז במקלחת. שתי קבוצות ריריות, בית מוצף אחד, ורוזי בכוננות.',
  ),
  status: 'ready',
};
