import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'hose-shooter',
  title: t('Hose Shooter', 'הצינור המהיר במערב'),
  room: 'yard',
  spot: 'fps-wall',
  blurb: t(
    'Showdown in the yard: hose the outlaw cats, bounty on the hen. Spare the bunnies and turtles!',
    'מערב פרוע בחצר: משפריצים על החתולים פורעי החוק ועל התרנגולת הנמלטת, ושומרים שהארנבונים והצבים יישארו יבשים!',
  ),
  status: 'ready',
};