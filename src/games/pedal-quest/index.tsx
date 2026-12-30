import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { REAL_PER_GAME } from './levels';
import { ExitButton } from '../../shared/ExitButton';
import { LandscapeFrame } from '../../shared/LandscapeFrame';
import { SocialPostButton } from '../../shared/socialPost';
import { isHebrew, t } from '../../shared/kidsMode';
import { load, save } from '../../shared/storage';
import { meta } from './meta';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { LEVELS, buildLevel, type Level } from './levels';
import { Ride } from './sim';
import { drawWorld } from './draw';

type Screen = 'menu' | 'play' | 'won';
interface Best { time: number; eggs: number }

const LEVEL_CACHE = new Map<string, Level>();
const levelOf = (i: number) => {
  const d = LEVELS[i];
  let l = LEVEL_CACHE.get(d.id);
  if (!l) { l = buildLevel(d); LEVEL_CACHE.set(d.id, l); }
  return l;
};
const medal = (s: number, par: number) => (s <= par * 1.15 ? '🥇' : s <= par * 1.6 ? '🥈' : '🥉');
/** A run of arrows inside a Hebrew sentence keeps its order, left before right. */
const LEAN = '\u2066↺\u00a0↻\u2069';

const motionOf = (r: Ride) => { const { lv, events, got, ...motion } = r; return motion; };
type Motion = ReturnType<typeof motionOf>;
type Save = { id: string } & ({ mode: 'checkpoint' } | { mode: 'play'; motion: Motion; got: number[]; eggs: { benSeen: boolean; rosieSeen: boolean } });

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
  const [result, setResult] = useState({ time: 0, newBest: false, eggs: 0 });
  const [toast, setToast] = useState('');
  const [hintOn, setHintOn] = useState(false);
  const run = useRef<Ride | null>(null);
  const keys = useRef({ up: false, down: false, left: false, right: false, jump: false });
  const touchIn = useRef({ gas: 0, lean: 0, jump: false });
  const eggs = useRef({ ben: false, rosie: false, benSeen: false, rosieSeen: false });
  const flash = useRef(0);
  const toastTimer = useRef(0);

  const say = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 1800);
  }, []);

  const startLevel = useCallback((i: number, fromCheckpoint = false) => {
    const lv = levelOf(i);
    const prev = run.current;
    if (fromCheckpoint && prev && prev.lv === lv && prev.checkpoint > 0) {
      run.current = new Ride(lv, lv.checkpoints[prev.checkpoint - 1], prev.got);
      run.current.checkpoint = prev.checkpoint;
    } else {
      run.current = new Ride(lv);
      eggs.current = { ben: false, rosie: false, benSeen: false, rosieSeen: false };
    }
    liRef.current = i; setLi(i); setHintOn(true); window.setTimeout(() => setHintOn(false), 14000);
    screenRef.current = 'play'; setScreen('play');
    writeLocalRun(meta.id, { mode: 'checkpoint', id: lv.id } satisfies Save);
  }, []);

  const flushRun = useCallback(() => {
    let r = run.current;
    if (screenRef.current !== 'play' || !r || r.won) return;
      if (r.dead) {
        const dead = r;
        r = dead.checkpoint > 0 ? new Ride(dead.lv, dead.lv.checkpoints[dead.checkpoint - 1], dead.got) : new Ride(dead.lv);
        r.checkpoint = dead.checkpoint;
      }
    writeLocalRun(meta.id, { mode: 'play', id: r.lv.id, motion: motionOf(r), got: [...r.got], eggs: { benSeen: eggs.current.benSeen, rosieSeen: eggs.current.rosieSeen } } satisfies Save);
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
    eggs.current = { ben: false, rosie: false, benSeen: s.eggs?.benSeen === true, rosieSeen: s.eggs?.rosieSeen === true };
    writeLocalRun(meta.id, s);
  };

  // keyboard
  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      const k = e.key;
      if (k === ' ') keys.current.jump = v;
      else if (k === 'ArrowUp' || k === 'w') keys.current.up = v;
      else if (k === 'ArrowDown' || k === 's') keys.current.down = v;
      else if (k === 'ArrowLeft' || k === 'a') keys.current.left = v;
      else if (k === 'ArrowRight' || k === 'd') keys.current.right = v;
      else return;
      e.preventDefault();
    };
    const dn = (e: KeyboardEvent) => {
      set(e, true);
      if (e.key === 'r' && screenRef.current === 'play') startLevel(liRef.current, false);
    };
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
  }, [startLevel]);

  // main loop
  useEffect(() => {
    const canvas = canvasRef.current!, wrap = wrapRef.current!;
    const g = canvas.getContext('2d')!;
    let W = 0, H = 0, raf = 0, prev = performance.now(), clock = 0, camX = 0, camY = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = wrap.clientWidth; H = wrap.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(wrap);
    let deadT = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(1 / 20, (now - prev) / 1000);
      prev = now; clock += dt;
      const lvIdx = liRef.current;
      const lv = levelOf(lvIdx);
      let r = run.current;
      if (!r || r.lv !== lv) { r = new Ride(lv); run.current = r; }
      const playing = screenRef.current === 'play';
      if (playing && !r.dead && !r.won) {
        const k = keys.current, ti = touchIn.current;
        const gas = k.up ? 1 : k.down ? -1 : ti.gas;
        const lean = k.right ? 1 : k.left ? -1 : ti.lean;
        const n = Math.max(1, Math.ceil(dt * 240));
        for (let i = 0; i < n; i++) r.step(dt / n, { gas, lean, jump: k.jump || ti.jump });
        for (const e of r.events.splice(0)) {
          if (e === 'checkpoint') say(t('Checkpoint!', 'נקודת שמירה!'));
          else if (e === 'star') flash.current = 0.25;
          else if (e === 'flip') { flash.current = 0.6; say(t(`FLIP x${r.flips}!  Land it for a speed boost`, `סלטה מספר ${r.flips}! נוחתים טוב ומקבלים טורבו`)); }
          else if (e === 'boost') { flash.current = 0.4; say(t('BOOST! Nice landing', 'טורבו! איזו נחיתה')); }
          else if (e === 'crash') deadT = 0;
          else if (e === 'win') {
            const time = r.t;
            const eg = (eggs.current.benSeen ? 1 : 0) + (eggs.current.rosieSeen ? 1 : 0);
            const old = load<Record<string, Best>>(meta.id, 'bests', {});
            const b = old[lv.id];
            const newBest = !b || time < b.time;
            const merged = { ...old, [lv.id]: { time: newBest ? time : b.time, eggs: Math.max(eg, b?.eggs ?? 0) } };
            save(meta.id, 'bests', merged); setBests(merged);
            setResult({ time, newBest, eggs: eg });
            const next = { mode: 'checkpoint', id: LEVELS[Math.min(lvIdx + 1, LEVELS.length - 1)].id } as const;
            writeLocalRun(meta.id, next);
            setResume(next);
            screenRef.current = 'won'; setScreen('won');
          }
        }
        // easter eggs
        const bx = lv.ben * lv.length, rx = lv.rosie * lv.length;
        if (Math.abs(r.x - bx) < 4) { eggs.current.ben = true; eggs.current.benSeen = true; } else eggs.current.ben = false;
        if (Math.abs(r.x - rx) < 4) { eggs.current.rosie = true; eggs.current.rosieSeen = true; } else eggs.current.rosie = false;
      }
      if (r.dead && playing) {
        deadT += dt;
        if (deadT > 0.9) startLevel(lvIdx, true);
      }
      // camera: look ahead of the bike
      const scale = Math.max(26, Math.min(W / 11, H / 6.2));
      const tx = r.x + Math.max(-2, Math.min(6, r.vx * 0.35)), ty = r.y - 1.5;
      camX += (tx - camX) * Math.min(1, dt * 5);
      camY += (ty - camY) * Math.min(1, dt * 3);
      if (Math.abs(camX - tx) > 30) camX = tx;
      drawWorld(g, W, H, lv, r, { x: camX, y: camY, scale }, clock, eggs.current);
      if (flash.current > 0) { flash.current -= dt; g.fillStyle = `rgba(255,230,120,${flash.current})`; g.fillRect(0, 0, W, H); }
      if (r.dead) { g.fillStyle = 'rgba(200,40,40,0.25)'; g.fillRect(0, 0, W, H); }
      if (hudRef.current) {
        const km = (Math.max(0, lv.length - r.x) * REAL_PER_GAME / 1000).toFixed(2), sec = r.t.toFixed(0);
        hudRef.current.textContent = `🌈 ${r.got.size}/${lv.stars.length}  ·  🔄 ${r.flips}  ·  ${t(`${sec}s`, `${sec} שנ׳`)}  ·  ${t(`${km} km to go`, `עוד ${km} ק״מ`)}`;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [say, startLevel]);

  const hold = (apply: () => void, release: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); apply(); },
    onPointerUp: release, onPointerCancel: release, onPointerLeave: release,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const btn = 'select-none touch-none rounded-2xl border-[3px] border-[#1f2f46] bg-[#fbf3df]/90 text-[#1f2f46] font-black text-[22px] flex items-center justify-center active:bg-[#ffd23f]';
  const lv = levelOf(li);

  return (
    <LandscapeFrame>
    <div className="absolute inset-0 overflow-hidden bg-[#9fd3f0] select-none" dir="ltr" style={{ fontFamily: 'Rubik, system-ui, sans-serif', touchAction: 'none' }}>
      <div ref={wrapRef} className="absolute inset-0"><canvas ref={canvasRef} className="w-full h-full block" /></div>
      <div dir={isHebrew() ? 'rtl' : 'ltr'} className={`absolute top-2 flex gap-2 items-center ${isHebrew() ? 'right-2' : 'left-2'}`} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <ExitButton onExit={onExit} />
        {screen === 'play' && <button className="font-black text-[12px] px-2 py-1.5 rounded bg-[#fbf3df] border-2 border-[#1f2f46] text-[#1f2f46]" onClick={menu}>{t('LEVELS', 'שלבים')}</button>}
      </div>
      {screen === 'play' && (
        <>
          <div className="absolute inset-x-0 top-2 flex justify-center pointer-events-none" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
            <div className="px-3 py-1 rounded-full bg-[#fbf3df]/90 border-2 border-[#1f2f46] text-[#1f2f46] text-[13px] font-bold">
              <span dir={isHebrew() ? 'rtl' : 'ltr'}>{t('To:', 'בדרך אל:')} {lv.dest}</span>
            </div>
          </div>
          <div className="absolute inset-x-0 top-[42px] flex justify-center pointer-events-none"><div ref={hudRef} dir={isHebrew() ? 'rtl' : 'ltr'} className="px-3 py-1 rounded-full bg-white/80 text-[#1f2f46] text-[13px] font-bold" /></div>
          {screen === 'play' && li === 0 && hintOn && <div className="absolute left-[132px] bottom-2 pointer-events-none"><div className="w-[min(330px,calc(100vw-132px-300px))] min-w-[170px] px-3 py-1.5 rounded-xl bg-[#1f2f46]/90 text-white text-[12px] font-bold text-center leading-snug" dir={isHebrew() ? 'rtl' : 'ltr'}>{t('Hit a ramp at speed, tap JUMP, then ↺ ↻ to flip in the air. Grab the 🌈 up high! Land flips for a speed boost.', `עולים על רמפה במהירות, לוחצים קפיצה, ואז ${LEAN} לסלטה באוויר. תופסים את הקשתות 🌈 למעלה! מי שנוחת אחרי סלטה מקבל טורבו.`)}</div></div>}
          {toast && <div className="absolute inset-x-0 top-[80px] flex justify-center pointer-events-none"><div dir={isHebrew() ? 'rtl' : 'ltr'} className="px-4 py-2 rounded-xl bg-[#1f2f46] text-white font-bold text-[15px]">{toast}</div></div>}
          <div className="absolute inset-x-0 bottom-0 flex justify-between items-end px-2 pt-3 gap-1" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
            <div className="flex gap-2">
              <div className={`${btn} w-[52px] h-[64px]`} {...hold(() => { touchIn.current.lean = -1; }, () => { touchIn.current.lean = 0; })} aria-label={t('Lean back', 'להישען אחורה')}>↺</div>
              <div className={`${btn} w-[52px] h-[64px]`} {...hold(() => { touchIn.current.lean = 1; }, () => { touchIn.current.lean = 0; })} aria-label={t('Lean forward', 'להישען קדימה')}>↻</div>
            </div>
            <div className="flex gap-2">
              <div className={`${btn} w-[88px] h-[64px] text-[14px] bg-[#ffd23f]`} {...hold(() => { touchIn.current.jump = true; }, () => { touchIn.current.jump = false; })} aria-label={t('Jump', 'קפיצה')}>{t('JUMP', 'קפיצה')}</div>
              <div className={`${btn} w-[88px] h-[64px] text-[14px]`} {...hold(() => { touchIn.current.gas = -1; }, () => { touchIn.current.gas = 0; })} aria-label={t('Brake', 'בלם')}>{t('BRAKE', 'בלם')}</div>
              <div className={`${btn} w-[104px] h-[64px] text-[16px] bg-[#9be29b]`} {...hold(() => { touchIn.current.gas = 1; }, () => { touchIn.current.gas = 0; })} aria-label={t('Pedal', 'דיווש')}>{t('PEDAL', 'דיווש')}</div>
            </div>
          </div>
        </>
      )}
      {screen === 'menu' && (
        <div dir={isHebrew() ? 'rtl' : 'ltr'} className="absolute inset-0 overflow-y-auto bg-[#1f2f46]/55" onPointerDown={(e) => e.stopPropagation()}>
          <div className="mx-auto max-w-[380px] px-4 pt-14 pb-8">
            <div className="rounded-2xl bg-[#fbf3df] border-[3px] border-[#1f2f46] p-4 text-[#1f2f46]">
              <div className="text-[12px] font-bold tracking-[0.2em] text-[#c0602e]">{t('YAFO · TEL AVIV', 'יפו · תל אביב')}</div>
              <div className="text-[26px] font-black leading-tight">{meta.title}</div>
              <div className="text-[14px] mt-2 leading-snug">
                {isHebrew() ? (
                  <>
                    עוזרים לשי להגיע לכל יעד. אוספים קשתות 🌈 בדרך ועוברים בשער. ורק לא לנחות על הראש!
                    <b> דיווש</b> כדי לנסוע, <b>בלם</b> כדי להאט או לחזור אחורה, <b>קפיצה</b> כדי לקפוץ או להמריא מרמפה (או מקש הרווח במקלדת), <b>{LEAN}</b> כדי להישען אחורה או קדימה, גם באוויר. במקלדת: חצים או WASD, ו־R כדי להתחיל מחדש.
                  </>
                ) : (
                  <>
                    Get Shay to each destination. Collect every 🌈 you can, then ride through the gate. Keep his head off the ground!
                    <b> PEDAL</b> to go, <b>BRAKE</b> to slow or back up, <b>JUMP</b> to hop or launch off ramps (Space on a keyboard), <b>↺ ↻</b> to lean back or forward (in the air too). Keys: arrows or WASD, R to restart.
                  </>
                )}
              </div>
              <div className="text-[13px] mt-2 opacity-80">{t('Somewhere along the way you might spot Ben and Rosie.', 'איפשהו בדרך אפשר לפגוש את בן ורוזי.')}</div>
            </div>
            {resume && (
              <button onClick={continueRun} className="mt-3 w-full rounded-xl bg-[#ffd23f] border-[3px] border-[#1f2f46] px-3 py-3 font-black text-[#1f2f46]">
                {t('CONTINUE', 'ממשיכים')} · {LEVELS.find(l => l.id === resume.id)?.title}
              </button>
            )}
            <div className="mt-3 grid gap-2">
              {LEVELS.map((d, i) => {
                const b = bests[d.id];
                return (
                  <button key={d.id} onClick={() => startLevel(i)} className="text-start rounded-xl bg-[#fbf3df] border-[3px] border-[#1f2f46] px-3 py-2 text-[#1f2f46] active:bg-[#ffd23f]">
                    <div className="flex justify-between items-center">
                      <div className="font-black text-[17px]">{i + 1}. {d.title}</div>
                      <div className="text-[13px] font-bold">{b ? `${medal(b.time, d.par)} ${b.time.toFixed(1)}${t('s', ' שנ׳')}` : `${(d.realM / 1000).toFixed(1)} ${t('km', 'ק״מ')}`}</div>
                    </div>
                    <div className="text-[12.5px] opacity-80">{d.route}</div>
                    {b && b.eggs > 0 && <div className="text-[12px] font-bold">{b.eggs >= 2 ? t('🐶 Ben and Rosie spotted', '🐶 פגשנו את בן ואת רוזי') : t('🐶 spotted one friend', '🐶 פגשנו חבר אחד')}</div>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {screen === 'won' && (
        <div dir={isHebrew() ? 'rtl' : 'ltr'} className="absolute inset-0 flex items-center justify-center bg-[#1f2f46]/45 p-4">
          <div className="w-full max-w-[340px] rounded-2xl bg-[#fbf3df] border-[3px] border-[#1f2f46] p-5 text-center text-[#1f2f46]">
            <div className="text-[13px] font-bold tracking-[0.2em] text-[#c0602e]">{t('ARRIVED', 'הגענו!')}</div>
            <div className="text-[24px] font-black leading-tight mt-1">{lv.dest}</div>
            <div className="text-[34px] mt-2">{medal(result.time, lv.par)}</div>
            <div className="text-[20px] font-black">{result.time.toFixed(1)} {t('s', 'שנ׳')} {result.newBest && <span className="text-[#c0602e]">{t('NEW BEST', 'שיא חדש!')}</span>}</div>
            <div className="text-[13px] mt-1 opacity-80">{t(`Par ${lv.par}s`, `זמן יעד: ${lv.par} שנ׳`)} {result.eggs > 0 ? ` · ${t(`${result.eggs} friend${result.eggs > 1 ? 's' : ''} spotted`, result.eggs > 1 ? 'פגשנו את בן ואת רוזי' : 'פגשנו חבר אחד')} 🐶` : ''}</div>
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
