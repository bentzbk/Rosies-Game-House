/**
 * The leopard-print thong from Tidy the Closet, painted in a 40x40 box.
 * It lives here so the game and the "Post on social media" reveal draw the
 * same garment instead of two look-alikes.
 */
const INK = '#2b2140';
const P = (d: string) => new Path2D(d);

const band = P('M3 10 Q20 15.5 37 10 L37 13.2 Q20 18.8 3 13.2 Z');
const pouch = P('M12.5 13.5 Q20 17 27.5 13.5 Q27.5 23 20 32 Q12.5 23 12.5 13.5Z');

function fillStroke(c: CanvasRenderingContext2D, p: Path2D, fill: string, w = 2) {
  c.fillStyle = fill;
  c.fill(p);
  c.lineWidth = w;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke(p);
}
function line(c: CanvasRenderingContext2D, d: string, color: string, w: number) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.stroke(P(d));
  c.restore();
}

/**
 * A men's leopard-print thong: thin waistband, small pouch, gold trim.
 * `weight` thins the ink lines for a huge drawing; the shape never changes.
 */
export function paintThong(c: CanvasRenderingContext2D, weight = 1): void {
  fillStroke(c, band, '#e0a63a', 1.8 * weight);
  fillStroke(c, pouch, '#e9a640', 2 * weight);
  c.save();
  c.clip(pouch);
  c.fillStyle = '#3a2412';
  for (const [x, y, r] of [[16, 17, 1.6], [21, 19, 1.3], [24.5, 16.5, 1.4], [18, 23.5, 1.5], [22.5, 25, 1.2], [20, 29, 1]] as const) {
    c.beginPath();
    c.ellipse(x, y, r * 1.2, r, 0.4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#a05a1a';
    c.beginPath();
    c.ellipse(x, y, r * 0.5, r * 0.4, 0.4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#3a2412';
  }
  c.restore();
  line(c, 'M13 14 Q20 17.6 27 14', '#ffe08a', 1.2 * weight);
  c.lineWidth = 2 * weight;
  c.strokeStyle = INK;
  c.stroke(pouch);
  // a little gold ring on each hip
  c.strokeStyle = '#ffd34d';
  c.lineWidth = 1.4 * weight;
  for (const x of [7, 33]) {
    c.beginPath();
    c.arc(x, 11.8, 1.6, 0, Math.PI * 2);
    c.stroke();
  }
}
