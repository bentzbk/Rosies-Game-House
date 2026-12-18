import React, { useEffect, useRef } from 'react';
import type { Dir } from '../../map/layout';
import { t } from '../../shared/kidsMode';

export interface Spot { x: number; y: number }
const R = 30; // how far the knob travels
const FAR = 40; // how far the thumb may lean before the middle follows it

/**
 * A four-way joystick: touch it and lean. It goes up, down, left or right, never diagonally; `side` is the second
 * way the thumb leans, for when the first is blocked. Pressing on an arrow works at once, and the middle follows a
 * thumb that drifts. It draws itself without React, so it keeps up with the finger.
 */
export function Stick({ onDir, dim }: { onDir: (d: Dir | null, side: Dir | null) => void; dim?: boolean }) {
  const box = useRef<HTMLDivElement>(null), knob = useRef<SVGGElement>(null), arrows = useRef<Partial<Record<Dir, SVGPathElement | null>>>({});
  const mid = useRef<{ id: number; x: number; y: number } | null>(null);
  const cur = useRef<Dir | null>(null), side = useRef<Dir | null>(null), tell = useRef(onDir);
  useEffect(() => { tell.current = onDir; });
  const set = (d: Dir | null, b: Dir | null) => {
    if (d === cur.current && b === side.current) return;
    for (const k of ['up', 'down', 'left', 'right'] as const) arrows.current[k]?.setAttribute('fill', k === d ? '#e3a83c' : '#fbf3df');
    cur.current = d;
    side.current = b;
    tell.current(d, b);
  };
  const show = (x: number, y: number) => knob.current?.setAttribute('transform', `translate(${x} ${y})`);
  const end = (e: React.PointerEvent) => {
    if (mid.current?.id !== e.pointerId) return;
    mid.current = null;
    show(0, 0);
    set(null, null);
  };
  useEffect(() => () => { if (mid.current) tell.current(null, null); }, []);
  const lean = (e: React.PointerEvent) => {
    const m = mid.current;
    if (!m || m.id !== e.pointerId) return;
    let x = e.clientX - m.x, y = e.clientY - m.y;
    const l = Math.hypot(x, y);
    if (l > FAR) { // follow the thumb, so turning back is always a short move
      m.x = e.clientX - (x / l) * FAR;
      m.y = e.clientY - (y / l) * FAR;
      x = (x / l) * FAR;
      y = (y / l) * FAR;
    }
    const k = Math.min(1, R / Math.max(1, l));
    show(x * k, y * k);
    if (l < (cur.current ? 7 : 11)) { set(null, null); return; }
    const ax = Math.abs(x), ay = Math.abs(y), across = cur.current === 'left' || cur.current === 'right', down = cur.current === 'up' || cur.current === 'down';
    // keep going the same way unless the thumb clearly means to turn
    const horiz = across ? ax * 1.2 > ay : down ? ax > ay * 1.2 : ax > ay;
    const h: Dir = x > 0 ? 'right' : 'left', v: Dir = y > 0 ? 'down' : 'up';
    set(horiz ? h : v, Math.min(ax, ay) > Math.max(ax, ay) * 0.4 ? (horiz ? v : h) : null);
  };
  const arrow = (d: Dir, rot: number) => <path ref={(p) => { arrows.current[d] = p; }} d="M60 9 l10 12 h-20 z" transform={`rotate(${rot} 60 60)`} fill="#fbf3df" opacity="0.9" />;
  return (
    <div
      ref={box}
      role="group"
      aria-label={t('Joystick', 'ג׳ויסטיק')}
      className="touch-none rounded-full p-[16px]"
      style={{ opacity: dim ? 0.45 : 0.9 }}
      onPointerDown={(e) => {
        if (mid.current) return;
        e.preventDefault();
        const b = box.current!.getBoundingClientRect();
        mid.current = { id: e.pointerId, x: b.left + b.width / 2, y: b.top + b.height / 2 };
        e.currentTarget.setPointerCapture?.(e.pointerId);
        lean(e);
      }}
      onPointerMove={lean}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <svg viewBox="0 0 120 120" className="pointer-events-none block h-[106px] w-[106px]">
        <circle cx="60" cy="60" r="57" fill="rgba(28,26,48,.42)" stroke="rgba(251,243,223,.8)" strokeWidth="3" />
        {arrow('up', 0)}
        {arrow('right', 90)}
        {arrow('down', 180)}
        {arrow('left', 270)}
        <g ref={knob}>
          <circle cx="60" cy="62" r="25" fill="#1c1a30" />
          <circle cx="60" cy="59" r="25" fill="#c0386a" stroke="#1c1a30" strokeWidth="3" />
          <circle cx="54" cy="52" r="8" fill="rgba(255,255,255,.35)" />
        </g>
      </svg>
    </div>
  );
}

/** Something on the screen that can be dragged to wherever is comfortable while `moving` is on. `at` is its middle, 0..1 of the screen. */
export function Movable({ at, moving, onMove, children }: { at: Spot; moving: boolean; onMove: (p: Spot) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  return (
    <div
      ref={ref}
      className={`pointer-events-auto absolute touch-none ${moving ? 'z-30 rounded-2xl outline-dashed outline-[3px] outline-offset-2 outline-[#f0bd4f]' : ''}`}
      style={{ left: `clamp(38px, ${at.x * 100}%, calc(100% - 38px))`, top: `clamp(130px, ${at.y * 100}%, calc(100% - 52px))`, transform: 'translate(-50%, -50%)' }}
      onPointerDown={(e) => {
        if (!moving) return;
        const b = ref.current!.getBoundingClientRect();
        grab.current = { dx: e.clientX - (b.left + b.width / 2), dy: e.clientY - (b.top + b.height / 2) };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!moving || !grab.current) return;
        const p = ref.current!.parentElement!.getBoundingClientRect(), b = ref.current!.getBoundingClientRect();
        const in01 = (v: number, half: number, size: number) => Math.max(half / size, Math.min(1 - half / size, v / size));
        onMove({ x: in01(e.clientX - grab.current.dx - p.left, b.width / 2, p.width), y: in01(e.clientY - grab.current.dy - p.top, b.height / 2, p.height) });
      }}
      onPointerUp={() => { grab.current = null; }}
      onPointerCancel={() => { grab.current = null; }}
    >
      <div style={{ pointerEvents: moving ? 'none' : 'auto' }}>{children}</div>
    </div>
  );
}