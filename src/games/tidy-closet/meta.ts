import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'tidy-closet',
  title: t('Tidy the Closet', 'מסדרים את הארון'),
  room: 'bedroom',
  spot: 'bedroom-wardrobe',
  blurb: t('Throw laundry at the overflowing wardrobe: match three of a kind to fold them away.', 'זורקים כביסה לארון המתפקע: שלושה מאותו סוג ביחד מתקפלים ונעלמים.'),
  status: 'ready',
};