import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { getHighScore, load, save, submitScore } from '../../shared/storage';
import { meta } from './meta';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { CSS } from './styles';
import { SocialPostButton } from '../../shared/socialPost';
import { CounterTop, INK, KitchenBackdrop, Loaf, P, Person, Phone, PlataSurface, Urn, WallClock, type Mood } from './art';
import { attention } from './logic/attention';
import { useCandle } from './useCandle';
import { dateLabel, hhmm } from './logic/hebcal';
import { isComplete, newBraid, type BraidState } from './logic/challah';
import { isLoaded } from './logic/plata';
import { newCall, rng, usedLines, type CallState } from './logic/calls';
import { GAME_MINUTES, LEVEL_SECONDS, levelParams, levelScore, type LevelParams } from './logic/levels';
import { ChallahTask } from './ChallahTask';
import { UrnTask, boilProgress, newUrn, urnStatus, type UrnState } from './UrnTask';
import { PlataTask, newPlata, type PlataState } from './PlataTask';
import { PhoneCall } from './PhoneCall';
import { setMuted, sfx, startBoil, stopBoil } from './sfx';
import { isHebrew, t as tr } from '../../shared/kidsMode';

type Screen = 'start' | 'play' | 'clear' | 'over';
type TaskId = 'challah' | 'urn' | 'plata' | 'mom';
const TASKS: { id: TaskId; name: string }[] = [
  { id: 'challah', name: tr('Challah', 'חלה') },
  { id: 'urn', name: tr('Urn', 'מיחם') },
  { id: 'plata', name: tr('Plata', 'פלטה') },
  { id: 'mom', name: tr('Mom', 'אמא') },
];

interface Calls {
  done: number;
  active: CallState | null;
  ringing: boolean;
  nextRing: number;
  /** Earliest time Mom may call again (used to call early once everything else is done). */
  earliest: number;
  used: number[];
}

interface LevelState {
  p: LevelParams;
  braid: BraidState;
  urn: UrnState;
  plata: PlataState;
  calls: Calls;
}

type Save = { level: number; score: number } & (
  | { mode: 'checkpoint' }
  | { mode: 'play'; elapsed: number; state: Omit<LevelState, 'p'> }
);

function savedRun(): Save | null {
  const s = readLocalRun(meta.id) as Save | null;
  if (!s || !Number.isSafeInteger(s.level) || s.level < 1 || !Number.isFinite(s.score) || s.score < 0) return null;
  if (s.mode === 'checkpoint') return s;
  if (s.mode !== 'play' || !Number.isFinite(s.elapsed) || s.elapsed < 0 || s.elapsed > LEVEL_SECONDS) return null;
  const r = s.state;
  if (!r?.braid || !Array.isArray(r.braid.crosses) || !Array.isArray(r.braid.order) || !r.urn ||
      !r.plata || !Array.isArray(r.plata.placed) || !r.calls || !Array.isArray(r.calls.used) ||
      (r.calls.active && (!Array.isArray(r.calls.active.queue) || !Array.isArray(r.calls.active.replyOrder)))) return null;
  return s;
}

function newLevel(level: number): LevelState {
  const p = levelParams(level);
  return {
    p,
    braid: newBraid(p.strands, p.crosses),
    urn: newUrn(),
    plata: newPlata(),
    calls: { done: 0, active: null, ringing: false, nextRing: p.ringAt[0], earliest: 2, used: [] },
  };
}

function doneMap(lv: LevelState): Record<TaskId, boolean> {
  return {
    challah: isComplete(lv.braid),
    urn: lv.urn.boiled,
    plata: lv.plata.plugged && isLoaded(lv.plata.placed),
    mom: lv.calls.done >= lv.p.calls,
  };
}

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Bowlby+One&family=Fredoka:wght@500;600;700&display=swap';

export default function Game({ onExit }: GameProps) {
  const candle = useCandle();
  const [resume] = useState(savedRun);
  const active = useRef(false);
  const [screen, setScreen] = useState<Screen>('start');
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => getHighScore(meta.id));
  const [muted, setMutedState] = useState(() => load<boolean>(meta.id, 'muted', false));
  const [lv, setLv] = useState<LevelState>(() => newLevel(1));
  const [t, setT] = useState(0);
  const tRef = useRef(0);
  const [toppledAt, setToppledAt] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<{ pts: number; secondsLeft: number; newBest: boolean; total: number } | null>(null);
  const randRef = useRef(rng(Date.now() & 0xffffffff));
  const lastRing = useRef(-10);
  const lastTick = useRef(0);
  const flush = useRef(() => {});
  flush.current = () => {
    if (!active.current || screen !== 'play') return;
    const { p: _p, ...state } = lv;
    const calls = { ...state.calls, nextRing: Number.isFinite(state.calls.nextRing) ? state.calls.nextRing : LEVEL_SECONDS + 1 };
    writeLocalRun(meta.id, { mode: 'play', level, score, elapsed: Math.min(tRef.current, LEVEL_SECONDS), state: { ...state, calls } } satisfies Save);
  };
  useEffect(() => watchLocalRun(() => flush.current()), []);

  useEffect(() => setMuted(muted), [muted]);
  useEffect(() => () => stopBoil(), []);

  // Clock: requestAnimationFrame while playing.
  useEffect(() => {
    if (screen !== 'play' || paused) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      tRef.current += dt;
      setT(tRef.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [screen, paused]);

  // Pause when the tab is hidden.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && screen === 'play') {
        setPaused(true);
        stopBoil();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [screen]);

  const done = doneMap(lv);
  const doneCount = Object.values(done).filter(Boolean).length;

  // Game logic tick.
  useEffect(() => {
    if (screen !== 'play' || paused) return;
    // Urn finishes boiling.
    if (lv.urn.on && !lv.urn.boiled && boilProgress(lv.urn, t) >= 1) {
      stopBoil();
      sfx.done();
      setLv((s) => ({ ...s, urn: { ...s.urn, boiled: true } }));
      return;
    }
    // Mom calls.
    const c = lv.calls;
    if (!c.ringing && !c.active && c.done < lv.p.calls) {
      const othersDone = done.challah && done.urn && done.plata;
      if (t >= c.nextRing || (othersDone && t >= c.earliest)) {
        setLv((s) => ({ ...s, calls: { ...s.calls, ringing: true } }));
        return;
      }
    }
    if (c.ringing && t - lastRing.current > 1.4) {
      lastRing.current = t;
      sfx.ring();
      if (!muted) {
        try {
          navigator.vibrate?.([180, 90, 180]);
        } catch {}
      }
    }
    // Level complete.
    if (doneCount === 4) {
      const secondsLeft = Math.max(0, LEVEL_SECONDS - t);
      const pts = levelScore(level, secondsLeft);
      const total = score + pts;
      const newBest = submitScore(meta.id, total);
      if (newBest) setBest(total);
      setScore(total);
      setResult({ pts, secondsLeft, newBest, total });
      stopBoil();
      sfx.fanfare();
      active.current = false;
      writeLocalRun(meta.id, { mode: 'checkpoint', level: level + 1, score: total } satisfies Save);
      setScreen('clear');
      return;
    }
    // Out of time.
    if (t >= LEVEL_SECONDS) {
      const newBest = submitScore(meta.id, score);
      if (newBest) setBest(score);
      setResult({ pts: 0, secondsLeft: 0, newBest, total: score });
      stopBoil();
      sfx.lose();
      active.current = false;
      writeLocalRun(meta.id, { mode: 'checkpoint', level, score } satisfies Save);
      setScreen('over');
      return;
    }
    // The clock ticks every second, louder in the last 10.
    const sec = Math.floor(t);
    if (sec !== lastTick.current) {
      lastTick.current = sec;
      sfx.tick(LEVEL_SECONDS - t <= 10);
    }
  }, [t, screen, paused, lv, done.challah, done.urn, done.plata, doneCount, level, score, muted]);

  const startLevel = useCallback((n: number, points: number, restore?: Extract<Save, { mode: 'play' }>) => {
    setLevel(n);
    setScore(points);
    const state = restore ? { ...restore.state, p: levelParams(n) } : newLevel(n);
    setLv(state);
    const at = restore?.elapsed ?? 0;
    tRef.current = at;
    setT(at);
    lastRing.current = at - 10;
    lastTick.current = Math.floor(at);
    setToppledAt(null);
    setPaused(false);
    setResult(null);
    if (state.urn.on && !state.urn.boiled) startBoil();
    active.current = true;
    if (!restore) writeLocalRun(meta.id, { mode: 'checkpoint', level: n, score: points } satisfies Save);
    setScreen('play');
  }, []);

  const startGame = () => {
    sfx.tap();
    const s = savedRun() ?? resume;
    startLevel(s?.level ?? 1, s?.score ?? 0, s?.mode === 'play' ? s : undefined);
  };

  const answerPhone = () => {
    if (!lv.calls.ringing) return;
    sfx.blip();
    setLv((s) => ({ ...s, calls: { ...s.calls, ringing: false, active: newCall(s.p.wrapsPerCall, randRef.current, s.calls.used) } }));
  };

  const hangUp = () => {
    setLv((s) => {
      const doneN = s.calls.done + 1;
      const used = s.calls.active ? [...s.calls.used, ...usedLines(s.calls.active)] : s.calls.used;
      const next = doneN < s.p.calls ? Math.max(s.p.ringAt[doneN], tRef.current + 4) : Infinity;
      return { ...s, calls: { done: doneN, active: null, ringing: false, nextRing: next, earliest: tRef.current + 1.5, used } };
    });
  };

  const toggleMute = () => {
    const m = !muted;
    setMutedState(m);
    save(meta.id, 'muted', m);
    if (!m && lv.urn.on && !lv.urn.boiled && screen === 'play') startBoil();
  };

  const startMinutes = candle.info.minutes - GAME_MINUTES;
  const gameMinutes = startMinutes + (Math.min(t, LEVEL_SECONDS) / LEVEL_SECONDS) * GAME_MINUTES;
  const timeLeft = LEVEL_SECONDS - t;
  const alarm = screen === 'play' && timeLeft <= 10;
  const skyT = screen === 'start' ? 0.55 : screen === 'clear' || screen === 'over' ? 1 : Math.round((t / LEVEL_SECONDS) * 60) / 60;
  const mood: Mood = screen === 'clear' ? 'happy' : alarm || screen === 'over' ? 'worried' : 'calm';
  const showHint = level === 1;
  const parasha = isHebrew() ? candle.info.parashaHe : candle.info.parasha;
  const minutesLeft = result ? Math.round((result.secondsLeft / LEVEL_SECONDS) * GAME_MINUTES) : 0;
  const alerts = screen === 'play' ? attention({ t, ringing: lv.calls.ringing, urnOn: lv.urn.on, done, toppledAt }) : [];

  const statusText = (id: TaskId): string => {
    if (done[id]) return tr('Done!', 'סיימנו!');
    switch (id) {
      case 'challah':
        return tr(`${lv.braid.crosses.length}/${lv.braid.target} crosses`, `${lv.braid.crosses.length}/${lv.braid.target} קליעות`);
      case 'urn':
        return urnStatus(lv.urn, t);
      case 'plata':
        return lv.plata.plugged ? tr(`${lv.plata.placed.length}/6 on`, `${lv.plata.placed.length}/6 הונחו`) : tr('Plug in', 'לחבר לשקע');
      case 'mom':
        return lv.calls.ringing ? tr('RINGING! Tap to answer', 'מצלצל! לענות') : lv.calls.active ? tr('On a call', 'בשיחה') : tr(`${lv.calls.done}/${lv.p.calls} calls`, `${lv.calls.done}/${lv.p.calls} שיחות`);
    }
  };

  const scene = useMemo(
    () => (
      <>
        <KitchenBackdrop t={skyT} lit={screen === 'clear'} />
      </>
    ),
    [skyT, screen],
  );

  return (
    <div className="g-shabbos relative w-full h-[100dvh] overflow-hidden select-none">
      <link rel="stylesheet" href={FONT_HREF} />
      <style>{CSS}</style>

      {/* Kitchen scene (start / level clear / game over) */}
      {screen !== 'play' && (
      <svg viewBox="0 0 390 760" preserveAspectRatio="xMidYMax meet" className="absolute inset-x-0 bottom-0 w-full h-full">
        {scene}
        <WallClock x={318} y={196} r={40} minutes={screen === 'start' ? candle.info.minutes - 60 : gameMinutes} alarm={alarm} />
        <Person who="bentzi" x={248} y={352} s={0.9} mood={mood} />
        <Person who="shai" x={352} y={364} s={0.82} mood={mood} flip />
        <CounterTop />
        {/* stations on the counter */}
        <g transform="translate(52 478)">
          <rect x={-42} y={-6} width={84} height={10} rx={4} fill={P.wood} stroke={INK} strokeWidth={3} />
          <g transform="translate(0 -6)">
            {done.challah ? (
              <Loaf w={70} h={30} />
            ) : (
              <g>
                {[-10, 0, 10].map((dy, i) => (
                  <path key={i} d={`M -32 ${-4 - i * 5} Q 0 ${-12 - i * 5 + dy * 0.2} 32 ${-4 - i * 5}`} stroke={INK} strokeWidth={9} fill="none" strokeLinecap="round" />
                ))}
                {[-10, 0, 10].map((dy, i) => (
                  <path key={i} d={`M -32 ${-4 - i * 5} Q 0 ${-12 - i * 5 + dy * 0.2} 32 ${-4 - i * 5}`} stroke={P.dough} strokeWidth={5} fill="none" strokeLinecap="round" />
                ))}
              </g>
            )}
          </g>
        </g>
        <Urn x={147} y={480} s={0.6} on={lv.urn.on} boiled={lv.urn.boiled} progress={boilProgress(lv.urn, t)} />
        <g transform="translate(242 466)">
          <PlataSurface w={lv.p.plateW} on={lv.plata.plugged} placed={lv.plata.placed} unit={0.3} />
        </g>
        <Phone x={337} y={478} s={1} ringing={screen === 'play' && lv.calls.ringing} />
        {/* task cards on the island doors */}
        {TASKS.map((task, i) => {
          const x = 8 + i * 95;
          const ok = done[task.id];
          const ringing = task.id === 'mom' && lv.calls.ringing;
          return (
            <g key={task.id}>
              <rect x={x + 4} y={518} width={80} height={66} rx={10} fill={ok ? '#bfe6c2' : ringing ? '#fff1a8' : P.cream} stroke={INK} strokeWidth={3} />
              <text x={x + 44} y={543} textAnchor="middle" className="sh-small" fill={INK} style={{ fontSize: 16 }}>
                {task.name}
              </text>
              <text x={x + 44} y={564} textAnchor="middle" className="sh-tiny" fill={ringing ? P.red : INK} style={{ fontSize: 11 }}>
                {statusText(task.id)}
              </text>
              {ok && (
                <g transform={`translate(${x + 78} 520)`}>
                  <circle r={12} fill={P.green} stroke={INK} strokeWidth={2.5} />
                  <path d="M -5 0 L -1 4 L 6 -4" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      )}

      {/* The counter: all four stations live at once */}
      {screen === 'play' && (
        <div
          className="sh-board absolute inset-x-0 bottom-0 top-[68px] grid gap-1.5 p-1.5"
          style={{ gridTemplateColumns: '1.9fr 1fr', gridTemplateRows: 'minmax(0,1fr) minmax(0,0.92fr) auto' }}
        >
          <Station title={tr('Challah', 'חלה')} status={statusText('challah')} done={done.challah} alert={alerts.includes('challah')}>
            <ChallahTask braid={lv.braid} showHint={showHint} onChange={(b) => setLv((s) => ({ ...s, braid: b }))} />
          </Station>
          <Station title={tr('Urn', 'מיחם')} status={statusText('urn')} done={done.urn} alert={alerts.includes('urn')}>
            <UrnTask
              urn={lv.urn}
              t={t}
              showHint={showHint}
              onChange={(u) => {
                if (u.on && !lv.urn.on) startBoil();
                setLv((s) => ({ ...s, urn: u }));
              }}
            />
          </Station>
          <Station title={tr('Plata', 'פלטה')} status={statusText('plata')} done={done.plata} alert={alerts.includes('plata')} wide>
            <PlataTask
              plata={lv.plata}
              plateW={lv.p.plateW}
              margin={lv.p.margin}
              showHint={showHint}
              onChange={(pl) => setLv((s) => ({ ...s, plata: pl }))}
              onTopple={() => setToppledAt(tRef.current)}
            />
          </Station>
          <button
            className={`sh-phonestrip col-span-2 flex items-center gap-3 px-3 py-1.5 text-start ${lv.calls.ringing ? 'ringing' : ''} ${done.mom ? 'done' : ''}`}
            onClick={answerPhone}
            disabled={!lv.calls.ringing}
            aria-label={tr('Phone', 'טלפון')}
          >
            <svg viewBox="-40 -76 80 84" width={44} height={46} className="shrink-0">
              <Phone x={0} y={0} ringing={lv.calls.ringing || !!lv.calls.active} />
            </svg>
            <div className="flex-1 leading-tight">
              <div className="sh-title text-[17px]">{lv.calls.ringing ? tr('Mom is calling!', 'אמא מתקשרת!') : done.mom ? tr('Mom: all caught up ✓', 'אמא: התעדכנו בהכול ✓') : lv.calls.active ? tr('On the phone with Mom', 'בטלפון עם אמא') : tr('Phone', 'טלפון')}</div>
              <div className="sh-tiny opacity-90">
                {lv.calls.ringing
                  ? tr('Tap to answer. She will NOT stop ringing.', 'לוחצים כדי לענות. היא לא תוותר!')
                  : done.mom
                    ? tr('See you at lunch tomorrow.', 'נתראה מחר בצהריים.')
                    : tr(
                        `Mom will call ${lv.p.calls - lv.calls.done} more time${lv.p.calls - lv.calls.done === 1 ? '' : 's'} before Shabbat.`,
                        `אמא תתקשר עוד ${['', 'פעם אחת', 'פעמיים'][lv.p.calls - lv.calls.done] ?? `${lv.p.calls - lv.calls.done} פעמים`} לפני שבת.`,
                      )}
              </div>
            </div>
            {lv.calls.ringing && <div className="sh-answer">{tr('Answer', 'לענות')}</div>}
          </button>
        </div>
      )}

      {/* Mom's call pops up over the counter; the other stations keep going */}
      {screen === 'play' && lv.calls.active && (
        <div className="sh-callcard absolute inset-x-1.5 bottom-1.5 z-30 h-[48%] flex">
          <PhoneCall
            call={lv.calls.active}
            index={lv.calls.done}
            total={lv.p.calls}
            rand={randRef.current}
            onUpdate={(c) => setLv((s) => ({ ...s, calls: { ...s.calls, active: c } }))}
            onHangUp={hangUp}
          />
        </div>
      )}

      {/* HUD */}
      <div className="sh-hud absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-2 pt-2 pb-1.5">
        <ExitButton
          onExit={() => {
            stopBoil();
            onExit();
          }}
          className="!bg-[#e2674f] !text-[#fdf6e7] !border-[#fdf6e7] rounded-lg"
        />
        <div className="flex-1 flex flex-col items-center leading-none">
          <div className={`sh-clock ${alarm ? 'alarm' : ''}`}>{hhmm(screen === 'start' ? startMinutes : gameMinutes)}</div>
          <div className="sh-tiny opacity-90 mt-0.5">
            🕯 {candle.info.time} · {screen === 'play' || screen === 'clear' ? tr(`Level ${level}`, `שלב ${level}`) : tr('Tel Aviv', 'תל אביב')}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button className="sh-icon" onClick={toggleMute} aria-label={muted ? tr('Unmute', 'להפעיל צליל') : tr('Mute', 'להשתיק')}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>
      {screen === 'play' && (
        <div className="absolute inset-x-0 top-[62px] z-20 h-[6px] bg-[#231c2b]">
          <div className="h-full" style={{ width: `${Math.max(0, (timeLeft / LEVEL_SECONDS) * 100)}%`, background: alarm ? '#ff6b5a' : '#f2d24c' }} />
        </div>
      )}

      {/* Start screen */}
      {screen === 'start' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#231c2b]/40">
          <div className="sh-card w-full max-w-[360px] p-5 flex flex-col items-center gap-3 text-center">
            <div className="sh-title text-[30px] text-[#f2d24c]">
              {tr('Getting Ready', 'מתארגנים')}
              <br />
              {tr('for Shabbos', 'לשבת')}
            </div>
            <div className="text-[15px] font-semibold leading-snug">
              {tr(
                'Braid the challah, boil the urn, load the plata and get Mom off the phone before candle lighting!',
                'קולעים חלה, מרתיחים את המיחם, מעמיסים את הפלטה ומסיימים את השיחה עם אמא, הכול לפני הדלקת הנרות!',
              )}
            </div>
            <div className="w-full rounded-2xl bg-[#231c2b] px-3 py-2.5">
              <div className="sh-tiny opacity-80">{tr('This week in Tel Aviv', 'השבוע בתל אביב')} · {dateLabel(candle.info.date)}</div>
              <div className="sh-title text-[24px] text-[#f2d24c]">🕯 {tr('Candles', 'הדלקת נרות')} {candle.info.time}</div>
              {parasha && <div className="sh-tiny opacity-90">{parasha}</div>}
              <div className={`sh-tiny mt-1 ${candle.info.source === 'hebcal' ? 'text-[#9fe0a8]' : 'text-[#ffb4a6]'}`}>{candle.note}</div>
            </div>
            <div className="sh-tiny opacity-90">
              {tr(
                `The clock runs the 3 hours before candles (${hhmm(startMinutes)} → ${candle.info.time}) in 60 seconds.`,
                `השעון עובר את 3 השעות שלפני הדלקת הנרות (מ־${hhmm(startMinutes)} עד ${candle.info.time}) ב־60 שניות.`,
              )}
            </div>
            <div className="sh-small text-[#9fd6cf]">{tr('Best:', 'שיא:')} {best}</div>
            <button className="sh-btn" onClick={startGame}>
              {resume ? tr(`CONTINUE LEVEL ${resume.level}`, `ממשיכים בשלב ${resume.level}`) : tr('PLAY', 'לשחק')}
            </button>
          </div>
        </div>
      )}

      {/* Level clear */}
      {screen === 'clear' && result && (
        <div className="absolute inset-x-0 top-[70px] z-40 flex justify-center p-4">
          <div className="sh-card w-full max-w-[360px] p-5 flex flex-col items-center gap-2 text-center">
            <div className="sh-title text-[30px] text-[#f2d24c]">{tr('Shabbat Shalom!', 'שבת שלום!')}</div>
            <div className="text-[15px] font-semibold">
              {tr(`Level ${level} done with ${minutesLeft} minutes to spare.`, `סיימנו את שלב ${level}, ${minutesLeft === 0 ? 'ממש ברגע האחרון!' : minutesLeft === 1 ? 'ונשארה עוד דקה אחת.' : `ונשארו עוד ${minutesLeft} דקות.`}`)}
            </div>
            <div className="sh-small"><bdi dir="ltr">+{result.pts}</bdi> · {tr('Score', 'ניקוד')} {result.total}</div>
            <div className="sh-tiny text-[#9fd6cf]">{result.newBest ? tr('New best!', 'שיא חדש!') : tr(`Best: ${best}`, `שיא: ${best}`)}</div>
            <div className="flex gap-3 mt-2">
              <button className="sh-btn" onClick={() => startLevel(level + 1, score)}>
                {tr('NEXT', 'הלאה')}
              </button>
              <button className="sh-btn alt" onClick={onExit}>
                {tr('MAP', 'מפה')}
              </button>
            </div>
            <SocialPostButton className="sh-btn alt w-full" style={{ fontSize: 16, padding: '6px 10px' }} />
          </div>
        </div>
      )}

      {/* Game over */}
      {screen === 'over' && result && (
        <div className="absolute inset-x-0 top-[70px] z-40 flex justify-center p-4">
          <div className="sh-card w-full max-w-[360px] p-5 flex flex-col items-center gap-2 text-center">
            <div className="sh-title text-[28px] text-[#ff8a7a]">{tr('Shabbat came in!', 'השבת נכנסה!')}</div>
            <div className="text-[15px] font-semibold">
              {tr('Still to do:', 'עוד נשאר:')} {TASKS.filter((x) => !done[x.id]).map((x) => x.name).join(', ')}
            </div>
            <div className="sh-small">{tr('Score', 'ניקוד')} {result.total}</div>
            <div className="sh-tiny text-[#9fd6cf]">{result.newBest ? tr('New best!', 'שיא חדש!') : tr(`Best: ${best}`, `שיא: ${best}`)}</div>
            <div className="flex gap-3 mt-2">
              <button className="sh-btn" onClick={() => startLevel(level, score)}>
                {tr('RETRY', 'שוב')}
              </button>
              <button className="sh-btn alt" onClick={onExit}>
                {tr('MAP', 'מפה')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paused */}
      {paused && screen === 'play' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#231c2b]/70">
          <div className="sh-card p-6 flex flex-col items-center gap-4">
            <div className="sh-title text-[28px]">{tr('Paused', 'הפסקה')}</div>
            <button
              className="sh-btn"
              onClick={() => {
                setPaused(false);
                if (lv.urn.on && !lv.urn.boiled) startBoil();
              }}
            >
              {tr('RESUME', 'ממשיכים')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** One live counter station: a header (name, status, done/alert) over a directly interactive panel. */
function Station({ title, status, done, alert, wide, children }: { title: string; status: string; done: boolean; alert: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className={`sh-station ${wide ? 'col-span-2' : ''} ${done ? 'done' : ''} ${alert && !done ? 'alert' : ''}`}>
      <header className="flex items-center justify-between gap-1 px-2 py-0.5">
        <span className="sh-title text-[14px]">{title}</span>
        <span className="sh-tiny truncate">{done ? tr('✓ Done', '✓ סיימנו') : status}</span>
      </header>
      <div className="flex-1 min-h-0 relative">{children}</div>
    </section>
  );
}
