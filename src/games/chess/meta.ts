import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'chess',
  title: t('Coffee Table Chess', 'שחמט על שולחן הסלון'),
  room: 'living-room',
  spot: 'living-coffee',
  blurb: t('Play a friend: on this phone, or online from yours, live or a move at a time.', 'משחקים עם חברים: ביחד על הטלפון הזה, או אונליין מטלפון לטלפון, בזמן אמת או מהלך בכל פעם.'),
  status: 'ready',
};