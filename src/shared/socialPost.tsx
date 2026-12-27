/**
 * "Post on social media": the gag button on a victory screen.
 *
 * Tapping it posts nothing. There is no share sheet, no link and no network
 * call: it opens a giant leopard-print thong from Tidy the Closet with the
 * punch line. Kids mode keeps its own screens, so it gets no button at all.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isKidsMode } from './kidsMode';
import { paintThong } from './thongArt';

const OPEN_EVENT = 'rosies:social-post';

/** Show the reveal. Safe to call from a canvas game's own tap handler. */
export function openSocialPost(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** The button every victory screen carries. */
export function SocialPostButton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  if (isKidsMode()) return null;
  return (
    <button type="button" className={className} style={style} onClick={openSocialPost}>
      Post on social media
    </button>
  );
}

/** Mounted once by the app shell: the giant thong and the punch line, over everything. */
export function SocialPostReveal() {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState(garmentSize);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onResize = () => setSize(garmentSize());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nothing was posted"
      data-testid="social-post-reveal"
      onClick={() => setOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        background: 'rgba(28,18,44,0.82)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        cursor: 'pointer',
      }}
    >
      <style>{CSS}</style>
      <div className="rosies-social-card" style={CARD} data-testid="social-post-card">
        <Thong size={size} />
        <p style={CAPTION}>{"The thong came out of the closet. The post didn't."}</p>
        <div style={NOTE}>Nothing was posted. Tap anywhere to go back.</div>
      </div>
    </div>,
    document.body,
  );
}

/** How big the garment can be drawn without pushing the card off a short screen. */
const garmentSize = () =>
  Math.round(Math.max(150, Math.min(320, window.innerWidth * 0.62, window.innerHeight * 0.5)));

const FONT = '"Fredoka", "Baloo 2", "Trebuchet MS", system-ui, sans-serif';

const CSS = `
@keyframes rosies-social-pop { 0% { transform: scale(.55) rotate(-4deg); opacity: 0 } 65% { transform: scale(1.04) rotate(1deg) } 100% { transform: scale(1) rotate(0); opacity: 1 } }
@media (prefers-reduced-motion: reduce) { .rosies-social-card { animation: none !important } }
`;

const CARD: React.CSSProperties = {
  animation: 'rosies-social-pop .34s ease-out both',
  background: '#fff9ef',
  border: '4px solid #2b2140',
  borderRadius: 22,
  boxShadow: '0 8px 0 #2b2140, 0 24px 60px rgba(0,0,0,.45)',
  padding: '18px 20px 16px',
  maxWidth: 380,
  maxHeight: '94vh',
  overflow: 'auto',
  width: '100%',
  textAlign: 'center',
  fontFamily: FONT,
  color: '#2b2140',
  cursor: 'pointer',
};

const CAPTION: React.CSSProperties = {
  margin: '4px 0 0',
  fontSize: 24,
  lineHeight: 1.15,
  fontWeight: 700,
};

const NOTE: React.CSSProperties = {
  marginTop: 10,
  fontSize: 13,
  fontWeight: 600,
  opacity: 0.6,
};

/** The garment itself, blown up big. */
function Thong({ size }: { size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    const c = cv.getContext('2d');
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size, size);
    c.save();
    c.translate(size / 2, size / 2);
    c.rotate(-0.1);
    c.scale(size / 46, size / 46);
    c.translate(-20, -22);
    paintThong(c, 0.7);
    c.restore();
  }, [size]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ width: '100%', maxWidth: size, aspectRatio: '1 / 1', display: 'block', margin: '0 auto' }}
    />
  );
}
