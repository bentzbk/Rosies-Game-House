import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'yard-race',
  title: t('Turtle vs Bunny Race', 'מרוץ הצב והארנב'),
  room: 'yard',
  spot: 'turtle-pool',
  blurb: t('Race a lap of the yard: the bunny is fast but must stop to eat, the turtle never stops.', 'סיבוב אחד מסביב לחצר: הארנב מהיר אבל חייב לעצור לאכול, והצב לא עוצר אף פעם.'),
  status: 'ready',
};