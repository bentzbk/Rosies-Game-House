import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { load, save, submitScore } from '../../shared/storage';
import { readLocalRun, writeLocalRun } from '../../shared/localRun';
import { t } from '../../shared/kidsMode';
import { H, W, drawKind, star, type Mood } from './art';
import { Sfx } from './audio';
import { Game, readSaved } from './game';
import { LEVELS } from './levels';
import type { Kind, Move, Place } from './logic';
import { meta } from './meta';
import { Scene } from './scene';

const ID = meta.id;
const FONT = '"Fredoka", "Rubik", "Trebuchet MS", system-ui, sans-serif';

const CSS = `
.g-turtle-crossing { font-family: ${FONT}; color: #3a2618; background: #8a5a3b; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.g-turtle-crossing .tc-frame { position: relative; height: 100%; width: 100%; max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; background: #ad7750; overflow: hidden; }
.g-turtle-crossing .tc-top { position: absolute; z-index: 900; top: 0; left: 0; right: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: max(8px, env(safe-area-inset-top)) 10px 0; pointer-events: none; }
.g-turtle-crossing .tc-top > * { pointer-events: auto; }
.g-turtle-crossing .tc-sign { background: #fff6e2; border: 2.5px solid #3a2618; border-radius: 12px; padding: 3px 12px 4px; text-align: center; line-height: 1.15; min-width: 0; box-shadow: 0 3px 0 rgba(58,38,24,.35); }
.g-turtle-crossing .tc-round { width: 40px; height: 40px; border-radius: 50%; border: 2.5px solid #3a2618; background: #fff6e2; font-size: 17px; display: grid; place-items: center; box-shadow: 0 3px 0 rgba(58,38,24,.35); }
.g-turtle-crossing .tc-stage { position: relative; z-index: 0; flex: 1; min-height: 0; overflow: hidden; }
.g-turtle-crossing .tc-who { position: absolute; left: 0; top: 0; background: transparent; border: 0; border-radius: 14px; touch-action: manipulation; cursor: pointer; }
.g-turtle-crossing .tc-panel { position: relative; z-index: 1; flex: none; background: #fff6e2; border-top: 3px solid #3a2618; padding: 9px 12px max(10px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 8px; min-height: 168px; justify-content: space-between; }
.g-turtle-crossing .tc-say { font-size: 16.5px; line-height: 1.22; font-weight: 600; text-align: center; min-height: 41px; display: flex; align-items: center; justify-content: center; }
.g-turtle-crossing .tc-say.bad { color: #b3261e; }
.g-turtle-crossing .tc-row { display: flex; gap: 8px; }
.g-turtle-crossing .tc-btn { flex: 1; font-family: inherit; font-weight: 700; font-size: 18px; line-height: 1.1; color: #3a2618; background: #fffdf6; border: 2.5px solid #3a2618; border-radius: 14px; padding: 9px 8px; box-shadow: 0 3px 0 #3a2618; min-height: 46px; touch-action: manipulation; cursor: pointer; }
.g-turtle-crossing .tc-btn.small { font-size: 14.5px; font-weight: 600; min-height: 38px; padding: 5px 6px; box-shadow: 0 2px 0 #3a2618; }
.g-turtle-crossing .tc-btn.go { background: #1f9aa6; color: #fff; } .g-turtle-crossing .tc-btn.risky { background: #d8503f; color: #fff; } .g-turtle-crossing .tc-btn.lit { animation: tc-lit 0.8s ease-in-out infinite alternate; }
.g-turtle-crossing .tc-btn:active, .g-turtle-crossing .tc-round:active { transform: translateY(2px); box-shadow: 0 1px 0 #3a2618; }
.g-turtle-crossing .tc-btn:disabled { opacity: .42; }
.g-turtle-crossing button:focus-visible { outline: 3px solid #f2b92e; outline-offset: 2px; }
.g-turtle-crossing .tc-over { position: absolute; inset: 0; z-index: 800; display: flex; align-items: center; justify-content: center; padding: 14px; background: rgba(58,30,14,.46); overflow: auto; }
.g-turtle-crossing .tc-card { margin: auto; width: 100%; max-width: 380px; background: #fff6e2; border: 3px solid #3a2618; border-radius: 22px; padding: 16px 16px 18px; text-align: center; box-shadow: 0 6px 0 rgba(58,38,24,.55); }
.g-turtle-crossing .tc-lv { position: relative; aspect-ratio: 1; border: 2.5px solid #3a2618; border-radius: 15px; background: #86d0c0; font: 700 21px ${FONT}; color: #3a2618; box-shadow: 0 3px 0 #3a2618; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; touch-action: manipulation; }
.g-turtle-crossing .tc-lv.next { background: #f58aa3; } .g-turtle-crossing .tc-lv:disabled { background: #d9ccb0; color: #8d7a60; box-shadow: none; }
@keyframes tc-lit { from { box-shadow: 0 3px 0 #3a2618, 0 0 0 0 #f2b92e; } to { box-shadow: 0 3px 0 #3a2618, 0 0 0 6px #f2b92e; } }
@media (orientation: landscape) and (max-height: 540px) {
  .g-turtle-crossing .tc-frame { max-width: none; flex-direction: row; }
  .g-turtle-crossing .tc-panel { width: 270px; border-top: 0; border-inline-start: 3px solid #3a2618; padding-top: 14px; justify-content: center; gap: 12px; }
  .g-turtle-crossing .tc-top { right: 270px; } [dir=rtl].g-turtle-crossing .tc-top { right: 0; left: 270px; }
  .g-turtle-crossing .tc-row.wrap { flex-wrap: wrap; }
}
`;

function useFont() {
  useEffect(() => {
    if (document.getElementById('tc-font')) return;
    const l = document.createElement('link');
    l.id = 'tc-font'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';
    document.head.appendChild(l);
  }, []);
}

// ---------------------------------------------------------------- words

const nameOf = (k: Kind) => ({ rosie: t('Rosie', 'רוזי'), rabbit: t('Rabbit', 'ארנב'), plant: t('Plant', 'צמח'), pot: t('Lemon tree', 'עץ לימון'), bone: t('Bone', 'עצם') })[k];

/** "Rosie and a rabbit", as the thing that is taken along. */
function group(kinds: Kind[]) {
  const n = (k: Kind) => kinds.filter((x) => x === k).length, out: string[] = [];
  if (n('rosie')) out.push(t('Rosie', 'את רוזי'));
  if (n('bone')) out.push(t('the bone', 'את העצם'));
  if (n('rabbit')) out.push(n('rabbit') > 1 ? t('two rabbits', 'שני ארנבים') : t('a rabbit', 'ארנב אחד'));
  if (n('plant')) out.push(n('plant') > 1 ? t('two plants', 'שני צמחים') : t('a plant', 'צמח אחד'));
  if (n('pot')) out.push(t('a lemon tree', 'עץ לימון'));
  return out.join(t(' and ', ' ו'));
}
function hintText(m: Move, cast: readonly Kind[]) {
  const who = group(m.load.map((i) => cast[i]));
  const where = { far: t('across', 'לצד השני'), stone: t('to the stone', 'לאבן'), near: t('back', 'בחזרה') }[m.to];
  return who ? t(`Hint: take ${who} ${where}.`, `רמז: לוקחים ${who} ${where}.`) : t(`Hint: paddle ${where} alone.`, `רמז: חותרים ${where} לבד.`);
}
function say(g: Game): { text: string; bad?: boolean } {
  if (g.phase === 'paddle') return { text: t('Splash, splash…', 'פליק, פלאק…') };
  if (g.phase === 'oops') return { text: t('Oh no!', 'אוי לא!'), bad: true };
  if (g.phase === 'lost') return { text: g.trouble?.eater === 'rosie' ? t('Rosie got the rabbit! It’s fine, just licked from ears to tail.', 'רוזי תפסה את הארנב! הוא בסדר, רק מלוקק מהאוזניים ועד הזנב.') : t('Burp! The rabbit had a very big salad.', 'גרפס! הארנב אכל סלט גדול מאוד.') };
  if (g.note === 'hint' && g.hint) return { text: hintText(g.hint, g.lv.cast) };
  if (g.note === 'other-side') return { text: t('Bentzi has to paddle over there first.', 'קודם בנצי צריך לחתור לשם.') };
  if (g.note === 'stone-full') return { text: g.aboard.length > 1 ? t('Only one friend fits on the stone.', 'רק חבר אחד נכנס על האבן.') : t('The stone is taken, or this one is too big for it.', 'האבן תפוסה, או שזה גדול מדי בשבילה.') };
  const d = g.dangers, dog = d.some((x) => x.eater === 'rosie'), bun = d.some((x) => x.eater === 'rabbit');
  if (dog && bun) return { text: t('If you go now, Rosie gets the rabbit and the plants get eaten!', 'אם יוצאים עכשיו, רוזי תתפוס את הארנב והצמחים ייאכלו!'), bad: true };
  if (dog) return { text: t('If you go now, Rosie gets the rabbit!', 'אם יוצאים עכשיו, רוזי תתפוס את הארנב!'), bad: true };
  if (bun) return { text: t('If you go now, the plants get eaten!', 'אם יוצאים עכשיו, הצמחים ייאכלו!'), bad: true };
  if (!g.aboard.length) return { text: g.now.float === 'near' ? t('Tap who comes along on the float.', 'נוגעים במי שמצטרף למצוף.') : t('Paddle on alone, or tap someone to take along.', 'חותרים לבד, או נוגעים במי שמצטרף.') };
  return { text: t('All good here. Off you go!', 'הכול בסדר כאן. אפשר לצאת!') };
}

// ---------------------------------------------------------------- little pictures

const FACE_BOX: Record<Kind, [number, number]> = { rosie: [96, 82], rabbit: [56, 72], plant: [44, 62], pot: [62, 102], bone: [52, 28] };
/** One of the cast, drawn small for the cards. */
function Face({ kind, h, look = 0, mood = 'idle' }: { kind: Kind; h: number; look?: number; mood?: Mood }) {
  const ref = useRef<HTMLCanvasElement>(null), [bw, bh] = FACE_BOX[kind], w = (bw / bh) * h;
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const k = (h / bh) * 3;
    c.setTransform(k, 0, 0, k, (bw / 2) * k, (bh - 5) * k);
    c.clearRect(-bw, -bh * 2, bw * 3, bh * 3);
    drawKind(c, kind, { t: 1.2, mood }, look);
  }, [kind, h, look, mood, bw, bh]);
  return <canvas ref={ref} width={Math.round(w * 3)} height={Math.round(h * 3)} style={{ width: w, height: h }} aria-hidden="true" />;
}
function Stars({ n, size }: { n: number; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const k = (size / 24) * 3;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, 80, 30);
    for (let i = 0; i < 3; i++) star(c, 13 + i * 24, 13, 10.5, i < n ? '#f6c531' : '#e6d9bd', 1.8);
  }, [n, size]);
  return <canvas ref={ref} width={Math.round(74 * (size / 24) * 3)} height={size * 3} style={{ width: 74 * (size / 24), height: size }} role="img" aria-label={t(`${n} of 3 stars`, `${n} מתוך 3 כוכבים`)} />;
}
const Chain = ({ h }: { h: number }) => (
  <div dir="ltr" className="flex items-end justify-center gap-2" role="img" aria-label={t('Rosie goes for the rabbits, the rabbits go for the plants', 'רוזי רודפת אחרי הארנבים, הארנבים אוכלים את הצמחים')}>
    <Face kind="rosie" h={h} mood="eager" /><Then /><Face kind="rabbit" h={h * 0.88} look={1} mood="eager" /><Then /><Face kind="plant" h={h * 0.76} mood="scared" />
  </div>
);
const Then = () => <svg width="26" height="20" viewBox="0 0 26 20" className="mb-3" aria-hidden="true"><path d="M2 10h18M13 3l8 7-8 7" fill="none" stroke="#d8362a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// ---------------------------------------------------------------- the game

type Screen = 'menu' | 'tip' | 'play';
const readStars = () => { const s = load<unknown>(ID, 'stars', []); return LEVELS.map((_, i) => { const v = Array.isArray(s) ? Number(s[i]) : 0; return v >= 1 && v <= 3 ? Math.floor(v) : 0; }); };

export default function TurtleCrossing({ onExit }: GameProps) {
  useFont();
  const [stars, setStars] = useState(readStars);
  const [muted, setMuted] = useState<boolean>(() => load<boolean>(ID, 'muted', false));
  const [screen, setScreen] = useState<Screen>('menu');
  const [, redraw] = useState(0);
  const saved = useMemo(() => readSaved(readLocalRun(ID)), []);
  const firstOpen = stars.findIndex((s) => !s);
  const play = useRef<{ g: Game; scene: Scene } | null>(null);
  const sfx = useRef<Sfx | null>(null);
  sfx.current ??= new Sfx();
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), hits = useRef<(HTMLButtonElement | null)[]>([]);

  const make = useCallback((level: number, resume: ReturnType<typeof readSaved> = null) => {
    const g = new Game(level, resume);
    g.onEvent = (e) => {
      const s = sfx.current!;
      if (e === 'board') s.hop(); else if (e === 'leave' || e === 'undo') s.off(); else if (e === 'no') s.no(); else if (e === 'go') s.row(g.span > 1 ? 3 : 2);
      else if (e === 'land') s.land(); else if (e === 'chase') s.chase(); else if (e === 'munch') s.munch();
      else if (e === 'won') {
        s.win();
        const next = readStars(); next[level] = Math.max(next[level], g.stars);
        save(ID, 'stars', next); submitScore(ID, next.reduce((a, b) => a + b, 0)); setStars(next);
      }
      writeLocalRun(ID, g.save());
      redraw((n) => n + 1);
    };
    return { g, scene: new Scene(g) };
  }, []);

  // behind the menu: the level you'd go on with
  const upNext = firstOpen < 0 ? 0 : firstOpen;
  play.current ??= make(saved?.level ?? upNext, saved);
  const open = (level: number) => { play.current = make(level); hits.current = []; redraw((n) => n + 1); };

  const start = (level: number) => {
    sfx.current!.unlock();
    open(level);
    const seen = load<number[]>(ID, 'tips', []);
    setScreen(Array.isArray(seen) && seen.includes(level) ? 'play' : 'tip');
  };
  const begin = () => {
    sfx.current!.unlock();
    const seen = load<number[]>(ID, 'tips', []), lv = play.current!.g.level;
    save(ID, 'tips', [...new Set([...(Array.isArray(seen) ? seen : []), lv])]);
    setScreen('play');
  };

  useEffect(() => { sfx.current!.setMuted(muted); save(ID, 'muted', muted); }, [muted]);
  useEffect(() => {
    const s = sfx.current!, onVis = () => { if (document.hidden) s.rest(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); s.close(); };
  }, []);

  // the picture
  useEffect(() => {
    const el = canvas.current!, box = stage.current!, c = el.getContext('2d')!;
    let raf = 0, last = performance.now();
    const make = (w: number, h: number) => { const b = document.createElement('canvas'); b.width = w; b.height = h; return b; };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(2.5, window.devicePixelRatio || 1);
      if (!w || !h || !play.current) return;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      const { g, scene } = play.current;
      g.tick(dt); scene.step(dt);
      // room for the sign at the top, and the rest of the yard around the edges
      const top = Math.min(46, h * 0.08), s = Math.min(w / W, (h - top) / (H - 14)), x = W / 2 - w / 2 / s, y = -top / s + 14 - ((h - top) / s - (H - 14)) * 0.5;
      scene.draw(c, { x, y, s, w, h, dpr }, make);
      hits.current.forEach((b, i) => {
        if (!b || !g.lv.cast[i]) return;
        const r = scene.hit(i);
        b.style.transform = `translate(${((r.x - x) * s).toFixed(1)}px, ${((r.y - y) * s).toFixed(1)}px)`; b.style.width = `${(r.w * s).toFixed(1)}px`; b.style.height = `${(r.h * s).toFixed(1)}px`; b.style.zIndex = String(Math.max(1, Math.round(r.y + r.h)));
        b.style.pointerEvents = r.still ? 'auto' : 'none'; // someone in mid-hop doesn't catch a tap meant for whoever is behind
      });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const { g } = play.current, lv = g.lv, here = g.now.float, busy = g.phase !== 'idle', line = say(g);
  const act = (f: () => void) => () => { sfx.current!.unlock(); f(); redraw((n) => n + 1); };
  const goLabel: Record<Place, string> = { far: t('Cross', 'לעבור'), near: t('Go back', 'לחזור'), stone: t('To the stone', 'לאבן') };
  const targets = ([['near', 'stone', 'far'], ['near', 'far']] as Place[][])[lv.stone ? 0 : 1].filter((p) => p !== here);
  const total = stars.reduce((a, b) => a + b, 0), going = g.phase !== 'won' && (g.trips > 0 || g.phase !== 'idle');

  return (
    <div className="g-turtle-crossing fixed inset-0" dir={t('ltr', 'rtl')} lang={t('en', 'he')}>
      <style>{CSS}</style>
      <div className="tc-frame">
        <div className="tc-top">
          <ExitButton onExit={onExit} className="!bg-[#fff6e2] !text-[#3a2618] !border-[#3a2618] rounded-[10px] !py-2.5" />
          {screen !== 'menu' && (
            <button className="tc-sign" onClick={act(() => setScreen('menu'))} aria-label={t('Choose a level', 'בחירת שלב')}>
              <div style={{ fontWeight: 700, fontSize: 15.5 }}>{g.level + 1}. {lv.name()} ▾</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, opacity: 0.85 }} data-trips={g.trips}>{t(`Trips ${g.trips} · fewest ${lv.best}`, `מעברים: ${g.trips} · הכי מעט: ${lv.best}`)}</div>
            </button>
          )}
          <button className="tc-round" aria-label={muted ? t('Sound on', 'להפעיל צליל') : t('Mute', 'להשתיק')} onClick={() => setMuted((m) => !m)}>{muted ? '🔇' : '🔊'}</button>
        </div>

        <div ref={stage} className="tc-stage">
          <canvas ref={canvas} className="block" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true" />
          {screen === 'play' && lv.cast.map((k, i) => (
            <button key={`${g.level}-${i}`} ref={(b) => { hits.current[i] = b; }} className="tc-who" data-kind={k} data-at={g.now.at[i]} aria-pressed={g.aboard.includes(i)} onClick={act(() => g.tap(i))}
              aria-label={`${nameOf(k)}, ${g.aboard.includes(i) ? t('on the float', 'על המצוף') : g.now.at[i] === 'stone' ? t('on the stone', 'על האבן') : g.now.at[i] === 'near' ? t('on the near side', 'בצד הקרוב') : t('across', 'בצד השני')}`} />
          ))}
        </div>

        <div className="tc-panel" data-phase={g.phase}>
          {g.phase === 'won' ? (
            <>
              <div className="flex items-center justify-center gap-3">
                <Stars n={g.stars} size={38} />
                <div className="text-start" style={{ lineHeight: 1.15 }}>
                  <div style={{ fontWeight: 700, fontSize: 20 }}>{t('Everyone’s across!', 'כולם עברו!')}</div>
                  <div style={{ fontSize: 14.5, fontWeight: 600 }}>{g.trips <= lv.best ? (g.hinted ? t('Fewest trips! No hint next time for 3 stars.', 'הכי מעט מעברים! בלי רמז מקבלים 3 כוכבים.') : t(`${g.trips} trips. It can’t be done in fewer!`, `${g.trips} מעברים. אי אפשר בפחות!`)) : t(`${g.trips} trips. It can be done in ${lv.best}.`, `${g.trips} מעברים. אפשר גם ב־${lv.best}.`)}</div>
                </div>
              </div>
              {g.level + 1 < LEVELS.length ? <button className="tc-btn go" onClick={act(() => start(g.level + 1))}>{t('Next level', 'לשלב הבא')}</button> : <div className="tc-say">{t('That was the last level. The whole yard thanks you!', 'זה היה השלב האחרון. כל החצר מודה לך!')}</div>}
              <div className="tc-row"><button className="tc-btn small" onClick={act(() => open(g.level))}>{t('Play again', 'עוד פעם')}</button><button className="tc-btn small" onClick={act(() => setScreen('menu'))}>{t('All levels', 'כל השלבים')}</button></div>
            </>
          ) : g.phase === 'lost' ? (
            <>
              <div className="tc-say" role="status">{line.text}</div>
              <button className="tc-btn go" onClick={act(() => g.undo())}>{t('Take that trip back', 'לבטל את המעבר הזה')}</button>
              <div className="tc-row"><button className="tc-btn small" onClick={act(() => g.restart())}>{t('Start the level again', 'להתחיל את השלב מחדש')}</button></div>
            </>
          ) : (
            <>
              <div className={`tc-say${line.bad ? ' bad' : ''}`} role="status">{line.text}</div>
              <div className="tc-row">
                {targets.map((p) => (
                  <button key={p} data-go={p} disabled={busy} className={`tc-btn ${g.dangers.length ? 'risky' : 'go'}${g.hint?.to === p && g.aboard.length === g.hint.load.length ? ' lit' : ''}`} onClick={act(() => g.go(p))}>{goLabel[p]}</button>
                ))}
              </div>
              <div className="tc-row">
                <button className="tc-btn small" disabled={busy || (!g.trips && !g.aboard.length)} onClick={act(() => g.undo())}>{t('Undo', 'ביטול')}</button>
                <button className="tc-btn small" disabled={busy} onClick={act(() => g.help())}>{t('Hint', 'רמז')}</button>
                <button className="tc-btn small" disabled={busy || !g.trips} onClick={act(() => g.restart())}>{t('Start again', 'מההתחלה')}</button>
              </div>
            </>
          )}
        </div>

        {screen === 'tip' && (
          <div className="tc-over">
            <div className="tc-card" role="dialog" aria-label={lv.name()}>
              <div style={{ fontSize: 14, fontWeight: 600, opacity: 0.75 }}>{t(`Level ${g.level + 1}`, `שלב ${g.level + 1}`)}</div>
              <h2 style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1, margin: '2px 0 12px' }}>{lv.name()}</h2>
              {g.level === 1 ? <Chain h={72} /> : <div className="flex items-end justify-center flex-wrap gap-x-2 gap-y-1">{lv.cast.map((k, i) => <span key={i}><Face kind={k} look={lv.cast.slice(0, i).filter((x) => x === k).length} h={{ rosie: 62, rabbit: 56, plant: 46, pot: 74, bone: 24 }[k]} /></span>)}</div>}
              <p style={{ fontSize: 17, lineHeight: 1.32, fontWeight: 500, margin: '14px 4px 16px' }}>{lv.tip()}</p>
              <button className="tc-btn go w-full" onClick={begin} autoFocus>{t('Let’s go!', 'יאללה!')}</button>
            </div>
          </div>
        )}

        {screen === 'menu' && (
          <div className="tc-over" style={{ paddingTop: 58 }}>
            <div className="tc-card">
              <h1 style={{ fontSize: 31, fontWeight: 700, lineHeight: 1.05 }}>{t('Pool Crossing', 'חוצים את הבריכה')}</h1>
              <p style={{ fontSize: 15.5, lineHeight: 1.28, fontWeight: 500, margin: '6px 2px 12px' }}>{t('Get everyone across the turtle pool. Mind who you leave together when Bentzi isn’t there!', 'מעבירים את כולם לצד השני של בריכת הצבים. שימו לב מי נשאר עם מי כשבנצי לא שם!')}</p>
              <Chain h={58} />
              <button className="tc-btn go w-full" style={{ marginTop: 14 }} autoFocus
                onClick={() => { if (!going) { start(upNext); return; } sfx.current!.unlock(); setScreen('play'); }}>
                {going ? t(`Go on with level ${g.level + 1}`, `להמשיך בשלב ${g.level + 1}`) : total ? t(`Play level ${upNext + 1}`, `לשחק בשלב ${upNext + 1}`) : t('Play', 'מתחילים')}
              </button>
              <div className="grid grid-cols-4 gap-2" style={{ marginTop: 14 }}>
                {LEVELS.map((l, i) => {
                  const shut = firstOpen >= 0 && i > firstOpen;
                  return (
                    <button key={i} className={`tc-lv${i === firstOpen ? ' next' : ''}`} disabled={shut} onClick={() => start(i)} aria-label={`${i + 1}. ${l.name()}${shut ? t(', not open yet', ', עדיין סגור') : ''}`}>
                      <span style={{ lineHeight: 1 }}>{i + 1}</span>{shut ? <span style={{ fontSize: 13 }} aria-hidden="true">🔒</span> : <Stars n={stars[i]} size={15} />}
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10, opacity: 0.8 }}>{t(`${total} of ${LEVELS.length * 3} stars`, `${total} מתוך ${LEVELS.length * 3} כוכבים`)}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
