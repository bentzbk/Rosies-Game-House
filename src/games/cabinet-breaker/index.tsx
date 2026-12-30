import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { getHighScore, load, save, submitScore } from '../../shared/storage';
import { Engine, readRunSave, type Hud } from './engine';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { levelDef } from './levels';
import { meta } from './meta';
import { t } from '../../shared/kidsMode';
import { SocialPostButton } from '../../shared/socialPost';

type Screen = 'start' | 'play' | 'clear' | 'over';

const CSS = `
.g-cabinet-breaker { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; font-family: "Fredoka", "Rubik", "Baloo 2", system-ui, sans-serif; }
.g-cabinet-breaker .cb-card {
  background: #fff8ea;
  border: 3px solid #2b1d14;
  border-radius: 18px;
  box-shadow: 0 6px 0 #2b1d14, 0 18px 40px rgba(0,0,0,.35);
  color: #2b1d14;
}
.g-cabinet-breaker .cb-btn {
  border: 3px solid #2b1d14; border-radius: 14px; font-weight: 700;
  box-shadow: 0 4px 0 #2b1d14; transition: transform .06s, box-shadow .06s;
}
.g-cabinet-breaker .cb-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 #2b1d14; }
.g-cabinet-breaker .cb-hud { text-shadow: 0 2px 0 rgba(0,0,0,.7), 0 0 6px rgba(0,0,0,.8); }
@keyframes cb-pop { 0% { transform: scale(.7); opacity: 0 } 70% { transform: scale(1.04) } 100% { transform: scale(1); opacity: 1 } }
.g-cabinet-breaker .cb-pop { animation: cb-pop .28s ease-out both; }
`;

function Lemon({ dim = false }: { dim?: boolean; key?: React.Key }) {
  return (
    <svg width="18" height="15" viewBox="0 0 18 15" style={{ opacity: dim ? 0.25 : 1 }} aria-hidden>
      <ellipse cx="9" cy="8" rx="7.6" ry="6" fill="#ffd92e" stroke="#7a4f00" strokeWidth="1.2" />
      <ellipse cx="16.6" cy="8" rx="1.3" ry="1" fill="#e0a300" />
      <ellipse cx="14" cy="2.6" rx="2.8" ry="1.3" fill="#4c9a3a" transform="rotate(-30 14 2.6)" />
      <ellipse cx="6.5" cy="5.5" rx="2" ry="1.1" fill="#fff" opacity=".7" />
    </svg>
  );
}

export default function Game({ onExit }: GameProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [resume] = useState(() => readRunSave(readLocalRun(meta.id)));
  const [screen, setScreen] = useState<Screen>('start');
  const screenRef = useRef<Screen>('start');
  const [hud, setHud] = useState<Hud>({ score: 0, lives: 3, level: 0 });
  const [best, setBest] = useState(() => getHighScore(meta.id));
  const [newBest, setNewBest] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [muted, setMuted] = useState(() => load<boolean>(meta.id, 'muted', false));
  const [paused, setPaused] = useState(false);
  const [board, setBoard] = useState({ w: 360, h: 700, scale: 1 });

  const go = (s: Screen) => {
    screenRef.current = s;
    setScreen(s);
  };

  // Fonts for the cartoon UI.
  useEffect(() => {
    const id = 'cb-font-fredoka';
    if (!document.getElementById(id)) {
      const l = document.createElement('link');
      l.id = id;
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Rubik:wght@500;600;700&display=swap';
      document.head.appendChild(l);
    }
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    let finishTimer: number | undefined;
    const eng = new Engine(canvas, {
      onHud: (h) => setHud(h),
      onClear: (b) => {
        setBonus(b);
        const nb = submitScore(meta.id, eng.sim.score);
        setNewBest(nb);
        setBest(getHighScore(meta.id));
        writeLocalRun(meta.id, eng.snapshot());
        finishTimer = window.setTimeout(() => go('clear'), 700);
      },
      onOver: () => {
        const nb = submitScore(meta.id, eng.sim.score);
        setNewBest(nb);
        setBest(getHighScore(meta.id));
        writeLocalRun(meta.id, eng.snapshot());
        finishTimer = window.setTimeout(() => go('over'), 900);
      },
    });
    eng.sfx.muted = muted;
    engineRef.current = eng;
    // Test hook for automated playtests only.
    if (window.location.search.includes('cbdebug')) (window as unknown as { __cb: Engine }).__cb = eng;
    const fit = () => {
      const w = wrapRef.current!;
      setBoard(eng.layout(w.clientWidth, w.clientHeight));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrapRef.current!);
    // Draw the idle scene behind the start card.
    eng.render();
    const stopSave = watchLocalRun(() => {
      if (screenRef.current === 'play') writeLocalRun(meta.id, eng.snapshot());
    });
    return () => {
      stopSave();
      window.clearTimeout(finishTimer);
      ro.disconnect();
      eng.stop();
      eng.sfx.suspend();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause when the tab is hidden.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && screenRef.current === 'play') {
        engineRef.current?.pause();
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const play = useCallback(() => {
    const eng = engineRef.current!;
    eng.sfx.unlock();
    setNewBest(false);
    if (resume) eng.restore(readRunSave(readLocalRun(meta.id)) ?? resume);
    else eng.newGame();
    go('play');
    writeLocalRun(meta.id, eng.snapshot());
  }, [resume]);

  const retry = useCallback(() => {
    const eng = engineRef.current!;
    eng.sfx.unlock();
    setNewBest(false);
    eng.retryLevel();
    go('play');
    writeLocalRun(meta.id, eng.snapshot());
  }, []);

  const next = useCallback(() => {
    const eng = engineRef.current!;
    eng.sfx.unlock();
    setNewBest(false);
    eng.nextLevel();
    go('play');
    writeLocalRun(meta.id, eng.snapshot());
  }, []);

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    save(meta.id, 'muted', m);
    if (engineRef.current) engineRef.current.sfx.muted = m;
  };

  const pause = () => {
    const eng = engineRef.current;
    if (!eng || eng.sim.over || eng.sim.cleared || screenRef.current !== 'play') return;
    eng.pause();
    setPaused(true);
    writeLocalRun(meta.id, eng.snapshot());
  };
  const unpause = () => {
    engineRef.current?.resume();
    setPaused(false);
  };

  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== 'play') return;
    const eng = engineRef.current!;
    if (eng.paused || eng.sim.over || eng.sim.cleared) return;
    eng.sfx.unlock();
    eng.pointer(e.clientX);
  };
  const onMove = (e: React.PointerEvent) => {
    if (screenRef.current !== 'play' || engineRef.current?.paused) return;
    if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) engineRef.current!.pointer(e.clientX);
  };
  const onUp = () => {
    if (screenRef.current !== 'play' || engineRef.current?.paused) return;
    engineRef.current!.release();
  };

  const hudH = Math.round(58 * board.scale);
  const level = levelDef(hud.level);

  return (
    <div
      className="g-cabinet-breaker fixed inset-0 select-none overflow-hidden"
      style={{
        background: '#1b1b1e',
        touchAction: 'none',
      }}
    >
      <style>{CSS}</style>
      <div
        ref={wrapRef}
        className="absolute inset-0 flex items-center justify-center"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="relative" style={{ width: board.w, height: board.h }}>
          <canvas ref={canvasRef} className="block" />
          {/* HUD on the crown moulding */}
          <div className="cb-hud absolute left-0 right-0 top-0 flex items-center justify-between px-2 text-white" style={{ height: Math.max(hudH, 48) }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
              <ExitButton
                onExit={onExit}
                className="!font-sans !text-[12px] !font-bold !rounded-lg !bg-[#fff8ea] !text-[#2b1d14] !border-[#2b1d14] shadow-[0_3px_0_#1d1410]"
              />
            </div>
            <div className="flex flex-col items-center leading-none">
              <div className="text-[22px] font-bold tabular-nums">{hud.score}</div>
              <div className="text-[11px] opacity-85 mt-0.5">
                {t(`BEST ${Math.max(best, hud.score)} · LV ${hud.level + 1}`, `שיא ${Math.max(best, hud.score)} · שלב ${hud.level + 1}`)}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <div className="flex gap-0.5" aria-label={t(`${hud.lives} lives`, hud.lives === 1 ? 'נשאר לימון אחד' : `נשארו ${hud.lives} לימונים`)}>
                {[0, 1, 2].map((i) => (
                  <Lemon key={i} dim={i >= hud.lives} />
                ))}
              </div>
              {screen === 'play' && !paused && (
                <button onClick={pause} aria-label={t('Pause game', 'הפסקה')} title={t('Pause game', 'הפסקה')}
                  className="h-11 w-11 rounded-lg bg-[#fff8ea] text-[#2b1d14] border-2 border-[#2b1d14] font-bold text-[17px] shadow-[0_3px_0_#1d1410]">
                  <span aria-hidden="true">Ⅱ</span>
                </button>
              )}
              <button
                onClick={toggleMute}
                aria-label={muted ? t('Sound on', 'להפעיל צליל') : t('Mute', 'להשתיק')}
                className="w-8 h-8 rounded-lg bg-[#fff8ea] text-[#2b1d14] border-2 border-[#2b1d14] flex items-center justify-center text-[15px] shadow-[0_3px_0_#1d1410]"
              >
                {muted ? '🔇' : '🔊'}
              </button>
            </div>
          </div>

          {paused && screen === 'play' && (
            <Overlay>
              <h2 className="text-[26px] font-bold">{t('Paused', 'הפסקה')}</h2>
              <button className="cb-btn mt-4 min-h-11 w-full bg-[#ffd23f] text-[18px]" onClick={unpause} autoFocus>{t('RESUME', 'ממשיכים')}</button>
              <button className="cb-btn mt-3 min-h-11 w-full bg-[#fff8ea] text-[16px]" onClick={onExit}>{t('MAP', 'מפה')}</button>
            </Overlay>
          )}

          {screen === 'start' && (
            <Overlay>
              <div className="text-[13px] font-semibold tracking-wide text-[#9a7432]">{t("BENTZI & SHAI'S KITCHEN", 'המטבח של בנצי ושי')}</div>
              <h1 className="text-[34px] font-bold leading-none mt-1">{t('Cabinet Breaker', 'שוברים ארונות')}</h1>
              <p className="text-[16px] mt-3 leading-snug">
                {t(
                  'Drag the bamboo board along the counter, bounce the lemon and smash everything off the shelves: the pink French press, the clay pot, the air fryer… Catch falling lemons (a spare one at four refills a lost lemon), tahini, coffee and Tabasco for surprises, plus the milk carton for a 30-second egg-catching fridge raid, and squish slugs and cockroaches for a bonus!',
                  'גוררים את קרש הבמבוק לאורך השיש, מקפיצים את הלימון ומנפצים כל מה שעל המדפים: קנקן הקפה הוורוד, סיר החרס, האייר פרייר… תופסים לימונים נופלים (כשיש כבר ארבעה, לימון נוסף מחזיר אחד שאבד). טחינה, קפה וטבסקו עושים הפתעות, קרטון חלב פותח 30 שניות של תפיסת ביצים במקרר, ועל מעיכת חשופיות וג׳וקים יש בונוס!',
                )}
              </p>
              <div className="text-[15px] mt-3">
                {t('Best:', 'שיא:')} <b>{best}</b>
              </div>
              <button className="cb-btn mt-4 w-full py-3 text-[22px] bg-[#ffd23f]" onClick={play}>
                {resume ? t(`CONTINUE LEVEL ${1 + (resume.mode === 'play' ? resume.sim.level : resume.level)}`, `ממשיכים לשלב ${1 + (resume.mode === 'play' ? resume.sim.level : resume.level)}`) : t('PLAY', 'לשחק')}
              </button>
              <button className="cb-btn mt-3 w-full py-2 text-[16px] bg-[#fff8ea]" onClick={onExit}>
                {t('MAP', 'מפה')}
              </button>
            </Overlay>
          )}

          {screen === 'clear' && (
            <Overlay>
              <div className="text-[13px] font-semibold tracking-wide text-[#9a7432]">{t(`LEVEL ${hud.level + 1} CLEARED`, `שלב ${hud.level + 1} הושלם!`)}</div>
              <h2 className="text-[30px] font-bold leading-none mt-1">{t('Shelves empty!', 'המדפים ריקים!')}</h2>
              <div className="text-[15px] mt-2 opacity-80">{t(`“${level.name}” is in pieces.`, `״${level.name}״: הכול התנפץ לרסיסים.`)}</div>
              <Stats score={hud.score} best={best} newBest={newBest} extra={t(`Clear bonus +${bonus}`, `בונוס סיום \u200e+${bonus}`)} />
              <button className="cb-btn mt-4 w-full py-3 text-[20px] bg-[#ffd23f]" onClick={next}>
                {t('NEXT LEVEL', 'לשלב הבא')}
              </button>
              <SocialPostButton className="cb-btn mt-2 w-full py-2 text-[15px] bg-[#fff8ea]" />
              <button className="cb-btn mt-3 w-full py-2 text-[16px] bg-[#fff8ea]" onClick={onExit}>
                {t('MAP', 'מפה')}
              </button>
            </Overlay>
          )}

          {screen === 'over' && (
            <Overlay>
              <div className="text-[13px] font-semibold tracking-wide text-[#c0463a]">{t('OUT OF LEMONS', 'נגמרו הלימונים')}</div>
              <h2 className="text-[30px] font-bold leading-none mt-1">{t('Game over', 'המשחק נגמר')}</h2>
              <div className="text-[15px] mt-2 opacity-80">{t(`You reached level ${hud.level + 1}.`, `הגעתם לשלב ${hud.level + 1}.`)}</div>
              <Stats score={hud.score} best={best} newBest={newBest} />
              <button className="cb-btn mt-4 w-full py-3 text-[20px] bg-[#ffd23f]" onClick={retry}>
                {t('RETRY', 'שוב')}
              </button>
              <button className="cb-btn mt-3 w-full py-2 text-[16px] bg-[#fff8ea]" onClick={onExit}>
                {t('MAP', 'מפה')}
              </button>
            </Overlay>
          )}
        </div>
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[rgba(30,20,10,0.35)] px-5" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}>
      <div className="cb-card cb-pop w-full max-w-[330px] px-6 py-6 text-center">{children}</div>
    </div>
  );
}

function Stats({ score, best, newBest, extra }: { score: number; best: number; newBest: boolean; extra?: string }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      <div className="rounded-xl bg-[#f3e2c4] py-2">
        <div className="text-[12px] font-semibold opacity-70">{t('SCORE', 'ניקוד')}</div>
        <div className="text-[26px] font-bold tabular-nums leading-tight">{score}</div>
      </div>
      <div className="rounded-xl bg-[#f3e2c4] py-2">
        <div className="text-[12px] font-semibold opacity-70">{newBest ? t('NEW BEST!', 'שיא חדש!') : t('BEST', 'שיא')}</div>
        <div className={`text-[26px] font-bold tabular-nums leading-tight ${newBest ? 'text-[#c0463a]' : ''}`}>{best}</div>
      </div>
      {extra && <div className="col-span-2 text-[14px] font-semibold text-[#9a7432]">{extra}</div>}
    </div>
  );
}
