import React, { useEffect, useRef, useState } from 'react';

/**
 * Lays a game out as landscape. On a landscape screen it just fills the space. On a portrait phone it turns the
 * game a quarter turn so the player holds the phone sideways (or leaves it upright and tilts their head).
 * Pointer events follow the transform, so touch controls keep working.
 */
export function LandscapeFrame({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const read = () => setBox({ w: host.clientWidth || window.innerWidth, h: host.clientHeight || window.innerHeight });
    read();
    const ro = new ResizeObserver(read); ro.observe(host);
    window.addEventListener('resize', read);
    return () => { ro.disconnect(); window.removeEventListener('resize', read); };
  }, []);
  const portrait = box.h > box.w;
  const style: React.CSSProperties = portrait
    ? { position: 'absolute', left: box.w, top: 0, width: box.h, height: box.w, transformOrigin: '0 0', transform: 'rotate(90deg)' }
    : { position: 'absolute', inset: 0 };
  return <div ref={ref} style={style}>{children}</div>;
}