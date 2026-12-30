import { motion } from 'motion/react';
import { AvatarProfiles } from '../types';
import { isHebrew, t } from '../shared/kidsMode';
import { glue } from './people';

const he = isHebrew();

interface DogWarningModalProps {
  isOpen: boolean;
  type: 'grumble' | 'growl' | 'bite' | 'pee';
  profiles: AvatarProfiles;
  onClose: () => void;
  onApologize?: () => void;
  onCleanPee?: () => void;
}

export function DogWarningModal({ isOpen, type, profiles, onClose, onApologize }: DogWarningModalProps) {
  if (!isOpen) return null;
  const dog = profiles.dogName;
  const lost = type === 'bite';
  const accent = lost ? 'var(--neon-red)' : type === 'growl' ? 'var(--neon-orange)' : 'var(--neon-cyan)';

  const badge = lost ? t('NIGHT LOST', 'הלך הלילה') : type === 'growl' ? t('WARNING!', 'אזהרה!') : type === 'pee' ? t('OH NO!', 'אוי לא!') : t('GRUMBLE', 'רטינה');
  const heading = lost
    ? t(`${dog} woke up barking!`, `${dog} התעוררה בנביחות!`)
    : type === 'growl'
    ? t(`${dog} is growling!`, `${dog} נוהמת!`)
    : type === 'pee'
    ? t(`${dog} had an accident!`, `${glue('ל', dog)} ברח פיפי!`)
    : t(`${dog} shifted and sighed...`, `${dog} זזה ונאנחה...`);
  const text = lost
    ? t(`That was one shove too many. ${dog} is wide awake, and ${profiles.boyfriendName} & ${profiles.girlfriendName} got kicked out of bed.`, `זאת כבר הייתה דחיפה אחת יותר מדי. ${dog} ערה לגמרי, ${glue('ו', profiles.boyfriendName)} ${glue('ו', profiles.girlfriendName)} עפו מהמיטה.`)
    : type === 'growl'
    ? t(`Half asleep, she warns ${profiles.boyfriendName} & ${profiles.girlfriendName}: "Grrrr... one more shove and I'm getting up." One more mistake and the night is lost.`, `חצי ישנה, היא מזהירה את ${profiles.boyfriendName} ואת ${profiles.girlfriendName}: "גרררר... עוד דחיפה אחת ואני קמה." עוד טעות אחת, והלך הלילה.`)
    : type === 'pee'
    ? t('Work around the wet spot.', 'עוקפים את הכתם הרטוב.')
    : t(`"Hey, I'm trying to sleep here!" Her patience is wearing thin.`, `"היי, אני מנסה לישון פה!" הסבלנות שלה הולכת ונגמרת.`);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05030f]/80">
      <motion.div
        initial={{ scale: 1.6, opacity: 0 }}
        animate={lost ? { scale: 1, opacity: 1, x: [0, -10, 10, -6, 6, 0] } : { scale: 1, opacity: 1 }}
        transition={lost ? { duration: 0.45 } : { type: 'spring', damping: 18, stiffness: 380 }}
        className="relative w-full max-w-sm max-h-full overflow-y-auto pixel-panel p-5 text-center"
        style={{ borderColor: accent, boxShadow: `0 0 0 3px #05030f, 0 0 26px ${accent}, 0 8px 0 3px #05030f` }}
      >
        <div className={`font-arcade ${lost ? 'text-[22px] neon-red' : 'text-[16px] neon-yellow blink'} leading-tight`} style={!lost && type !== 'growl' ? { color: accent } : undefined}>
          {badge}
        </div>

        <div className="relative mx-auto mt-4 mb-3 w-20 h-20">
          <motion.img
            src={profiles.dogPhoto || 'assets/avatars/rosie.jpg'}
            alt={dog}
            className="w-20 h-20 object-cover rounded-sm border-[3px]"
            style={{ borderColor: accent }}
            animate={lost ? { rotate: [-6, 6, -6, 6, 0], scale: [1, 1.12, 1, 1.08, 1] } : { rotate: [0, -3, 3, 0] }}
            transition={{ duration: lost ? 0.6 : 1.2, repeat: lost ? 2 : Infinity }}
          />
          <span
            className={`absolute -bottom-2 -right-6 font-arcade ${he ? 'text-[12px]' : 'text-[9px]'} px-1.5 py-1 border-2 border-[#05030f] rotate-12`}
            style={{ background: accent, color: lost ? '#fff' : '#05030f' }}
          >
            {lost ? t('WOOF!', 'הב!') : type === 'growl' ? t('GRRR', 'גררר') : t('hmph', 'המפף')}
          </span>
        </div>

        <h3 className={`font-arcade ${he ? 'text-[15px]' : 'text-[11px]'} leading-snug text-[#f4f1ff] mt-3`}>{heading}</h3>
        <p className="font-pixel text-[14px] leading-snug text-[#cfc8ff] mt-2 mb-4">{text}</p>

        {lost && onApologize ? (
          <>
            <div className={`font-arcade ${he ? 'text-[13px]' : 'text-[10px]'} neon-yellow mb-2`}>{t('CONTINUE?', 'ממשיכים?')}</div>
            <button
              onClick={() => {
                onApologize();
                onClose();
              }}
              className={`arcade-btn btn-yellow w-full py-3 font-arcade ${he ? 'text-[15px]' : 'text-[11px]'}`}
            >
              {t('▶ TRY AGAIN', '◀ עוד פעם')}
            </button>
          </>
        ) : (
          <button onClick={onClose} className={`arcade-btn ${type === 'growl' ? 'btn-pink' : 'btn-cyan'} w-full py-3 font-arcade ${he ? 'text-[14px]' : 'text-[10px]'}`}>
            {t("I'LL BE GENTLE", 'בעדינות, הבנו')}
          </button>
        )}
      </motion.div>
    </div>
  );
}