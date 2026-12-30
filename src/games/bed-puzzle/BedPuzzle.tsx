import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AvatarProfiles, LevelScore } from '../../types';
import { PUZZLE_LEVELS, PuzzleLevel, Pose, generateLevel, key, layoutKey, poseCellsAt, relabel } from '../../utils/puzzle';
import { areAdjacent } from '../../utils/gridUtils';
import { MobileFrame } from '../../components/MobileFrame';
import { Bed, PersonId, PlacedPerson } from '../../components/Bed';
import { PersonFigure, S } from '../../components/Figures';
import { PoseControls } from '../../components/PoseControls';
import { motion, AnimatePresence } from 'motion/react';
import { DogWarningModal } from '../../components/DogWarningModal';
import { WinModal } from '../../components/WinModal';
import { LevelSelectModal } from '../../components/LevelSelectModal';
import { AvatarCustomizer } from '../../components/AvatarCustomizer';
import { sound } from '../../utils/audio';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { editable, glue, keepHidden, shown } from '../../components/people';
import { extra } from '../../shared/extras';
import { isHebrew, t } from '../../shared/kidsMode';
import { meta } from './meta';

const he = isHebrew();
/** Points lost, as the pop-ups show them. The mark keeps the minus on the left in Hebrew too. */
const minus = (n: number, noise = '') => `${he ? '\u200e' : ''}-${n}${noise && ` ${noise}`}`;

const STORAGE_PROFILES_KEY = 'bedtime_puzzle_profiles_v2';
const STORAGE_COMPLETED_KEY = 'bedtime_puzzle_completed_v2';
const STORAGE_CUDDLE_KEY = 'bedtime_puzzle_cuddle_v2';
const STORAGE_SCORES_KEY = 'bedtime_puzzle_highscores_v2';
const STORAGE_ZENTIMER_KEY = 'bedtime_puzzle_zentimer_v1';

const IDS: PersonId[] = ['boyfriend', 'girlfriend'];

function load<T>(k: string, fallback: T): T {
  try {
    const s = localStorage.getItem(k);
    if (s !== null) return JSON.parse(s);
  } catch {}
  return fallback;
}
function save(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

type Attempt = {
  mode: 'play'; level: PuzzleLevel; seconds: number; penalty: number; grumpiness: number;
  pose: Record<PersonId, number>; placed: Partial<Record<PersonId, number>>; selected: PersonId | null;
};
type Save = Attempt | { mode: 'checkpoint'; night: number };

const nightInRange = (n: number) => Number.isInteger(n) && n >= 1 && n <= PUZZLE_LEVELS.length;
function savedNight(): Save | null {
  const s = readLocalRun(meta.id) as Save | null;
  if (s?.mode === 'checkpoint') return nightInRange(s.night) ? s : null;
  if (s?.mode !== 'play' || !s.level || !nightInRange(s.level.id)) return null;
  if (!Array.isArray(s.level.dogCells) || !Array.isArray(s.level.obstacles) || !Array.isArray(s.level.boyfriendPoses) ||
      !Array.isArray(s.level.girlfriendPoses) || !s.pose || !s.placed ||
      ![s.seconds, s.penalty, s.grumpiness].every(n => Number.isInteger(n) && n >= 0) || s.grumpiness > 3 ||
      (s.selected !== null && !IDS.includes(s.selected))) return null;
  for (const [id, poses] of [['boyfriend', s.level.boyfriendPoses], ['girlfriend', s.level.girlfriendPoses]] as const) {
    const i = s.pose[id], c = s.placed[id];
    if (!Number.isInteger(i) || !Array.isArray(poses[i]?.cells) ||
        (c !== undefined && (!Number.isInteger(c) || c < 0 || c + poses[i].width > s.level.cols))) return null;
  }
  return { ...s, level: relabel(s.level) };
}

type Toast = { text: string; tone: 'info' | 'warn' | 'good' } | null;

export default function BedPuzzle({ onExit }: { onExit?: () => void } = {}) {
  const [savedProfiles, setProfiles] = useState<Partial<AvatarProfiles>>(() => load<Partial<AvatarProfiles> | null>(STORAGE_PROFILES_KEY, null) ?? {});
  const profiles = shown(savedProfiles);
  const [run] = useState(savedNight);
  const restored = run?.mode === 'play' ? run : null;
  const [initialNight] = useState(() => {
    if (run) return run.mode === 'play' ? run.level.id : run.night;
    const done = load<number[]>(STORAGE_COMPLETED_KEY, []);
    const next = Array.isArray(done) ? PUZZLE_LEVELS.findIndex((_, i) => !done.includes(i + 1)) : 0;
    return next >= 0 ? next + 1 : PUZZLE_LEVELS.length;
  });
  const [levelIndex, setLevelIndex] = useState(initialNight - 1);
  const [level, setLevel] = useState<PuzzleLevel>(() => restored?.level ?? generateLevel(initialNight));

  const [completedLevelIds, setCompleted] = useState<number[]>(() => load(STORAGE_COMPLETED_KEY, []));
  const [cuddleBonusLevelIds, setCuddles] = useState<number[]>(() => load(STORAGE_CUDDLE_KEY, []));
  const [highScores, setHighScores] = useState<Record<number, number>>(() => load(STORAGE_SCORES_KEY, {}));

  const [seconds, setSeconds] = useState(restored?.seconds ?? 0);
  const [penalty, setPenalty] = useState(restored?.penalty ?? 0);
  const [grumpiness, setGrumpiness] = useState(restored?.grumpiness ?? 0);
  const [shakeKey, setShakeKey] = useState(0);
  const [fart, setFart] = useState<{ key: number; cells: { r: number; c: number }[] } | null>(null);
  const [growling, setGrowling] = useState(false);
  const grumpRef = useRef(0);
  grumpRef.current = grumpiness;
  const timers = useRef<number[]>([]);
  const pending = useRef({ anger: 0, penalty: 0 });
  const solved = useRef(false);

  const [poseIdx, setPoseIdx] = useState<Record<PersonId, number>>(restored?.pose ?? { boyfriend: 0, girlfriend: 0 });
  const [drag, setDrag] = useState<{ id: PersonId; grab: { r: number; c: number }; x: number; y: number } | null>(null);
  const gridRef = useRef<SVGRectElement>(null);
  const [placedCol, setPlacedCol] = useState<Partial<Record<PersonId, number>>>(restored?.placed ?? {});
  const [selected, setSelected] = useState<PersonId | null>(restored ? restored.selected : 'boyfriend');

  const [toast, setToast] = useState<Toast>(null);
  // Arcade extras: floating score pop-ups and a READY? / GO! intro each night.
  const [pops, setPops] = useState<{ id: number; text: string; cls: string; x: number }[]>([]);
  const popId = useRef(0);
  const pop = (text: string, cls = 'neon-red') => {
    const id = ++popId.current;
    const x = 30 + Math.random() * 40;
    setPops((p) => [...p, { id, text, cls, x }]);
    window.setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1150);
  };
  const [introKey, setIntroKey] = useState(restored ? 0 : 1);
  const [intro, setIntro] = useState<'ready' | 'go' | null>(restored ? null : 'ready');
  useEffect(() => {
    if (!introKey) return;
    setIntro('ready');
    const a = window.setTimeout(() => setIntro('go'), 1500);
    const b = window.setTimeout(() => setIntro(null), 2100);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [introKey]);
  const toastTimer = useRef<number | undefined>(undefined);
  const [warningModal, setWarningModal] = useState<'grumble' | 'growl' | 'bite' | null>(restored?.grumpiness === 3 ? 'bite' : null);
  const [isWinModalOpen, setIsWinModalOpen] = useState(false);
  const [isCuddleBonus, setIsCuddleBonus] = useState(false);
  const [lastWinScore, setLastWinScore] = useState<LevelScore>({
    basePoints: 1000, speedBonus: 0, cuddleBonus: 0, penaltyPoints: 0, totalPoints: 0, timeSeconds: 0,
  });
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [isLevelSelectOpen, setIsLevelSelectOpen] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isNightLamp, setIsNightLamp] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Load the recorded sounds on the first tap (browsers only allow audio after a gesture).
  useEffect(() => {
    const first = () => sound.preload();
    window.addEventListener('pointerdown', first, { once: true });
    const onFs = () => setIsFullscreen(!!(document.fullscreenElement || (document as any).webkitFullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      window.removeEventListener('pointerdown', first);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  const toggleFullscreen = async () => {
    const doc = document as any;
    const el = document.documentElement as any;
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        await (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
        return;
      }
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) throw new Error('unsupported');
      // Some embedded views neither enter full screen nor reject: give it 1.5s.
      await Promise.race([
        Promise.resolve(req.call(el, { navigationUI: 'hide' })),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500)),
      ]);
      if (!(doc.fullscreenElement || doc.webkitFullscreenElement)) throw new Error('not entered');
      try {
        await (screen.orientation as any)?.lock?.('portrait');
      } catch {}
    } catch {
      showToast(t('This browser won’t go full screen here. Use the browser menu and choose “Add to Home screen” to play full screen.', 'הדפדפן הזה לא עובר כאן למסך מלא. בתפריט של הדפדפן בוחרים ”הוספה למסך הבית” ומשחקים על כל המסך.'), 'info');
    }
  };

  const poses: Record<PersonId, Pose[]> = { boyfriend: level.boyfriendPoses, girlfriend: level.girlfriendPoses };
  const currentPose = (id: PersonId) => poses[id][poseIdx[id]];
  const names: Record<PersonId, string> = { boyfriend: profiles.boyfriendName, girlfriend: profiles.girlfriendName };
  const photos = {
    boyfriend: profiles.boyfriendPhoto!,
    girlfriend: profiles.girlfriendPhoto!,
    dog: profiles.dogPhoto!,
  };

  const placed: Partial<Record<PersonId, PlacedPerson>> = {};
  IDS.forEach((id) => {
    if (placedCol[id] !== undefined) placed[id] = { pose: currentPose(id), col: placedCol[id]! };
  });

  const showToast = (text: string, tone: 'info' | 'warn' | 'good' = 'info') => {
    setToast({ text, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  };

  // Score
  const targetSeconds = level.targetZenSeconds;
  const speedBonus = Math.max(100, Math.round(1500 * Math.max(0.1, 1 - seconds / (targetSeconds * 2.5))));
  const liveScore = Math.max(0, 1000 + speedBonus - penalty);

  useEffect(() => {
    if (isWinModalOpen || warningModal === 'bite') return;
    const t = setInterval(() => { if (!document.hidden && !solved.current) setSeconds((s) => s + 1); }, 1000);
    return () => clearInterval(t);
  }, [isWinModalOpen, levelIndex, warningModal]);

  const flush = useRef(() => {});
  flush.current = () => {
    if (solved.current) return;
    writeLocalRun(meta.id, {
      mode: 'play', level, seconds, penalty: penalty + pending.current.penalty,
      grumpiness: Math.min(3, grumpiness + pending.current.anger), pose: poseIdx, placed: placedCol, selected,
    } satisfies Save);
  };
  useEffect(() => {
    const stop = watchLocalRun(() => flush.current());
    return () => {
      stop();
      timers.current.forEach(id => window.clearTimeout(id));
      window.clearTimeout(toastTimer.current);
      sound.stopSnoring();
    };
  }, []);

  /** fresh=false keeps the current layout (Restart); otherwise a new one is generated. */
  const loadLevel = useCallback((index: number, fresh = true) => {
    const safe = Math.max(0, Math.min(PUZZLE_LEVELS.length - 1, index));
    solved.current = false;
    pending.current = { anger: 0, penalty: 0 };
    if (fresh) setLevel((prev) => generateLevel(safe + 1, undefined, prev.id === safe + 1 ? layoutKey(prev) : undefined));
    setLevelIndex(safe);
    setSeconds(0);
    setPenalty(0);
    setGrumpiness(0);
    setPoseIdx({ boyfriend: 0, girlfriend: 0 });
    setDrag(null);
    setPlacedCol({});
    setSelected('boyfriend');
    setIsWinModalOpen(false);
    setIsCuddleBonus(false);
    setWarningModal(null);
    setToast(null);
    setFart(null);
    setGrowling(false);
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    sound.stopSnoring();
    setPops([]);
    setIntroKey((k) => k + 1);
  }, []);


  // What is in the way, for a given person
  const dogSet = useMemo(() => new Set(level.dogCells.map((c) => key(c.r, c.c))), [level]);
  const toySet = useMemo(() => new Set(level.obstacles.map((o) => key(o.r, o.c))), [level]);
  const otherSet = (id: PersonId) => {
    const other = IDS.find((x) => x !== id)!;
    const p = placed[other];
    return new Set(p ? poseCellsAt(p.pose, p.col).map((c) => key(c.r, c.c)) : []);
  };

  const clampCol = (pose: Pose, c: number) => Math.max(0, Math.min(level.cols - pose.width, c));

  const cyclePose = (id: PersonId, dir: 1 | -1) => {
    if (placed[id]) return;
    sound.playRotate();
    const n = poses[id].length;
    const next = (poseIdx[id] + dir + n) % n;
    setPoseIdx((p) => ({ ...p, [id]: next }));
    setSelected(id);
  };

  const finishNight = (newPlaced: Partial<Record<PersonId, number>>) => {
    const bf = poseCellsAt(currentPose('boyfriend'), newPlaced.boyfriend!);
    const gf = poseCellsAt(currentPose('girlfriend'), newPlaced.girlfriend!);
    const filled = dogSet.size + toySet.size + bf.length + gf.length;
    const empty = level.rows * level.cols - filled;
    if (empty > 0) {
      sound.playDogGrumble();
      showToast(
        t(
          `${empty} empty square${empty > 1 ? 's' : ''} left, and ${profiles.dogName} will sprawl into ${empty > 1 ? 'them' : 'it'}. Get someone out and try another pose.`,
          `${empty > 1 ? `נשארו ${empty} משבצות ריקות` : 'נשארה משבצת ריקה אחת'}, ${glue('ו', profiles.dogName)} תשתרע ${empty > 1 ? 'עליהן' : 'עליה'}. מוציאים מישהו מהמיטה ומנסים תנוחה אחרת.`
        ),
        'warn'
      );
      return;
    }
    const cuddle = areAdjacent(bf, { r: 0, c: 0 }, gf, { r: 0, c: 0 });
    setIsCuddleBonus(cuddle);
    const cuddleBonus = cuddle ? 500 : 0;
    const totalPoints = Math.max(100, 1000 + speedBonus + cuddleBonus - penalty);
    setLastWinScore({ basePoints: 1000, speedBonus, cuddleBonus, penaltyPoints: penalty, totalPoints, timeSeconds: seconds });
    const isRecord = totalPoints > (highScores[level.id] || 0);
    setIsNewHighScore(isRecord);
    if (isRecord) {
      const hs = { ...highScores, [level.id]: totalPoints };
      setHighScores(hs);
      save(STORAGE_SCORES_KEY, hs);
    }
    const done = Array.from(new Set([...completedLevelIds, level.id]));
    setCompleted(done);
    save(STORAGE_COMPLETED_KEY, done);
    if (cuddle) {
      const c = Array.from(new Set([...cuddleBonusLevelIds, level.id]));
      setCuddles(c);
      save(STORAGE_CUDDLE_KEY, c);
    }
    solved.current = true;
    writeLocalRun(meta.id, { mode: 'checkpoint', night: Math.min(PUZZLE_LEVELS.length, level.id + 1) } satisfies Save);
    // Calm 'lights out' bell, then the two of them snore until the next night starts.
    pop(t('PERFECT FIT!', 'יצא בול!'), 'neon-yellow');
    sound.playBedtimeBell();
    sound.startSnoring(2.6);
    timers.current.push(window.setTimeout(() => setIsWinModalOpen(true), 900));
  };

  /** Third strike: Rosie wakes up barking and the night is lost. */
  const loseNight = () => {
    setGrumpiness(3);
    setGrowling(false);
    sound.playLoseBarks();
    setWarningModal('bite');
  };

  const tuckIn = (id: PersonId, col: number) => {
    if (placed[id] || solved.current || grumpiness >= 3) return;
    const pose = currentPose(id);
    const cells = poseCellsAt(pose, col).map((c) => key(c.r, c.c));
    const others = otherSet(id);
    const squished = cells.filter((k) => others.has(k));
    if (squished.length) {
      // Two people squashed onto one square: someone farts, then Rosie growls.
      const other: PersonId = id === 'boyfriend' ? 'girlfriend' : 'boyfriend';
      const farter = Math.random() < 0.5 ? id : other;
      sound.playFart();
      setPenalty((p) => p + 50);
      pop(minus(50, t('PFFRT!', 'פררררט!')), 'neon-green');
      setFart({ key: Date.now(), cells: squished.map((k) => ({ r: +k.split(',')[0], c: +k.split(',')[1] })) });
      showToast(t(`Pfffrt! ${names[farter]} farted.`, `פררררט! פלוץ של ${names[farter]}.`), 'warn');
      pending.current.anger++;
      pending.current.penalty += 100;
      const t1 = window.setTimeout(() => {
        pending.current.anger--;
        pending.current.penalty -= 100;
        const g = Math.min(3, grumpRef.current + 1);
        setGrumpiness(g);
        setShakeKey((k) => k + 1);
        setPenalty((p) => p + 100);
        pop(minus(100), 'neon-red');
        if (g >= 3) {
          loseNight();
        } else {
          sound.playDogGrowl();
          setGrowling(true);
          showToast(t(`Pfffrt! ${names[farter]} farted, and ${profiles.dogName} growls at the smell.`, `פררררט! פלוץ של ${names[farter]}, והריח גורם ${glue('ל', profiles.dogName)} לנהום.`), 'warn');
          timers.current.push(window.setTimeout(() => setGrowling(false), 1800));
        }
      }, 750);
      const t2 = window.setTimeout(() => setFart(null), 2200);
      timers.current.push(t1, t2);
      return;
    }
    if (cells.some((k) => dogSet.has(k))) {
      const g = grumpiness + 1;
      setShakeKey((k) => k + 1);
      if (g >= 3) {
        setPenalty((p) => p + 300);
        pop(minus(300), 'neon-red');
        loseNight();
      } else if (g === 2) {
        sound.playDogGrowl();
        setPenalty((p) => p + 150);
        pop(minus(150, t('GRRR', 'גררר')), 'neon-red');
        setGrumpiness(2);
        setWarningModal('growl');
      } else {
        sound.playDogGrumble();
        setPenalty((p) => p + 100);
        pop(minus(100), 'neon-red');
        setGrumpiness(1);
        showToast(t(`${profiles.dogName} grumbles. That's her spot!`, `${profiles.dogName} רוטנת. זה המקום שלה!`), 'warn');
      }
      return;
    }
    const hit = level.obstacles.find((o) => cells.includes(key(o.r, o.c)));
    if (hit) {
      // Each item makes its own noise when someone lies on it.
      setPenalty((p) => p + 25);
      pop(minus(25, hit.type === 'phone' ? t('BZZT', 'בזזז') : hit.type === 'tissues' ? t('CRINKLE', 'קריש קריש') : hit.type.startsWith('treat') ? t('CRUNCH', 'קראנץ׳') : t('SQUEAK', 'ציוץ')), 'neon-yellow');
      const who = names[id];
      if (hit.type === 'phone') {
        sound.playPhoneBuzz();
        showToast(t(`Bzzzt! ${who} rolled onto a phone and it buzzed. ${profiles.dogName} stirs.`, `בזזזז! הטלפון מזמזם מתחת ${glue('ל', who)}, ${glue('ו', profiles.dogName)} זזה מתוך שינה.`), 'warn');
        pending.current.anger++;
        const timer = window.setTimeout(() => {
          pending.current.anger--;
          const g = Math.min(3, grumpRef.current + 1);
          setGrumpiness(g);
          if (g >= 3) {
            loseNight();
          } else sound.playDogGrumble();
        }, 650);
        timers.current.push(timer);
      } else if (hit.type === 'squeaky_toy') {
        sound.playSqueak();
        showToast(extra('toy-lie', t('SQUEAK! {who} lay on the rubber carrot. Try somewhere else.', 'ציוווץ! יש גזר גומי מתחת ל{who}. מנסים מקום אחר.')).replace(/(ל?)\{who\}/, (_, to: string) => (to ? glue(to, who) : who)), 'warn');
      } else if (hit.type === 'tissues') {
        sound.playCrinkle();
        showToast(t(`Crinkle crinkle. ${who} squashed the tissue box.`, `קריש קריש. קופסת הטישו נמעכה מתחת ${glue('ל', who)}.`), 'warn');
      } else if (hit.type === 'treat_bone' || hit.type === 'treat_bacon') {
        sound.playCrunch();
        showToast(t(`Crunch! ${who} lay on one of ${profiles.dogName}’s treats.`, `קראנץ׳! יש חטיף של ${profiles.dogName} מתחת ${glue('ל', who)}.`), 'warn');
      } else {
        sound.playSqueak();
        showToast(t(`Squeak! ${who} lay on one of ${profiles.dogName}’s toys.`, `ציוץ! יש צעצוע של ${profiles.dogName} מתחת ${glue('ל', who)}.`), 'warn');
      }
      return;
    }
    sound.playPop();
    pop(t('NICE!', 'יופי!'), 'neon-cyan');
    const next = { ...placedCol, [id]: col };
    setPlacedCol(next);
    const other: PersonId = id === 'boyfriend' ? 'girlfriend' : 'boyfriend';
    setSelected(next[other] === undefined ? other : null);
    if (next.boyfriend !== undefined && next.girlfriend !== undefined) finishNight(next);
  };

  const getOut = (id: PersonId) => {
    sound.playPop();
    setPlacedCol((p) => {
      const n = { ...p };
      delete n[id];
      return n;
    });
    setSelected(id);
  };

  // ---- Dragging a pose from the tray onto the bed ----
  const dropInfo = (x: number, y: number, id: PersonId, grab: { r: number; c: number }) => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const cellPx = rect.width / level.cols;
    const pose = currentPose(id);
    // Where the top-left of the pose would be under the finger
    const left = x - (grab.c + 0.5) * cellPx;
    const top = y - (grab.r + 0.5) * cellPx;
    const overBed =
      left + pose.width * cellPx > rect.left - cellPx * 0.5 &&
      left < rect.right + cellPx * 0.5 - cellPx &&
      top < rect.bottom - cellPx * 0.5 &&
      top + pose.height * cellPx > rect.top - cellPx * 0.2;
    const col = clampCol(pose, Math.round((left - rect.left) / cellPx));
    return { cellPx, left, top, overBed, col };
  };

  // Latest handlers, so window listeners added mid-gesture never go stale.
  const latest = useRef({ dropInfo, tuckIn });
  latest.current = { dropInfo, tuckIn };

  const startDrag = (id: PersonId, grab: { r: number; c: number }, e: React.PointerEvent) => {
    sound.playRotate();
    setSelected(id);
    setDrag({ id, grab, x: e.clientX, y: e.clientY });
    const onMove = (ev: PointerEvent) => setDrag((d) => (d ? { ...d, x: ev.clientX, y: ev.clientY } : d));
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    const onUp = (ev: PointerEvent) => {
      cleanup();
      const info = latest.current.dropInfo(ev.clientX, ev.clientY, id, grab);
      setDrag(null);
      if (info?.overBed) latest.current.tuckIn(id, info.col);
    };
    const onCancel = () => {
      cleanup();
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const dragInfo = drag ? dropInfo(drag.x, drag.y, drag.id, drag.grab) : null;

  // Live count of squares nobody is lying on yet.
  const emptyCount = (() => {
    const t = new Set<string>([...dogSet, ...toySet]);
    IDS.forEach((id) => {
      const p = placed[id];
      if (p) poseCellsAt(p.pose, p.col).forEach((c) => t.add(key(c.r, c.c)));
    });
    return level.rows * level.cols - t.size;
  })();

  const mood = [t('Sound asleep', 'ישנה עמוק'), t('Grumbling', 'רוטנת'), t('Snarling', 'נוהמת'), t('AWAKE!', 'ערה!')][grumpiness];

  return (
    <MobileFrame
      onExit={onExit}
      levelNumber={level.id}
      totalLevels={PUZZLE_LEVELS.length}
      levelTitle={level.name}
      storyNote={level.storyNote}
      isNightLamp={isNightLamp}
      soundEnabled={soundEnabled}
      profiles={profiles}
      onToggleNightLamp={() => setIsNightLamp((p) => !p)}
      onToggleSound={() => {
        const next = !soundEnabled;
        setSoundEnabled(next);
        sound.enabled = next;
        if (!next) sound.stopSnoring();
      }}
      onOpenLevelSelect={() => setIsLevelSelectOpen(true)}
      onRestartLevel={() => loadLevel(levelIndex, false)}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      onOpenCustomizer={() => setIsCustomizerOpen(true)}
      onPrevLevel={() => levelIndex > 0 && loadLevel(levelIndex - 1)}
      onNextLevel={() => levelIndex < PUZZLE_LEVELS.length - 1 && loadLevel(levelIndex + 1)}
    >
      <div className="px-3 pt-3 flex flex-col gap-2">
        {/* Arcade HUD */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            [t('SCORE', 'ניקוד'), String(liveScore).padStart(6, '0'), 'neon-yellow'],
            [t('TIME', 'זמן'), `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 'neon-cyan'],
            [t('HI', 'שיא'), String(highScores[level.id] || 0).padStart(6, '0'), 'neon-pink'],
          ].map(([label, value, cls]) => (
            <div key={label} className="pixel-panel px-1.5 py-1 text-center">
              <div className={`font-arcade ${he ? 'text-[10px] leading-none' : 'text-[7px]'} text-[#8f86d6]`}>{label}</div>
              <div className={`font-arcade text-[11px] mt-1 ${cls}`}>{value}</div>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 px-0.5">
          <span className={`font-arcade ${he ? 'text-[12px]' : 'text-[8px]'} text-[#8f86d6] uppercase truncate max-w-[45%]`}>{profiles.dogName}</span>
          <div className="flex gap-1 shrink-0" role="img" aria-label={t(`Wake meter ${grumpiness} of 3`, `מד ההתעוררות: ${grumpiness} מתוך 3`)}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="w-6 h-3 border-2 border-[#05030f]"
                style={{
                  background: i < grumpiness ? ['var(--neon-yellow)', 'var(--neon-orange)', 'var(--neon-red)'][i] : '#2c2370',
                  boxShadow: i < grumpiness ? `0 0 8px ${['#ffe04a', '#ff9b3d', '#ff4d5e'][i]}` : undefined,
                }}
              />
            ))}
          </div>
          <span className={`font-pixel text-[13px] truncate ${grumpiness ? 'neon-red' : 'neon-green'}`}>{mood}</span>
          <span className={`ms-auto font-arcade ${he ? 'text-[10px]' : 'text-[7px]'} text-[#8f86d6] text-end leading-tight whitespace-nowrap`}>
            {t('EMPTY', 'ריקות')}
            <br />
            <span className={`text-[11px] ${emptyCount === 0 ? 'neon-green' : 'neon-cyan'}`}>{emptyCount}</span>
          </span>
        </div>
        <div className={`relative arcade-screen ${grumpiness >= 2 ? 'critical' : grumpiness === 1 ? 'danger' : ''}`}>
          <Bed
            level={level}
            placed={placed}
            grumpiness={grumpiness}
            onPersonTap={getOut}
            shakeKey={shakeKey}
            gridRef={gridRef}
            fart={fart}
            growling={growling}
            dropCol={drag && dragInfo?.overBed ? { id: drag.id, col: dragInfo.col, width: currentPose(drag.id).width } : null}
          />

          {/* Floating score pop-ups */}
          {pops.map((p) => (
            <div
              key={p.id}
              className={`score-pop absolute top-[38%] font-arcade text-[14px] whitespace-nowrap pointer-events-none text-outline ${p.cls}`}
              style={{ left: `${p.x}%` }}
            >
              {p.text}
            </div>
          ))}

          {/* READY? / GO! */}
          <AnimatePresence>
            {intro && (
              <motion.div
                key={`intro-${introKey}`}
                className="absolute inset-0 z-30 flex flex-col items-center justify-center pointer-events-none bg-[#05030f]/55 rounded-md"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <motion.div
                  initial={{ scale: 2.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                  className="font-arcade text-[20px] neon-yellow text-outline"
                >
                  {t('NIGHT', 'לילה')} {String(level.id).padStart(2, '0')}
                </motion.div>
                <div className="font-pixel text-[16px] font-semibold text-[#e9e5ff] mt-2 px-4 text-center">{level.name}</div>
                <div className="font-pixel text-[13px] text-[#cfc8ff] mt-1.5 px-6 text-center leading-snug">{level.storyNote}</div>
                <motion.div
                  key={intro}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                  className={`font-arcade mt-4 text-outline ${intro === 'go' ? 'text-[28px] neon-green' : 'text-[14px] neon-pink blink'}`}
                >
                  {intro === 'go' ? t('GO!', 'קדימה!') : t('READY?', 'מוכנים?')}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {toast && (
            <div
              role="status"
              className="absolute left-2 right-2 bottom-2 z-20 pixel-panel px-3 py-2 font-pixel text-[14px] leading-snug text-[#f4f1ff]"
              style={{ borderColor: toast.tone === 'warn' ? 'var(--neon-orange)' : 'var(--neon-cyan)' }}
            >
              <span className={`font-arcade text-[8px] me-1.5 ${toast.tone === 'warn' ? 'neon-yellow' : 'neon-cyan'}`}>{toast.tone === 'warn' ? '!' : t('▶', '◀')}</span>
              {toast.text}
            </div>
          )}
        </div>
      </div>

      <PoseControls
        selected={selected}
        names={names}
        photos={photos}
        poses={poses}
        poseIdx={poseIdx}
        isPlaced={{ boyfriend: !!placed.boyfriend, girlfriend: !!placed.girlfriend }}
        isDragging={!!drag}
        draggingId={drag?.id ?? null}
        onSelect={(id) => setSelected(id)}
        onCyclePose={cyclePose}
        onStartDrag={startDrag}
        onGetOut={getOut}
      />

      {/* The person being dragged follows the finger, at bed scale */}
      {drag && dragInfo && (
        <svg
          viewBox={`0 0 ${currentPose(drag.id).width * S} ${currentPose(drag.id).height * S}`}
          style={{
            position: 'fixed',
            left: dragInfo.left,
            top: dragInfo.top - 12,
            width: currentPose(drag.id).width * dragInfo.cellPx,
            height: currentPose(drag.id).height * dragInfo.cellPx,
            pointerEvents: 'none',
            zIndex: 60,
            overflow: 'visible',
            filter: 'drop-shadow(0 0 10px rgba(63,243,255,0.7)) drop-shadow(0 10px 10px rgba(0,0,0,0.5))',
          }}
        >
          <PersonFigure pose={currentPose(drag.id)} who={drag.id} sleeping={false} />
        </svg>
      )}

      <DogWarningModal
        isOpen={warningModal !== null}
        type={warningModal || 'growl'}
        profiles={profiles}
        onClose={() => setWarningModal(null)}
        onApologize={() => {
          // "Try this night again": same layout, everyone out of bed, Rosie calm.
          sound.stopBarking();
          loadLevel(levelIndex, false);
        }}
        onCleanPee={() => setWarningModal(null)}
      />

      <AvatarCustomizer
        isOpen={isCustomizerOpen}
        profiles={editable(savedProfiles)}
        onUpdateProfiles={(updated) => {
          const kept = keepHidden(savedProfiles, updated);
          setProfiles(kept);
          save(STORAGE_PROFILES_KEY, kept);
        }}
        onClose={() => setIsCustomizerOpen(false)}
      />

      <WinModal
        isOpen={isWinModalOpen}
        levelId={level.id}
        levelTitle={level.title}
        isCuddleBonus={isCuddleBonus}
        profiles={profiles}
        timeSeconds={lastWinScore.timeSeconds}
        score={lastWinScore}
        isNewHighScore={isNewHighScore}
        hasNextLevel={levelIndex < PUZZLE_LEVELS.length - 1}
        onNextLevel={() => loadLevel(levelIndex + 1)}
        onReplayLevel={() => loadLevel(levelIndex)}
        onOpenLevelSelect={() => {
          setIsWinModalOpen(false);
          setIsLevelSelectOpen(true);
        }}
      />

      <LevelSelectModal
        isOpen={isLevelSelectOpen}
        levels={PUZZLE_LEVELS}
        currentLevelId={level.id}
        completedLevelIds={completedLevelIds}
        cuddleBonusLevelIds={cuddleBonusLevelIds}
        onSelectLevel={(id) => {
          const idx = PUZZLE_LEVELS.findIndex((l) => l.id === id);
          if (idx !== -1) loadLevel(idx);
        }}
        onClose={() => setIsLevelSelectOpen(false)}
      />
    </MobileFrame>
  );
}
