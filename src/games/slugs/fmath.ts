/**
 * The rules' own sine, cosine and friends. Browsers are free to round Math.sin and the like differently, and one
 * last digit is enough for two phones to end up in two different fights. Plain arithmetic and Math.sqrt are exact
 * everywhere, so these are too. Good to about 1e-11, far finer than anything the game can show.
 */
const HALF = Math.PI / 2;

const sinP = (x: number) => { const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156 * (1 - q / 210))))))); };
const cosP = (x: number) => { const q = x * x; return 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56 * (1 - q / 90 * (1 - q / 132 * (1 - q / 182 * (1 - q / 240))))))); };

export function sin(x: number): number {
  const k = Math.round(x / HALF), r = x - k * HALF;
  switch (((k % 4) + 4) % 4) { case 0: return sinP(r); case 1: return cosP(r); case 2: return -sinP(r); default: return -cosP(r); }
}
export const cos = (x: number) => sin(x + HALF);

/** 0 <= x <= 1 */
function atan01(x: number): number {
  // two half-angle steps bring it under 0.2, where the series is short
  let v = x / (1 + Math.sqrt(1 + x * x));
  v = v / (1 + Math.sqrt(1 + v * v));
  const q = v * v;
  let s = 0;
  for (let n = 17; n >= 1; n -= 2) s = 1 / n - q * s;
  return 4 * v * s;
}
export function atan2(y: number, x: number): number {
  const ax = Math.abs(x), ay = Math.abs(y);
  if (ax === 0 && ay === 0) return 0;
  let a = ay <= ax ? atan01(ay / ax) : HALF - atan01(ax / ay);
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}
export const hypot = (x: number, y: number) => Math.sqrt(x * x + y * y);
