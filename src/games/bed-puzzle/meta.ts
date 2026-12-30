import type { GameMeta } from '../../shared/types';
import { t } from '../../shared/kidsMode';

export const meta: GameMeta = {
  id: 'bed-puzzle',
  title: t('Rosie Bed Puzzle', 'פאזל המיטה של רוזי'),
  room: 'bedroom',
  spot: 'bed',
  blurb: t('Fit Bentzi and Shai into bed around Rosie.', 'מכניסים את בנצי ואת שי למיטה מסביב לרוזי.'),
  status: 'ready',
};