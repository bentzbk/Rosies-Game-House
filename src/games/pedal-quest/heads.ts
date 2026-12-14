/**
 * The bedtime game's real faces (BentziFace, ShaiFace, RosieFace from components/Figures.tsx),
 * rendered to SVG once per animation frame and drawn onto the canvas. Same art, same breathing/ear clock.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BentziFace, ShaiFace, RosieFace, LOOKS } from '../../components/Figures';

export type HeadWho = 'shay' | 'ben' | 'rosie';
const N = 8;
const cache: Partial<Record<HeadWho, HTMLImageElement[]>> = {};

function svgFor(who: HeadWho, i: number): string {
  const breath = Math.sin((i / N) * Math.PI * 2);
  const snore = (breath + 1) / 2;
  const ear = i % 4 === 1 ? 0.8 : 0;
  const face = who === 'ben' ? createElement(BentziFace, { look: LOOKS.boyfriend, snore })
    : who === 'shay' ? createElement(ShaiFace, { look: LOOKS.girlfriend, snore })
    : createElement('g', { transform: 'translate(0 -6) rotate(180)' }, createElement(RosieFace, { ear }));
  const inner = renderToStaticMarkup(createElement('g', { transform: `rotate(${Math.sin(i) * 3}) scale(${1 + breath * 0.02})` }, face));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-46 -52 92 92" width="184" height="184">${inner}</svg>`;
}

export function headFrames(who: HeadWho): HTMLImageElement[] {
  let f = cache[who];
  if (!f) {
    f = [];
    for (let i = 0; i < N; i++) {
      const im = new Image();
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgFor(who, i));
      f.push(im);
    }
    cache[who] = f;
  }
  return f;
}

/** Draw the head centred at (cx, cy) with the given world size (square). */
export function drawHead(g: CanvasRenderingContext2D, who: HeadWho, t: number, cx: number, cy: number, size: number, tilt = 0) {
  const fr = headFrames(who);
  const im = fr[((Math.floor(t * 2) % N) + N) % N];
  if (!im.complete || !im.naturalWidth) return;
  g.save(); g.translate(cx, cy); g.rotate(tilt);
  g.drawImage(im, -size / 2, -size / 2, size, size);
  g.restore();
}