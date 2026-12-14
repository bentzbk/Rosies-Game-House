/** Pure chess rules. Board is a 64-char string, index = rank*8+file, rank 0 = black's back row (8th rank). */
export type Color = 'w' | 'b';
export interface Pos { board: string; turn: Color; castle: string; ep: number; half: number }
export interface Move { from: number; to: number; promo?: string }

export const START_BOARD = 'rnbqkbnr' + 'pppppppp' + '.'.repeat(32) + 'PPPPPPPP' + 'RNBQKBNR';
export const startPos = (): Pos => ({ board: START_BOARD, turn: 'w', castle: 'KQkq', ep: -1, half: 0 });

export const colorOf = (c: string): Color | null => (c === '.' ? null : c === c.toUpperCase() ? 'w' : 'b');
const rk = (i: number) => i >> 3;
const fl = (i: number) => i & 7;
const on = (r: number, f: number) => r >= 0 && r < 8 && f >= 0 && f < 8;
const N = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const B = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const R = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** Is square `sq` attacked by color `by`? */
export function attacked(board: string, sq: number, by: Color): boolean {
  const r = rk(sq), f = fl(sq);
  const own = (c: string, t: string) => c === (by === 'w' ? t.toUpperCase() : t);
  const pr = by === 'w' ? r + 1 : r - 1;
  for (const df of [-1, 1]) if (on(pr, f + df) && own(board[pr * 8 + f + df], 'p')) return true;
  for (const [dr, df] of N) if (on(r + dr, f + df) && own(board[(r + dr) * 8 + f + df], 'n')) return true;
  for (const [dr, df] of K) if (on(r + dr, f + df) && own(board[(r + dr) * 8 + f + df], 'k')) return true;
  const ray = (dirs: number[][], a: string, b: string) => {
    for (const [dr, df] of dirs) {
      let rr = r + dr, ff = f + df;
      while (on(rr, ff)) {
        const c = board[rr * 8 + ff];
        if (c !== '.') { if (own(c, a) || own(c, b)) return true; break; }
        rr += dr; ff += df;
      }
    }
    return false;
  };
  return ray(B, 'b', 'q') || ray(R, 'r', 'q');
}

const kingSq = (board: string, c: Color) => board.indexOf(c === 'w' ? 'K' : 'k');
export const inCheck = (p: Pos, c: Color = p.turn) => attacked(p.board, kingSq(p.board, c), c === 'w' ? 'b' : 'w');

function pseudo(p: Pos): Move[] {
  const out: Move[] = [];
  const { board, turn } = p;
  const enemy = turn === 'w' ? 'b' : 'w';
  for (let i = 0; i < 64; i++) {
    const ch = board[i];
    if (colorOf(ch) !== turn) continue;
    const t = ch.toLowerCase(), r = rk(i), f = fl(i);
    const add = (to: number) => out.push({ from: i, to });
    if (t === 'p') {
      const d = turn === 'w' ? -1 : 1, start = turn === 'w' ? 6 : 1, last = turn === 'w' ? 0 : 7;
      const push = (to: number) => {
        if (rk(to) === last) for (const q of 'qrbn') out.push({ from: i, to, promo: q });
        else add(to);
      };
      if (on(r + d, f) && board[(r + d) * 8 + f] === '.') {
        push((r + d) * 8 + f);
        if (r === start && board[(r + 2 * d) * 8 + f] === '.') add((r + 2 * d) * 8 + f);
      }
      for (const df of [-1, 1]) {
        if (!on(r + d, f + df)) continue;
        const to = (r + d) * 8 + f + df;
        if (colorOf(board[to]) === enemy) push(to);
        else if (to === p.ep) add(to);
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, df] of t === 'n' ? N : K) {
        if (!on(r + dr, f + df)) continue;
        const to = (r + dr) * 8 + f + df;
        if (colorOf(board[to]) !== turn) add(to);
      }
      if (t === 'k') {
        const row = turn === 'w' ? 7 : 0, e = row * 8 + 4;
        if (i === e && !attacked(board, e, enemy)) {
          const rights = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
          if (p.castle.includes(rights[0]) && board[e + 1] === '.' && board[e + 2] === '.' && board[e + 3] === rights[0].replace(/./, turn === 'w' ? 'R' : 'r')
            && !attacked(board, e + 1, enemy) && !attacked(board, e + 2, enemy)) add(e + 2);
          if (p.castle.includes(rights[1]) && board[e - 1] === '.' && board[e - 2] === '.' && board[e - 3] === '.' && board[e - 4] === (turn === 'w' ? 'R' : 'r')
            && !attacked(board, e - 1, enemy) && !attacked(board, e - 2, enemy)) add(e - 2);
        }
      }
    } else {
      const dirs = t === 'b' ? B : t === 'r' ? R : [...B, ...R];
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (on(rr, ff)) {
          const to = rr * 8 + ff, c = colorOf(board[to]);
          if (c === turn) break;
          add(to);
          if (c) break;
          rr += dr; ff += df;
        }
      }
    }
  }
  return out;
}

/** Apply a move assumed to be pseudo-legal; returns the next position. */
export function apply(p: Pos, m: Move): Pos {
  const b = p.board.split('');
  const ch = b[m.from], t = ch.toLowerCase();
  let castle = p.castle, ep = -1;
  const captured = b[m.to];
  b[m.to] = m.promo ? (p.turn === 'w' ? m.promo.toUpperCase() : m.promo.toLowerCase()) : ch;
  b[m.from] = '.';
  if (t === 'p') {
    if (m.to === p.ep) b[(p.turn === 'w' ? m.to + 8 : m.to - 8)] = '.';
    if (Math.abs(rk(m.to) - rk(m.from)) === 2) ep = (m.from + m.to) / 2;
  }
  if (t === 'k') {
    if (m.to - m.from === 2) { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = '.'; }
    if (m.from - m.to === 2) { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = '.'; }
    castle = castle.replace(p.turn === 'w' ? /[KQ]/g : /[kq]/g, '');
  }
  const drop = (sq: number, rt: string) => { if (m.from === sq || m.to === sq) castle = castle.replace(rt, ''); };
  drop(63, 'K'); drop(56, 'Q'); drop(7, 'k'); drop(0, 'q');
  return {
    board: b.join(''), turn: p.turn === 'w' ? 'b' : 'w', castle, ep,
    half: t === 'p' || captured !== '.' ? 0 : p.half + 1,
  };
}

export function legalMoves(p: Pos): Move[] {
  return pseudo(p).filter((m) => !attacked(apply(p, m).board, kingSq(apply(p, m).board, p.turn), p.turn === 'w' ? 'b' : 'w'));
}

export type Status = 'play' | 'checkmate' | 'stalemate' | 'draw';
export function status(p: Pos): Status {
  if (legalMoves(p).length === 0) return inCheck(p) ? 'checkmate' : 'stalemate';
  if (p.half >= 100) return 'draw';
  const pcs = p.board.replace(/\./g, '').replace(/[kK]/g, '');
  if (pcs === '' || /^[nNbB]$/.test(pcs)) return 'draw';
  return 'play';
}

const files = 'abcdefgh';
export const sqName = (i: number) => files[fl(i)] + (8 - rk(i));
export function san(p: Pos, m: Move): string {
  const ch = p.board[m.from], t = ch.toLowerCase();
  let s: string;
  if (t === 'k' && Math.abs(m.to - m.from) === 2) s = m.to > m.from ? 'O-O' : 'O-O-O';
  else {
    const cap = p.board[m.to] !== '.' || (t === 'p' && m.to === p.ep);
    s = t === 'p' ? (cap ? files[fl(m.from)] + 'x' : '') : t.toUpperCase() + (cap ? 'x' : '');
    s += sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
  }
  const n = apply(p, m), st = status(n);
  return s + (st === 'checkmate' ? '#' : inCheck(n) ? '+' : '');
}