import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { isKidsMode, t } from '../../shared/kidsMode';
import { getHighScore, submitScore } from '../../shared/storage';
import { Engine, type Hud } from './engine';
import { household, type ListSource, type ListState } from './household';
import { PRACTICE, SECTION_ORDER, toItems, type Item, type Section } from './list';
import type { Sim } from './sim';
import { meta } from './meta';

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';
const CSS = `
.g-chop { position: fixed; inset: 0; overflow: hidden; background: #25272c; color: #2b1d14; font: 500 17px/1.35 "Fredoka", "Rubik", system-ui, sans-serif; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
.g-chop * { box-sizing: border-box; }
.g-chop canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
.g-chop .cl-bar { position: absolute; left: 0; right: 0; top: 0; height: 52px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 8px; pointer-events: none; z-index: 2; }
.g-chop .cl-bar button { pointer-events: auto; }
.g-chop .cl-side { display: flex; gap: 6px; align-items: center; min-width: 88px; }
.g-chop .cl-side.end { justify-content: flex-end; }
.g-chop .cl-exit, .g-chop .cl-ic { height: 40px; min-width: 40px; padding: 0 10px; border: 2.5px solid #2b1d14; border-radius: 11px; background: #fff8e6; color: #2b1d14; font: 700 14px/1 "Fredoka", "Rubik", system-ui, sans-serif; cursor: pointer; }
.g-chop .cl-ic { padding: 0; display: grid; place-items: center; }
.g-chop .cl-score { text-align: center; line-height: 1.05; background: rgba(43,29,20,.86); color: #fff8e6; border-radius: 12px; padding: 5px 14px; }
.g-chop .cl-score b { display: block; font-size: 21px; font-weight: 700; font-variant-numeric: tabular-nums; }
.g-chop .cl-score span { font-size: 12.5px; }
.g-chop .cl-over { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 60px 14px 14px; background: rgba(20,14,10,.45); }
.g-chop .cl-card { width: 100%; max-width: 400px; max-height: 100%; display: flex; flex-direction: column; background: #fff8e6; border: 3px solid #2b1d14; border-radius: 20px; box-shadow: 0 6px 0 #2b1d14; padding: 20px 20px 18px; overflow: hidden; }
.g-chop .cl-roll { overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-y; min-height: 0; margin: 0 -4px; padding: 0 4px 6px; }
.g-chop h1, .g-chop h2 { margin: 0; font-weight: 700; line-height: 1.1; text-wrap: balance; }
.g-chop h1 { font-size: 36px; } .g-chop h2 { font-size: 27px; }
.g-chop p { margin: 8px 0 0; }
.g-chop .cl-btn { display: block; width: 100%; min-height: 48px; margin-top: 12px; padding: 9px 14px; border: 3px solid #2b1d14; border-radius: 14px; background: #fff8e6; color: #2b1d14; font: 600 18px/1.2 "Fredoka", "Rubik", system-ui, sans-serif; box-shadow: 0 4px 0 #2b1d14; cursor: pointer; }
.g-chop .cl-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 #2b1d14; }
.g-chop .cl-btn.main { background: #ffd23f; font-size: 21px; font-weight: 700; }
.g-chop .cl-btn:focus-visible, .g-chop .cl-ic:focus-visible, .g-chop .cl-exit:focus-visible, .g-chop .cl-link:focus-visible { outline: 3px solid #2f6fb5; outline-offset: 2px; }
.g-chop .cl-link { display: inline-block; margin-top: 12px; min-height: 40px; padding: 6px 4px; border: 0; background: none; color: #2f5f96; font: 600 16px/1.2 "Fredoka", "Rubik", system-ui, sans-serif; text-decoration: underline; cursor: pointer; }
.g-chop .cl-links { display: flex; flex-wrap: wrap; gap: 0 18px; }
.g-chop .cl-small { font-size: 15px; color: #6d5136; }
.g-chop .cl-list { list-style: none; margin: 4px 0 0; padding: 0; }
.g-chop .cl-list li { display: flex; gap: 9px; align-items: baseline; padding: 5px 0; border-bottom: 1.5px dashed #e2cfa9; font-size: 18px; }
.g-chop .cl-list li span { flex: none; width: 16px; font-weight: 700; color: #3f8a34; }
.g-chop .cl-list li bdi { flex: 1; min-width: 0; overflow-wrap: anywhere; text-align: left; }
[dir="rtl"] .g-chop .cl-list li bdi { text-align: right; }
.g-chop .cl-sec { margin-top: 13px; font-size: 14px; font-weight: 700; color: #8a6231; }
.g-chop .cl-miss { margin-top: 12px; padding: 9px 13px 11px; border-radius: 14px; background: #ffe0d6; }
.g-chop .cl-miss .cl-sec { margin-top: 0; color: #b0301f; }
.g-chop .cl-miss li { border-color: #f0b8a8; font-weight: 700; font-size: 20px; } .g-chop .cl-miss li:last-child { border: 0; padding-bottom: 0; } .g-chop .cl-miss li span { color: #b0301f; }
@media (max-height: 480px) { .g-chop .cl-over { padding-top: 10px; } .g-chop .cl-card { max-width: min(560px, calc(100% - 190px)); padding: 14px 18px; } .g-chop h1 { font-size: 28px; } }
`;

const sectionName = (s: Section): string => ({
  produce: t('Fruit and vegetables', 'פירות וירקות'), dairy: t('Fridge', 'מקרר'), bakery: t('Bakery', 'מאפים'), meat: t('Meat and fish', 'בשר ודגים'),
  pantry: t('Shelves', 'מדפים'), drinks: t('Drinks', 'שתייה'), house: t('Household', 'לבית'), other: t('Everything else', 'כל השאר'),
})[s];

type Screen = 'start' | 'play' | 'end';
interface Result { got: Item[]; missed: Item[]; score: number; best: boolean; practice: boolean }

/**
 * Chop List: the open items on the household shopping list fly out of the bag, to be chopped and remembered.
 * `source` says where the list comes from; without it, the household dashboard is asked (never in kids mode).
 */
export default function ChopList({ onExit, source }: GameProps & { source?: ListSource }) {
  const kids = isKidsMode();
  const src = useMemo<ListSource | null>(() => source ?? (kids ? null : household()), [source, kids]);
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [screen, setScreen] = useState<Screen>('start');
  const [hud, setHud] = useState<Hud>({ score: 0, round: 0, done: 0, total: 1 });
  const [result, setResult] = useState<Result | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const on = useRef(screen); on.current = screen;
  const practising = useRef(false);

  useEffect(() => src?.watch(setList), [src]);

  useEffect(() => {
    if (!document.querySelector(`link[href="${FONT_HREF}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_HREF; document.head.appendChild(l); }
    const cv = canvas.current!, box = host.current!;
    const e = new Engine(cv, {
      onHud: setHud,
      onDone: (sim: Sim) => {
        setResult({ got: sim.got, missed: sim.missed, score: sim.score, best: submitScore(meta.id, sim.score), practice: practising.current });
        setScreen('end');
        e.stop();
        src?.reload(); // so the next game has whatever was added or ticked off meanwhile
      },
    });
    eng.current = e; setMuted(e.sfx.muted);
    const fit = () => e.resize(box.clientWidth, box.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    void document.fonts?.ready?.then(() => e.refreshFonts());
    const fonts = () => e.refreshFonts();
    document.fonts?.addEventListener?.('loadingdone', fonts);
    let raf = 0, last = performance.now(), broken = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); // booked first, so one bad frame can't stop the game
      const dt = (now - last) / 1000; last = now;
      try { e.frame(dt); } catch (x) { if (String(x) !== broken) { broken = String(x); console.error('Chop List', broken); } }
    };
    raf = requestAnimationFrame(loop);

    const at = (p: PointerEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [p.clientX - r.left, p.clientY - r.top]; };
    const down = (p: PointerEvent) => { p.preventDefault(); e.sfx.unlock(); try { cv.setPointerCapture(p.pointerId); } catch { /* the pointer may already be gone */ } e.down(p.pointerId, ...at(p)); };
    const move = (p: PointerEvent) => { for (const q of p.getCoalescedEvents?.() ?? []) e.move(p.pointerId, ...at(q)); e.move(p.pointerId, ...at(p)); };
    const up = (p: PointerEvent) => e.up(p.pointerId);
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const hide = () => {
      if (document.hidden) { if (on.current === 'play') { e.paused = true; setPaused(true); } }
      else if (on.current !== 'play') src?.reload();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', hide); document.fonts?.removeEventListener?.('loadingdone', fonts);
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up);
      e.stop(); e.sfx.close(); eng.current = null;
    };
  }, [src]);

  const ours = list.status === 'ready' ? toItems(list.items) : [];
  const play = (items: Item[], practice: boolean) => {
    if (!items.length) return;
    practising.current = practice;
    eng.current!.sfx.unlock();
    eng.current!.start(items);
    setPaused(false); setScreen('play');
  };
  const playPractice = () => play(toItems(PRACTICE.map(([en, he]) => t(en, he))), true);
  const pause = (v: boolean) => { eng.current!.paused = v; setPaused(v); };

  const practiceLink = <button className="cl-link" onClick={playPractice}>{t('Play with a practice list', 'משחקים עם רשימה לדוגמה')}</button>;
  const again = result?.practice ? playPractice : () => (ours.length ? play(ours, false) : setScreen('start'));

  return (
    <div className="g-chop" ref={host} onContextMenu={(e) => e.preventDefault()}>
      <style>{CSS}</style>
      <canvas ref={canvas} aria-label={t('Swipe across the groceries to chop them.', 'מחליקים אצבע על המצרכים כדי לחתוך.')} />
      <div className="cl-bar">
        <div className="cl-side"><ExitButton onExit={onExit} className="cl-exit" /></div>
        {screen === 'play' && (
          <div className="cl-score"><b>{hud.score}</b><span>{t(`Round ${hud.round + 1} · ${Math.min(hud.done, hud.total)}/${hud.total}`, `סיבוב ${hud.round + 1} · ${Math.min(hud.done, hud.total)}/${hud.total}`)}</span></div>
        )}
        <div className="cl-side end">
          {screen === 'play' && !paused && <button className="cl-ic" onClick={() => pause(true)} aria-label={t('Pause', 'הפסקה')}><Icon d="M8 5v14M16 5v14" /></button>}
          <button className="cl-ic" onClick={() => setMuted(eng.current!.sfx.toggle())} aria-label={muted ? t('Sound on', 'להדליק קול') : t('Sound off', 'לכבות קול')}>
            <Icon d={muted ? 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6' : 'M4 9v6h4l5 4V5L8 9zM17 9q2.5 3 0 6M19.5 6.5q5 5.5 0 11'} />
          </button>
        </div>
      </div>

      {screen === 'play' && paused && (
        <Card>
          <h2>{t('Paused', 'הפסקה')}</h2>
          <button className="cl-btn main" onClick={() => pause(false)}>{t('Keep chopping', 'ממשיכים לחתוך')}</button>
          <button className="cl-btn" onClick={() => { eng.current!.stop(); setPaused(false); setScreen('start'); }}>{t('Stop this game', 'עוצרים את המשחק')}</button>
        </Card>
      )}

      {screen === 'start' && (
        <Card>
          <div className="cl-roll">
            <h1>{meta.title}</h1>
            <p>{t('Your shopping list flies out of the bag. Swipe to chop each thing, and you’ll remember it at the store.', 'רשימת הקניות עפה מהסל. מחליקים אצבע כדי לחתוך, וזוכרים הכול בחנות.')}</p>
            {!src && <button className="cl-btn main" onClick={playPractice}>{t('Play', 'משחקים!')}</button>}
            {src && list.status === 'loading' && <><p aria-live="polite">{t('Getting your shopping list…', 'מביאים את הרשימה…')}</p>{practiceLink}</>}
            {src && list.status === 'signed-out' && (
              <>
                {list.problem && <p role="alert"><b>{
                  list.problem === 'blocked' ? 'Your browser blocked the Google window. Allow pop-ups for this page, then try again.'
                    : list.problem === 'site' ? 'The home dashboard doesn’t accept sign-ins from this page yet.'
                      : 'The Google sign-in didn’t go through. Try again.'}</b></p>}
                <button className="cl-btn main" onClick={() => src.signIn()}>Use our shopping list</button>
                <p className="cl-small">Sign in with the Google account you use for the home dashboard. The game only reads the list and never changes it.</p>
                {practiceLink}
              </>
            )}
            {src && list.status === 'refused' && (
              <>
                <p role="alert"><b>That Google account can’t open the home dashboard, so there’s no list to show.</b></p>
                <button className="cl-btn main" onClick={() => src.signIn()}>Use another account</button>
                {practiceLink}
              </>
            )}
            {src && list.status === 'offline' && (
              <>
                <p role="alert"><b>I couldn’t reach your shopping list. Check the connection and try again.</b></p>
                <button className="cl-btn main" onClick={() => src.reload()}>Try again</button>
                {practiceLink}
              </>
            )}
            {src && list.status === 'ready' && (
              <>
                {ours.length ? (
                  <button className="cl-btn main" onClick={() => play(ours, false)}>{ours.length === 1 ? 'Chop 1 thing to buy' : `Chop ${ours.length} things to buy`}</button>
                ) : (
                  <>
                    <p><b>There’s nothing left on your shopping list.</b></p>
                    <button className="cl-btn main" onClick={playPractice}>Play with a practice list</button>
                  </>
                )}
                <div className="cl-links">{ours.length > 0 && practiceLink}<button className="cl-link" onClick={() => src.signOut()}>Sign out</button></div>
              </>
            )}
            {getHighScore(meta.id) > 0 && <p className="cl-small">{t('Best score:', 'שיא:')} {getHighScore(meta.id)}</p>}
          </div>
        </Card>
      )}

      {screen === 'end' && result && (
        <Card>
          <h2>{result.missed.length ? t(`${result.got.length} of ${result.got.length + result.missed.length} in the bag`, `${result.got.length} מתוך ${result.got.length + result.missed.length} בסל`) : t('The whole list is in the bag!', 'כל הרשימה בסל!')}</h2>
          <p className="cl-small">{t('Score', 'ניקוד')} {result.score}{result.best ? t(', your best yet', ', שיא חדש') : ''}{result.practice ? t('. This was the practice list, not your own.', '. זו הייתה רשימה לדוגמה.') : ''}</p>
          <div className="cl-roll" tabIndex={0}>
            {result.missed.length > 0 && (
              <div className="cl-miss">
                <div className="cl-sec">{t('Look at these once more', 'כדאי להסתכל שוב')}</div>
                <ul className="cl-list">{result.missed.map((i) => <li key={i.id}><span aria-hidden>○</span><bdi>{i.text}</bdi></li>)}</ul>
              </div>
            )}
            {SECTION_ORDER.map((s) => {
              const here = result.got.filter((i) => i.section === s);
              return here.length ? (
                <div key={s}>
                  <div className="cl-sec">{sectionName(s)}</div>
                  <ul className="cl-list">{here.map((i) => <li key={i.id}><span aria-hidden>✓</span><bdi>{i.text}</bdi></li>)}</ul>
                </div>
              ) : null;
            })}
          </div>
          <div>
            {result.missed.length > 0 && result.got.length > 0 && <button className="cl-btn main" onClick={() => play(toItems(result.missed.map((i) => i.text)), result.practice)}>{t('Chop just those', 'חותכים רק אותם')}</button>}
            <button className={`cl-btn${result.missed.length > 0 && result.got.length > 0 ? '' : ' main'}`} onClick={again}>{t('Play again', 'עוד פעם')}</button>
          </div>
        </Card>
      )}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="cl-over"><div className="cl-card">{children}</div></div>;
}
function Icon({ d }: { d: string }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}
