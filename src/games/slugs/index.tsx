import React, { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { LandscapeFrame } from '../../shared/LandscapeFrame';
import { isKidsMode, t } from '../../shared/kidsMode';
import { SoloPlayGate, type SoloPlayControls } from '../../shared/PlayLimitGate';
import { Game } from './game';
import type { SlugsTable } from './online';

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';

type Props = GameProps & { online?: SlugsTable; onAgain?: () => void };

export default function Slugs(props: Props) {
  if (props.online || isKidsMode()) return <SlugsBoard {...props} />;
  return <SoloPlayGate game="slugs" onExit={props.onExit}>{(solo) => <SlugsBoard {...props} solo={solo} />}</SoloPlayGate>;
}

/**
 * Slugs: a turn-based battle between two to four teams of slugs, with things from the house. Always landscape.
 * With `online` it goes straight into that game against another device; give it a new `key` to open another one.
 */
function SlugsBoard({ onExit, online, onAgain, solo }: Props & { solo?: SoloPlayControls }) {
  const leave = useRef(onExit), again = useRef(onAgain);
  leave.current = onExit; again.current = onAgain;
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [turnHint, setTurnHint] = useState(false);

  useEffect(() => {
    if (!document.querySelector(`link[href="${FONT_HREF}"]`)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = FONT_HREF;
      document.head.appendChild(l);
    }
    const el = wrap.current!, cv = canvas.current!, outer = host.current!;
    const g = new Game(cv, solo);
    game.current = g;
    /** Same rule as LandscapeFrame: a taller-than-wide space gets the game turned a quarter turn. */
    const turned = () => outer.clientHeight > outer.clientWidth;
    const fit = () => { if (el.clientWidth && el.clientHeight) g.resize(el.clientWidth, el.clientHeight, Math.min(2, window.devicePixelRatio || 1)); };
    fit();
    g.onLeave = () => leave.current();
    g.onAgain = () => again.current?.();
    if (online) g.join(online);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    let hint = 0;
    if (turned()) { setTurnHint(true); hint = window.setTimeout(() => setTurnHint(false), 3500); }
    let raf = 0, last = performance.now(), broken = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); // booked first, so one bad frame can't stop the game
      const dt = (now - last) / 1000; last = now;
      try { g.frame(dt); } catch (e) { if (String(e) !== broken) { broken = String(e); console.error('Slugs', e); } }
    };
    raf = requestAnimationFrame(loop);

    // the browser reports touches in screen directions, so undo the quarter turn
    const at = (e: PointerEvent): [number, number] => { const r = cv.getBoundingClientRect(); return turned() ? [e.clientY - r.top, r.right - e.clientX] : [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e: PointerEvent) => { e.preventDefault(); setTurnHint(false); try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ } g.down(e.pointerId, ...at(e)); };
    const move = (e: PointerEvent) => g.moveTo(e.pointerId, ...at(e));
    const up = (e: PointerEvent) => g.up(e.pointerId, ...at(e));
    const cancel = (e: PointerEvent) => g.up(e.pointerId, ...at(e), true);
    const kd = (e: KeyboardEvent) => { if (solo?.blocked() || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return; if (e.repeat ? /^Arrow| /.test(e.key) : g.key(e.key, true)) e.preventDefault(); };
    const ku = (e: KeyboardEvent) => g.key(e.key, false);
    const blur = () => { g.cancelAll(); last = performance.now(); };
    const stop = (e: Event) => e.preventDefault();
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', cancel);
    cv.addEventListener('contextmenu', stop); cv.addEventListener('touchstart', stop, { passive: false });
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur); document.addEventListener('visibilitychange', blur);
    return () => {
      cancelAnimationFrame(raf); window.clearTimeout(hint); ro.disconnect(); g.dispose(); game.current = null;
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', cancel);
      cv.removeEventListener('contextmenu', stop); cv.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', blur);
    };
  }, []);

  return (
    <div ref={host} dir="ltr" className="g-slugs relative w-full h-[100dvh] overflow-hidden bg-[#2b1d16] select-none">
      <LandscapeFrame>
        <div ref={wrap} className="relative w-full h-full" style={{ width: '100%', height: '100%', position: 'relative' }}>
          <canvas
            ref={canvas}
            className="absolute inset-0 w-full h-full"
            style={{ touchAction: 'none' }}
            aria-label={t('Slugs: a turn-based battle between teams of slugs. Drag back from your slug to throw.', 'חשופיות: קרב בתורות בין קבוצות של חשופיות. מושכים אחורה מהחשופית כדי לזרוק.')}
          />
          <ExitButton onExit={() => { if (!game.current?.back()) onExit(); }} className="absolute left-2 top-2 z-10" />
        </div>
      </LandscapeFrame>
      {turnHint && (
        <div className="slugs-turn absolute inset-x-0 bottom-6 z-20 flex justify-center pointer-events-none" dir="auto">
          <span style={{ background: '#fbf6e6', color: '#2b1d16', border: '3px solid #2b1d16', borderRadius: 14, padding: '10px 16px', font: '600 16px Fredoka, Rubik, system-ui, sans-serif' }}>
            {t('Turn your phone sideways', 'מסובבים את הטלפון לרוחב')}
          </span>
        </div>
      )}
    </div>
  );
}
