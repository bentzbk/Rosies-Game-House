import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'garden-defense',
  title: t('Garden Defense', 'הגנת הגינה'),
  room: 'yard',
  spot: 'bunny-wall',
  blurb: t('Grow the hedges to hide the nosy neighbours before the bunnies eat them.', 'מגדלים את השיחים כדי להסתיר את השכנים הסקרנים, לפני שהארנבים אוכלים אותם.'),
  status: 'ready',
};