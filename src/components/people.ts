/** Who sleeps in the bed: names in the player's language, and which photos each player may see. */
import { AvatarProfiles } from '../types';
import { isClean } from '../shared/extras';
import { t } from '../shared/kidsMode';

type NameField = 'boyfriendName' | 'girlfriendName' | 'dogName';
type PhotoField = 'boyfriendPhoto' | 'girlfriendPhoto' | 'dogPhoto';
const NAMES: Record<NameField, [string, string]> = {
  boyfriendName: ['Bentzi', 'בנצי'],
  girlfriendName: ['Shai', 'שי'],
  dogName: ['Rosie', 'רוזי'],
};
const PHOTO_FIELDS: PhotoField[] = ['boyfriendPhoto', 'girlfriendPhoto', 'dogPhoto'];

/** The first one of each is the default. */
const PHOTOS: Record<PhotoField, { all: string[]; guests: number }> = {
  boyfriendPhoto: {
    guests: 1,
    all: [
      'assets/avatars/bentzi.jpg',
      'assets/aistudio/bentzi1_dd19b061.jpeg',
      'assets/aistudio/bentzi2_74e05a54.jpeg',
      'assets/aistudio/bentzi3_e15690db.jpeg',
      'assets/aistudio/bentzi4_fbcf5e57.jpeg',
    ],
  },
  girlfriendPhoto: {
    guests: 1,
    all: [
      'assets/avatars/shai.jpg',
      'assets/aistudio/5_34cfa7c7.jpeg',
      'assets/aistudio/Shai1_739f9343.jpeg',
      'assets/aistudio/Shai2_ba5ddb92.jpeg',
      'assets/aistudio/Shai3_16ce9520.jpeg',
      'assets/aistudio/Shai4_9aff787a.jpeg',
    ],
  },
  dogPhoto: {
    guests: 3, // the default and the two taken outdoors
    all: [
      'assets/avatars/rosie.jpg',
      'assets/aistudio/Rosie1_686fbf46.jpeg',
      'assets/aistudio/Rosie2_739f9343.jpeg',
      'assets/aistudio/Rosie3_5475fca3.jpeg',
      'assets/aistudio/Rosie4_0167efc7.jpeg',
      'assets/aistudio/Rosie5_dde648c3.jpeg',
      'assets/aistudio/Rosie6_739f9343.jpeg',
      'assets/aistudio/Rosie7_28a8417a.jpeg',
      'assets/aistudio/Rosie8_28a8417a.jpeg',
    ],
  },
};

/** The photos this player may pick: everything for the household, a few for everyone else. */
export const presets = (f: PhotoField): string[] => (isClean() ? PHOTOS[f].all.slice(0, PHOTOS[f].guests) : PHOTOS[f].all);

/** A saved photo, if this player may see it. One they uploaded themselves is always fine: it never leaves the device. */
const photo = (f: PhotoField, saved: unknown): string =>
  typeof saved === 'string' && (saved.startsWith('data:image/') || presets(f).includes(saved)) ? saved : PHOTOS[f].all[0];

/** A name that nobody changed follows the language, whichever language it was saved in. */
const name = (f: NameField, saved: unknown): string =>
  typeof saved !== 'string' || NAMES[f].includes(saved) ? t(...NAMES[f]) : saved;

/** What the name boxes hold while someone edits them (they may be empty for a moment). */
export function editable(saved: Partial<AvatarProfiles>): AvatarProfiles {
  return {
    dogBreed: 'border_collie' as AvatarProfiles['dogBreed'],
    ...saved,
    boyfriendName: name('boyfriendName', saved.boyfriendName),
    girlfriendName: name('girlfriendName', saved.girlfriendName),
    dogName: name('dogName', saved.dogName),
    boyfriendPhoto: photo('boyfriendPhoto', saved.boyfriendPhoto),
    girlfriendPhoto: photo('girlfriendPhoto', saved.girlfriendPhoto),
    dogPhoto: photo('dogPhoto', saved.dogPhoto),
  };
}

/** What every screen shows: as above, with no empty names. */
export function shown(saved: Partial<AvatarProfiles>): AvatarProfiles {
  const p = editable(saved);
  for (const f of Object.keys(NAMES) as NameField[]) if (!p[f].trim()) p[f] = t(...NAMES[f]);
  return p;
}

/** Keeps a saved photo that is only hidden from this player, so it is back when the household signs in again. */
export function keepHidden(saved: Partial<AvatarProfiles>, updated: AvatarProfiles): AvatarProfiles {
  const out = { ...updated }, was = editable(saved);
  for (const f of PHOTO_FIELDS) if (saved[f] && updated[f] === was[f]) out[f] = saved[f]!;
  return out;
}

/** A Hebrew prefix (and, to, ...) before a name: joined to a Hebrew name, with a hyphen before any other. */
export const glue = (prefix: string, who: string) => `${prefix}${/^[\u05d0-\u05ea]/.test(who) ? '' : '\u05be'}${who}`;
