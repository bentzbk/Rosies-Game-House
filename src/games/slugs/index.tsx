import React, { useEffect, useRef } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { t } from '../../shared/kidsMode';
import { Game } from './game';

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';

/** Slugs: a turn-based battle between two to four teams of slugs, with things from the house. */
export default function Slugs({ onExit }: GameProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);

  useEffect(() => {
    if (!document.querySelector(`link[href="${FONT_HREF}"]`)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = FONT_HREF;
      document.head.appendChild(l);
    }
    const el = wrap.current!, cv = canvas.current!;
    const g = new Game(cv);
    game.current = g;
    const fit = () => g.resize(el.clientWidth, el.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    let raf = 0, last = performance.now();
    const loop = (now: number) => { g.frame((now - last) / 1000); last = now; raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    const at = (e: PointerEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e: PointerEvent) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ } g.down(e.pointerId, ...at(e)); };
    const move = (e: PointerEvent) => g.moveTo(e.pointerId, ...at(e));
    const up = (e: PointerEvent) => g.up(e.pointerId, ...at(e));
    const cancel = (e: PointerEvent) => g.up(e.pointerId, ...at(e), true);
    const kd = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return; if (e.repeat ? /^Arrow| /.test(e.key) : g.key(e.key, true)) e.preventDefault(); };
    const ku = (e: KeyboardEvent) => g.key(e.key, false);
    const blur = () => { g.cancelAll(); last = performance.now(); };
    const stop = (e: Event) => e.preventDefault();
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', cancel);
    cv.addEventListener('contextmenu', stop); cv.addEventListener('touchstart', stop, { passive: false });
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur); document.addEventListener('visibilitychange', blur);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); g.dispose(); game.current = null;
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', cancel);
      cv.removeEventListener('contextmenu', stop); cv.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', blur);
    };
  }, []);

  return (
    <div ref={wrap} dir="ltr" className="g-slugs relative w-full h-[100dvh] overflow-hidden bg-[#2b1d16] select-none">
      <canvas
        ref={canvas}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: 'none' }}
        aria-label={t('Slugs: a turn-based battle between teams of slugs. Drag back from your slug to throw.', 'חשופיות: קרב בתורות בין קבוצות של חשופיות. מושכים אחורה מהחשופית כדי לזרוק.')}
      />
      <ExitButton onExit={() => { if (!game.current?.back()) onExit(); }} className="absolute left-2 top-2 z-10" />
    </div>
  );
}
