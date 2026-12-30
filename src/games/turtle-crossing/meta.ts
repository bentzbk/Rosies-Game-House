import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'turtle-crossing',
  title: t('Pool Crossing', 'חוצים את הבריכה'),
  room: 'yard',
  spot: 'pool-float',
  blurb: t('Get Rosie, the rabbits and the plants across the turtle pool. Mind who you leave with whom!', 'מעבירים את רוזי, הארנבים והצמחים לצד השני של בריכת הצבים. שימו לב מי נשאר עם מי!'),
  status: 'ready',
};
