import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { getHighScore, submitScore, load, save } from '../../shared/storage';
import { meta } from './meta';
import { Engine, readRunSave, type HudState, type ClearInfo } from './engine';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { ROSIE_PENALTY } from './sim';
import { t } from '../../shared/kidsMode';
import { SocialPostButton } from '../../shared/socialPost';

const ID = meta.id;

type Screen = 'start' | 'play' | 'clear' | 'over';

const CSS = `
.g-roomba-fling { font-family: 'Fredoka', 'Rubik', 'Pixelify Sans', system-ui, sans-serif; }
.g-roomba-fling .rf-btn { font-family: inherit; font-weight: 600; border-radius: 14px; padding: 12px 22px; font-size: 18px;
  box-shadow: 0 4px 0 rgba(0,0,0,0.25); transition: transform .06s; touch-action: manipulation; }
.g-roomba-fling .rf-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(0,0,0,0.25); }
.g-roomba-fling .rf-card { background: #fbf7ef; color: #3a332c; border-radius: 22px; box-shadow: 0 10px 40px rgba(0,0,0,0.35); }
@keyframes rf-pop { 0% { transform: scale(.85); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
.g-roomba-fling .rf-pop { animation: rf-pop .25s ease-out; }
`;

function Battery({ left, total }: { left: number; total: number }) {
  return (
    <div dir="ltr" className="flex items-center gap-[3px]" aria-label={t(`${left} flings left`, left === 1 ? 'נשארה זריקה אחת' : `נשארו ${left} זריקות`)}>
      <div className="flex gap-[2px] p-[2px] rounded-[4px] border-2 border-[#e9e3d8]">
        {Array.from({ length: total }, (_, i) => (
          <div
            key={i}
            className="w-[4px] h-[12px] rounded-[1px]"
            style={{ background: i < left ? (left <= 2 ? '#f0644a' : '#6ee08f') : 'rgba(255,255,255,0.12)' }}
          />
        ))}
      </div>
      <div className="w-[3px] h-[6px] rounded-r-[1px] bg-[#e9e3d8]" />
    </div>
  );
}

export default function Game({ onExit }: GameProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [screen, setScreen] = useState<Screen>('start');
  const screenRef = useRef<Screen>('start');
  const go = (value: Screen) => { screenRef.current = value; setScreen(value); };
  const [resume] = useState(() => readRunSave(readLocalRun(ID)));
  const [hud, setHud] = useState<HudState>({ level: 1, flings: 0, budget: 8, pct: 0, run: 0, bumps: 0 });
  const [clear, setClear] = useState<ClearInfo | null>(null);
  const [best, setBest] = useState(() => getHighScore(ID));
  const [muted, setMuted] = useState(() => load<boolean>(ID, 'muted', false));
  const [newBest, setNewBest] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const eng = new Engine(canvas, {
      onHud: setHud,
      onClear: (info) => {
        const nb = submitScore(ID, info.run);
        setNewBest(nb);
        setBest(getHighScore(ID));
        setClear(info);
        go('clear');
        writeLocalRun(ID, eng.snapshot('next'));
      },
      onOver: (info) => {
        const nb = submitScore(ID, info.run);
        setNewBest(nb);
        setBest(getHighScore(ID));
        setClear(info);
        go('over');
        writeLocalRun(ID, eng.snapshot('retry'));
      },
    });
    eng.sfx.setMuted(load<boolean>(ID, 'muted', false));
    engineRef.current = eng;
    const ro = new ResizeObserver(() => eng.resize(wrap.clientWidth, wrap.clientHeight));
    ro.observe(wrap);
    eng.resize(wrap.clientWidth, wrap.clientHeight);
    eng.newRun();
    eng.start();
    const stopSave = watchLocalRun(() => {
      if (screenRef.current === 'play') writeLocalRun(ID, eng.snapshot('play'));
    });
    const vis = () => eng.setPaused(document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => {
      stopSave();
      document.removeEventListener('visibilitychange', vis);
      ro.disconnect();
      eng.destroy();
    };
  }, []);

  const play = useCallback(() => {
    const e = engineRef.current!;
    e.sfx.unlock();
    e.sfx.click();
    setNewBest(false);
    if (resume) e.restore(readRunSave(readLocalRun(ID)) ?? resume);
    e.setActive(true);
    go('play');
    writeLocalRun(ID, e.snapshot('play'));
  }, [resume]);

  const next = useCallback(() => {
    const e = engineRef.current!;
    e.sfx.unlock();
    e.sfx.click();
    e.nextLevel();
    go('play');
    writeLocalRun(ID, e.snapshot('play'));
  }, []);

  const retry = useCallback(() => {
    const e = engineRef.current!;
    e.sfx.unlock();
    e.sfx.click();
    e.retryLevel();
    e.setActive(true);
    go('play');
    writeLocalRun(ID, e.snapshot('play'));
  }, []);

  const toggleMute = useCallback(() => {
    const m = !muted;
    setMuted(m);
    save(ID, 'muted', m);
    engineRef.current?.sfx.unlock();
    engineRef.current?.sfx.setMuted(m);
  }, [muted]);

  return (
    <div className="g-roomba-fling fixed inset-0 h-[100dvh] w-full flex flex-col bg-[#2e2925] text-[#f4efe6] select-none overflow-hidden" style={{ touchAction: 'none' }}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;600;700&family=Rubik:wght@400;600;700&display=swap" rel="stylesheet" />
      <style>{CSS}</style>

      {/* HUD */}
      <div className="flex items-center gap-2 px-3 pt-[max(8px,env(safe-area-inset-top))] pb-2 shrink-0">
        <ExitButton onExit={onExit} className="!bg-[#4a423a] !text-[#f4efe6] !border-[#f4efe6]/70 rounded-md" />
        <div className="flex-1 flex items-center justify-center gap-3 text-[14px] font-semibold">
          <span className="whitespace-nowrap text-[#ffd479]">{t(`LV ${hud.level}`, `שלב ${hud.level}`)}</span>
          <Battery left={Math.max(0, hud.budget - hud.flings)} total={hud.budget} />
          <span className="tabular-nums">🧹 {Math.round(hud.pct * 100)}%</span>
          {hud.bumps > 0 && <span className="tabular-nums text-[#ff8a75]" aria-label={t(`Rosie woken ${hud.bumps} times`, hud.bumps === 1 ? 'רוזי התעוררה פעם אחת' : `רוזי התעוררה ${hud.bumps} פעמים`)}>💢{hud.bumps}</span>}
        </div>
        <div className="text-end leading-tight">
          <div className="text-[10px] opacity-70">{t('SCORE', 'ניקוד')}</div>
          <div className="text-[15px] font-bold tabular-nums">{hud.run}</div>
        </div>
        <button
          onClick={toggleMute}
          aria-label={muted ? t('Sound on', 'להפעיל צליל') : t('Mute', 'להשתיק')}
          className="w-9 h-9 rounded-full bg-[#4a423a] text-[16px] flex items-center justify-center active:translate-y-[1px]"
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </div>

      <div ref={wrapRef} className="relative flex-1 min-h-0">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ touchAction: 'none' }} />

        {screen === 'start' && (
          <div className="absolute inset-0 flex items-center justify-center p-5 bg-black/35">
            <div className="rf-card rf-pop w-full max-w-[330px] p-6 text-center">
              <div className="text-[32px] font-bold leading-none text-[#2e3035]">{t('Roomba Fling', 'מעיפים את הרומבה')}</div>
              <div className="mt-1 text-[13px] text-[#8a7f72]">{t('Living room', 'הסלון')}</div>
              <div className="mt-4 text-[16px] leading-snug">
                {t('Drag back from the Roomba and let go to fling it. Clean as much floor as you can and reach the dock in as few flings as possible.', 'גוררים אחורה מהרומבה ומשחררים כדי להעיף אותה. מנקים כמה שיותר רצפה ומגיעים לתחנת הטעינה בכמה שפחות זריקות.')}
              </div>
              <div className="mt-2 text-[14px] font-semibold text-[#c0453a]">{t(`Don’t bump Rosie, she’s napping! Each bump costs ${ROSIE_PENALTY}.`, `ששש, רוזי ישנה! כל פעם שנתקלים בה יורדות ${ROSIE_PENALTY} נקודות.`)}</div>
              <button onClick={play} className="rf-btn mt-5 w-full bg-[#3fbf74] text-white">{resume ? t(`CONTINUE LEVEL ${resume.level + (resume.mode === 'next' ? 1 : 0)}`, `ממשיכים לשלב ${resume.level + (resume.mode === 'next' ? 1 : 0)}`) : t('PLAY', 'לשחק')}</button>
              <div className="mt-3 text-[13px] text-[#8a7f72]">{t('Best:', 'שיא:')} <b className="text-[#3a332c]">{best}</b></div>
            </div>
          </div>
        )}

        {(screen === 'clear' || screen === 'over') && clear && (
          <div className="absolute inset-0 flex items-center justify-center p-5 bg-black/40">
            <div className="rf-card rf-pop w-full max-w-[330px] p-6 text-center">
              <div className="text-[30px] font-bold leading-none" style={{ color: screen === 'clear' ? '#2f9e5e' : '#d0503a' }}>
                {screen === 'clear' ? t('Docked!', 'הגיעה לתחנה!') : t('Battery dead', 'הסוללה נגמרה')}
              </div>
              <div className="mt-1 text-[13px] text-[#8a7f72]">{t(`Level ${clear.level}`, `שלב ${clear.level}`)}</div>
              <div className="mt-4 space-y-1 text-[16px]">
                <div className="flex justify-between"><span>{t(`Floor cleaned ${clear.score.pct}%`, `רצפה נקייה ${clear.score.pct}%`)}</span><b dir="ltr">+{clear.score.cleanPts}</b></div>
                {screen === 'clear' && (
                  <div className="flex justify-between"><span>{t(`${clear.flings} fling${clear.flings === 1 ? '' : 's'} · battery left`, `${clear.flings === 1 ? 'זריקה אחת' : `${clear.flings} זריקות`} · נשארה סוללה`)}</span><b dir="ltr">+{clear.score.flingPts}</b></div>
                )}
                {clear.score.bumps > 0 && (
                  <div className="flex justify-between text-[#c0453a]"><span>{t(`Woke Rosie ×${clear.score.bumps}`, `הערנו את רוזי \u200e×${clear.score.bumps}`)}</span><b dir="ltr">−{clear.score.rosiePts}</b></div>
                )}
                {screen === 'clear' && clear.score.bumps === 0 && (
                  <div className="flex justify-between text-[#2f9e5e]"><span>{t('Rosie slept through it', 'רוזי לא התעוררה בכלל')}</span><b dir="ltr">+0</b></div>
                )}
                {screen === 'clear' && (
                  <div className="flex justify-between border-t border-[#e5ddd0] pt-1"><span>{t('Level score', 'ניקוד השלב')}</span><b>{clear.score.total}</b></div>
                )}
                <div className="flex justify-between text-[18px] pt-1"><span>{t('Total', 'סך הכול')}</span><b>{clear.run}</b></div>
                <div className="flex justify-between text-[14px] text-[#8a7f72]"><span>{t('Best', 'שיא')}</span><span>{best}{newBest ? t(' · NEW!', ' · שיא חדש!') : ''}</span></div>
              </div>
              {screen === 'clear' ? (
                <>
                  <button onClick={next} className="rf-btn mt-5 w-full bg-[#3fbf74] text-white">{t('NEXT LEVEL', 'לשלב הבא')}</button>
                  <SocialPostButton className="rf-btn mt-2 w-full bg-[#e8dfd0] text-[#3a332c] !text-[15px]" />
                  <div className="mt-3 flex gap-3">
                    <button onClick={retry} className="rf-btn flex-1 bg-[#e8dfd0] text-[#3a332c] !text-[15px]">{t('RETRY', 'שוב')}</button>
                    <button onClick={onExit} className="rf-btn flex-1 bg-[#e8dfd0] text-[#3a332c] !text-[15px]">{t('MAP', 'מפה')}</button>
                  </div>
                </>
              ) : (
                <div className="mt-5 flex gap-3">
                  <button onClick={retry} className="rf-btn flex-1 bg-[#3fbf74] text-white">{t('RETRY', 'שוב')}</button>
                  <button onClick={onExit} className="rf-btn flex-1 bg-[#e8dfd0] text-[#3a332c]">{t('MAP', 'מפה')}</button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
