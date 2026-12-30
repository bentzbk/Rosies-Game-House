import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { LandscapeFrame } from '../../shared/LandscapeFrame';
import { SocialPostButton } from '../../shared/socialPost';
import { isHebrew, t } from '../../shared/kidsMode';
import { load, save } from '../../shared/storage';
import { meta } from './meta';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { LEVELS, buildLevel, type Level } from './levels';
import { Run } from './sim';
import { drawWorld } from './draw';

type Screen = 'menu' | 'play' | 'won';
interface Best { time: number; bones: number }
const CACHE = new Map<string, Level>();
const levelOf = (i: number) => { const d = LEVELS[i]; let l = CACHE.get(d.id); if (!l) { l = buildLevel(d); CACHE.set(d.id, l); } return l; };
const medal = (s: number, par: number) => (s <= par * 1.2 ? '🥇' : s <= par * 1.8 ? '🥈' : '🥉');
/** The two arrows keep their order inside a Hebrew sentence, left before right. */
const ARROWS = '\u2066◀\u00a0▶\u2069';

const motionOf = (r: Run) => { const { lv, events, got, killed, ...motion } = r; return motion; };
type Motion = ReturnType<typeof motionOf>;
type Save = { id: string } & ({ mode: 'checkpoint' } | { mode: 'play'; motion: Motion; got: number[]; killed: number[] });

function savedRun(): Save | null {
  const s = readLocalRun(meta.id) as Save | null;
  if (!s || !LEVELS.some(l => l.id === s.id)) return null;
  if (s.mode === 'checkpoint') return s;
  return s.mode === 'play' && s.motion && Array.isArray(s.got) && s.got.every(Number.isInteger) ? s : null;
}

export default function Game({ onExit }: GameProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const [resume, setResume] = useState(savedRun);
  const [screen, setScreen] = useState<Screen>('menu');
  const screenRef = useRef<Screen>('menu');
  const [li, setLi] = useState(0);
  const liRef = useRef(0);
  const [bests, setBests] = useState<Record<string, Best>>(() => load(meta.id, 'bests', {}));
  const [result, setResult] = useState({ time: 0, bones: 0, newBest: false });
  const [toast, setToast] = useState('');
  const [hintOn, setHintOn] = useState(false);
  const run = useRef<Run | null>(null);
  const keys = useRef({ left: false, right: false, jump: false, spin: false });
  const touch = useRef({ dir: 0, jump: false, spin: false });
  const toastTimer = useRef(0);
  const say = useCallback((m: string) => { setToast(m); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 1500); }, []);

  const startLevel = useCallback((i: number, fromCheckpoint = false) => {
    const lv = levelOf(i), prev = run.current;
    if (fromCheckpoint && prev && prev.lv === lv && prev.checkpoint >= 0) { run.current = new Run(lv, lv.checkpoints[prev.checkpoint], prev.got, 0); run.current.checkpoint = prev.checkpoint; }
    else run.current = new Run(lv);
    liRef.current = i; setLi(i); setHintOn(true); window.setTimeout(() => setHintOn(false), 9000);
    screenRef.current = 'play'; setScreen('play');
    writeLocalRun(meta.id, { mode: 'checkpoint', id: lv.id } satisfies Save);
  }, []);

  const flushRun = useCallback(() => {
    let r = run.current;
    if (screenRef.current !== 'play' || !r || r.won) return;
      if (r.dead) {
        const dead = r;
        r = dead.checkpoint >= 0 ? new Run(dead.lv, dead.lv.checkpoints[dead.checkpoint], dead.got) : new Run(dead.lv);
        r.checkpoint = dead.checkpoint;
      }
    writeLocalRun(meta.id, { mode: 'play', id: r.lv.id, motion: motionOf(r), got: [...r.got], killed: [...r.killed] } satisfies Save);
  }, []);
  useEffect(() => watchLocalRun(flushRun), [flushRun]);

  const menu = () => {
    flushRun();
    setResume(savedRun());
    screenRef.current = 'menu';
    setScreen('menu');
  };

  const continueRun = () => {
    const s = savedRun() ?? resume;
    const i = LEVELS.findIndex(l => l.id === s?.id);
    if (!s || i < 0) return;
    startLevel(i);
    const r = run.current;
    if (s.mode !== 'play' || !r) return;
    // Copy only known simulation fields. Level geometry and methods come from the current build.
    for (const k of Object.keys(motionOf(r)) as (keyof Motion)[]) {
      const prior = r[k], value = s.motion[k];
      const valid = typeof prior === 'number' ? typeof value === 'number' && Number.isFinite(value)
        : typeof prior === 'boolean' ? typeof value === 'boolean' : Array.isArray(prior) && Array.isArray(value);
      if (valid) Object.assign(r, { [k]: value });
    }
    r.dead = r.won = false;
    r.got = new Set(s.got);
    r.killed = new Set(s.killed ?? []);
    r.jumpHeld = false;
    writeLocalRun(meta.id, s);
  };

  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a') keys.current.left = v;
      else if (k === 'ArrowRight' || k === 'd') keys.current.right = v;
      else if (k === ' ' || k === 'ArrowUp' || k === 'w') keys.current.jump = v;
      else if (k === 'Shift' || k === 'ArrowDown' || k === 's') keys.current.spin = v;
      else return;
      e.preventDefault();
    };
    const dn = (e: KeyboardEvent) => { set(e, true); if (e.key === 'r' && screenRef.current === 'play') startLevel(liRef.current, false); };
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
  }, [startLevel]);

  useEffect(() => {
    const canvas = canvasRef.current!, wrap = wrapRef.current!;
    const g = canvas.getContext('2d')!;
    let W = 0, H = 0, raf = 0, prev = performance.now(), clock = 0, camX = 0, camY = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = wrap.clientWidth; H = wrap.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(wrap);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(1 / 20, (now - prev) / 1000); prev = now; clock += dt;
      const idx = liRef.current, lv = levelOf(idx);
      let r = run.current;
      if (!r || r.lv !== lv) { r = new Run(lv); run.current = r; }
      if (screenRef.current === 'play' && !r.dead && !r.won) {
        const k = keys.current, ti = touch.current;
        const inp = { dir: k.right ? 1 : k.left ? -1 : ti.dir, jump: k.jump || ti.jump, spin: k.spin || ti.spin };
        const n = Math.max(1, Math.ceil(dt * 240));
        for (let i = 0; i < n; i++) r.step(dt / n, inp);
        for (const e of r.events.splice(0)) {
          if (e === 'loop') say(t('LOOP!', 'לולאה!'));
          else if (e === 'spring') say(t('SPRING!', 'בוינננג!'));
          else if (e === 'cat') say(t('Cat bonked!', 'ביי ביי, חתול!'));
          else if (e === 'hurt') say(t('Bones everywhere!', 'עצמות עפות לכל עבר!'));
          else if (e === 'win') {
            const old = load<Record<string, Best>>(meta.id, 'bests', {}), b = old[lv.id];
            const newBest = !b || r.t < b.time;
            const merged = { ...old, [lv.id]: { time: newBest ? r.t : b.time, bones: Math.max(r.got.size, b?.bones ?? 0) } };
            save(meta.id, 'bests', merged); setBests(merged);
            const next = { mode: 'checkpoint', id: LEVELS[Math.min(idx + 1, LEVELS.length - 1)].id } as const;
            writeLocalRun(meta.id, next);
            setResume(next);
            setResult({ time: r.t, bones: r.got.size, newBest }); screenRef.current = 'won'; setScreen('won');
          }
        }
        lv.checkpoints.forEach((cx, ci) => { if (r!.x > cx && r!.checkpoint < ci) { r!.checkpoint = ci; say(t('Checkpoint!', 'נקודת שמירה!')); } });
      }
      if (r.dead && screenRef.current === 'play' && r.t - r.deadAt >= 0 && (r.deadAt += 0, true)) {
        (r as unknown as { dd: number }).dd = ((r as unknown as { dd?: number }).dd ?? 0) + dt;
        if ((r as unknown as { dd: number }).dd > 0.9) startLevel(idx, true);
      }
      const scale = Math.max(26, Math.min(W / 14, H / 7.5, 52));
      const tx = r.x + Math.max(-1, Math.min(5, r.vx * 0.3)), ty = r.y + 1.2;
      camX += (tx - camX) * Math.min(1, dt * 6); camY += (ty - camY) * Math.min(1, dt * 4);
      if (Math.abs(camX - tx) > 25) camX = tx;
      drawWorld(g, W, H, lv, r, { x: camX, y: camY, scale }, clock);
      if (r.dead) { g.fillStyle = 'rgba(200,40,40,0.25)'; g.fillRect(0, 0, W, H); }
      if (hudRef.current) hudRef.current.textContent = `🦴 ${r.bones}  ·  ${r.got.size}/${lv.bones.length}  ·  ${r.t.toFixed(0)}${t('s', ' שנ׳')}`;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [say, startLevel]);

  const hold = (apply: () => void, release: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); apply(); },
    onPointerUp: release, onPointerCancel: release, onPointerLeave: release,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const btn = 'select-none touch-none rounded-2xl border-[3px] border-[#1f2f46] bg-[#fbf3df]/90 text-[#1f2f46] font-black text-[24px] flex items-center justify-center active:bg-[#ffd23f]';
  const lv = levelOf(li);

  return (
    <LandscapeFrame>
    <div className="absolute inset-0 overflow-hidden bg-[#6ec3ef] select-none" dir="ltr" style={{ fontFamily: 'Rubik, system-ui, sans-serif', touchAction: 'none' }}>
      <div ref={wrapRef} className="absolute inset-0"><canvas ref={canvasRef} className="w-full h-full block" /></div>
      <div dir={isHebrew() ? 'rtl' : 'ltr'} className={`absolute top-2 flex gap-2 items-center ${isHebrew() ? 'right-2' : 'left-2'}`} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <ExitButton onExit={onExit} />
        {screen === 'play' && <button className="font-black text-[12px] px-2 py-1.5 rounded bg-[#fbf3df] border-2 border-[#1f2f46] text-[#1f2f46]" onClick={menu}>{t('LEVELS', 'שלבים')}</button>}
      </div>
      {screen === 'play' && (
        <>
          <div className="absolute inset-x-0 top-2 flex flex-col items-center gap-1 pointer-events-none" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
            <div className="px-3 py-1 rounded-full bg-[#fbf3df]/90 border-2 border-[#1f2f46] text-[#1f2f46] text-[13px] font-bold" dir={isHebrew() ? 'rtl' : 'ltr'}>{li + 1}. {lv.title}</div>
            <div ref={hudRef} dir={isHebrew() ? 'rtl' : 'ltr'} className="px-3 py-1 rounded-full bg-white/80 text-[#1f2f46] text-[13px] font-bold" />
          </div>
          {hintOn && li === 0 && <div className="absolute inset-x-0 bottom-2 flex justify-center pointer-events-none"><div className="mx-auto w-[34%] min-w-[220px] px-3 py-1.5 rounded-xl bg-[#1f2f46]/90 text-white text-[12px] font-bold text-center leading-snug" dir={isHebrew() ? 'rtl' : 'ltr'}>{t('Hold ▶ to run. Roll downhill with SPIN for speed. Hit a loop fast and Rosie goes all the way round. Jump on cats to bonk them.', 'מחזיקים ▶ כדי לרוץ. בירידה עושים גלגול ותופסים מהירות. נכנסים מהר ללולאה ורוזי עושה סיבוב שלם. קופצים על חתולים כדי לסלק אותם.')}</div></div>}
          {toast && <div className="absolute inset-x-0 top-[78px] flex justify-center pointer-events-none"><div dir={isHebrew() ? 'rtl' : 'ltr'} className="px-4 py-2 rounded-xl bg-[#1f2f46] text-white font-bold text-[15px]">{toast}</div></div>}
          <div className="absolute inset-x-0 bottom-0 flex justify-between items-end px-2 pt-3 gap-1" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
            <div className="flex gap-2">
              <div className={`${btn} w-[64px] h-[68px]`} {...hold(() => { touch.current.dir = -1; }, () => { if (touch.current.dir === -1) touch.current.dir = 0; })} aria-label={t('Left', 'שמאלה')}>◀</div>
              <div className={`${btn} w-[64px] h-[68px]`} {...hold(() => { touch.current.dir = 1; }, () => { if (touch.current.dir === 1) touch.current.dir = 0; })} aria-label={t('Right', 'ימינה')}>▶</div>
            </div>
            <div className="flex gap-2">
              <div className={`${btn} w-[70px] h-[68px] text-[13px] bg-[#9be29b]`} {...hold(() => { touch.current.spin = true; }, () => { touch.current.spin = false; })} style={isHebrew() ? { fontSize: 19 } : undefined} aria-label={t('Spin', 'גלגול')}>{t('SPIN', 'גלגול')}</div>
              <div className={`${btn} w-[84px] h-[68px] text-[14px] bg-[#ffd23f]`} {...hold(() => { touch.current.jump = true; }, () => { touch.current.jump = false; })} aria-label={t('Jump', 'קפיצה')}>{t('JUMP', 'קפיצה')}</div>
            </div>
          </div>
        </>
      )}
      {screen === 'menu' && (
        <div dir={isHebrew() ? 'rtl' : 'ltr'} className="absolute inset-0 overflow-y-auto bg-[#1f2f46]/55" onPointerDown={(e) => e.stopPropagation()}>
          <div className="mx-auto max-w-[380px] px-4 pt-14 pb-8">
            <div className="rounded-2xl bg-[#fbf3df] border-[3px] border-[#1f2f46] p-4 text-[#1f2f46]">
              <div className="text-[12px] font-bold tracking-[0.2em] text-[#c0602e]">{t('YAFO · JAFFA', 'יפו')}</div>
              <div className="text-[26px] font-black leading-tight">{meta.title}</div>
              <div className="text-[14px] mt-2 leading-snug">
                {isHebrew() ? (
                  <>
                    דוהרים עם רוזי בחמש שכונות ביפו. אוספים עצמות 🦴, קופצים על חתולים 🐈 ומגיעים לסוף. צוברים מהירות בירידות ונכנסים מהר ללולאות. הקפיצים מעיפים קדימה ולמעלה. נתקלתם בחתול? העצמות מתפזרות, אז אוספים אותן בחזרה. בלי עצמות, חתול אחד מסיים את הריצה.
                    <b> {ARROWS}</b> כדי לרוץ, <b>קפיצה</b> כדי לקפוץ (וגם לסלק חתולים), <b>גלגול</b> כדי להתגלגל. במקלדת: חצים או WASD, רווח, Shift, ו־R כדי להתחיל מחדש.
                  </>
                ) : (
                  <>
                    Race Rosie through five Jaffa neighbourhoods. Grab 🦴 bones, bonk 🐈 cats, and reach the GOAL. Build speed on slopes and hit loops fast. Springs launch you. Take a hit and your bones scatter, so grab them back. With no bones, a cat is the end of the run.
                    <b> ◀ ▶</b> run, <b>JUMP</b> (also a spin attack), <b>SPIN</b> to roll. Keys: arrows or WASD, Space, Shift, R to restart.
                  </>
                )}
              </div>
            </div>
            {resume && (
              <button onClick={continueRun} className="mt-3 w-full rounded-xl bg-[#ffd23f] border-[3px] border-[#1f2f46] px-3 py-3 font-black text-[#1f2f46]">
                {t('CONTINUE', 'ממשיכים')} · {LEVELS.find(l => l.id === resume.id)?.title}
              </button>
            )}
            <div className="mt-3 grid gap-2">
              {LEVELS.map((d, i) => { const b = bests[d.id]; return (
                <button key={d.id} onClick={() => startLevel(i)} className="text-start rounded-xl bg-[#fbf3df] border-[3px] border-[#1f2f46] px-3 py-2 text-[#1f2f46] active:bg-[#ffd23f]">
                  <div className="flex justify-between items-center"><div className="font-black text-[17px]">{i + 1}. {d.title}</div>{b && <div className="text-[13px] font-bold">{medal(b.time, d.par)} {b.time.toFixed(1)}{t('s', ' שנ׳')}</div>}</div>
                  <div className="text-[12.5px] opacity-80">{d.blurb}</div>
                </button>); })}
            </div>
          </div>
        </div>
      )}
      {screen === 'won' && (
        <div dir={isHebrew() ? 'rtl' : 'ltr'} className="absolute inset-0 flex items-center justify-center bg-[#1f2f46]/45 p-4">
          <div className="w-full max-w-[340px] rounded-2xl bg-[#fbf3df] border-[3px] border-[#1f2f46] p-5 text-center text-[#1f2f46]">
            <div className="text-[13px] font-bold tracking-[0.2em] text-[#c0602e]">{t('GOAL!', 'הגענו!')}</div>
            <div className="text-[22px] font-black leading-tight mt-1">{lv.title}</div>
            <div className="text-[34px] mt-2">{medal(result.time, lv.par)}</div>
            <div className="text-[20px] font-black">{result.time.toFixed(1)} {t('s', 'שנ׳')} {result.newBest && <span className="text-[#c0602e]">{t('NEW BEST', 'שיא חדש!')}</span>}</div>
            <div className="text-[13px] mt-1 opacity-80">🦴 {result.bones}/{lv.bones.length} · {t(`par ${lv.par}s`, `זמן יעד: ${lv.par} שנ׳`)}</div>
            <SocialPostButton className="w-full rounded-xl border-[3px] border-[#1f2f46] bg-white font-black py-2 text-[15px] mt-3" />
            <div className="flex gap-2 mt-4">
              <button className="flex-1 rounded-xl border-[3px] border-[#1f2f46] bg-[#9be29b] font-black py-2" onClick={() => startLevel(li)}>{t('AGAIN', 'עוד פעם')}</button>
              {li + 1 < LEVELS.length && <button className="flex-1 rounded-xl border-[3px] border-[#1f2f46] bg-[#ffd23f] font-black py-2" onClick={() => startLevel(li + 1)}>{t('NEXT', 'הלאה')}</button>}
              <button className="flex-1 rounded-xl border-[3px] border-[#1f2f46] bg-white font-black py-2" onClick={menu}>{t('LEVELS', 'שלבים')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
    </LandscapeFrame>
  );
}
