import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'tidy-closet',
  title: t('Tidy the Closet', 'מסדרים את הארון'),
  room: 'bedroom',
  spot: 'bedroom-wardrobe',
  blurb: t('Throw laundry at the overflowing wardrobe: match three of a kind to fold them away.', 'זרקו כביסה לארון המלא: חברו שלושה מאותו סוג כדי לקפל אותם.'),
  status: 'ready',
};