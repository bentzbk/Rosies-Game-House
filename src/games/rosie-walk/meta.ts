import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'rosie-walk',
  title: t("Rosie's Big Walk", 'הטיול הגדול של רוזי'),
  room: 'yard',
  spot: 'street-door',
  blurb: t('Explore Yafo with Rosie: follow the trail, dig up treasure, make dog friends. No garbage, no barking at kids!', 'מטיילים ביפו עם רוזי: עוקבים אחרי השביל, חופרים ומוצאים אוצרות ומכירים כלבים חברים. בלי לאכול זבל ובלי לנבוח על ילדים!'),
  status: 'ready',
};