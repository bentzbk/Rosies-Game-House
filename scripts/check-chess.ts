import { startPos, legalMoves, apply, status, inCheck, type Pos, type Move } from '../src/games/chess/rules';

let fails = 0;
const bad = (m: string) => { console.error('FAIL', m); fails++; };
const sq = (s: string) => (8 - Number(s[1])) * 8 + 'abcdefgh'.indexOf(s[0]);
const mv = (p: Pos, s: string, promo?: string): Pos => {
  const m = legalMoves(p).find((x) => x.from === sq(s.slice(0, 2)) && x.to === sq(s.slice(2, 4)) && x.promo === promo);
  if (!m) { bad('illegal ' + s); return p; }
  return apply(p, m);
};
const perft = (p: Pos, d: number): number => d === 0 ? 1 : legalMoves(p).reduce((n, m) => n + perft(apply(p, m), d - 1), 0);
const from = (board: string, turn: 'w' | 'b', castle = '', ep = -1): Pos => ({ board: board.replace(/\//g, ''), turn, castle, ep, half: 0 });

if (perft(startPos(), 3) !== 8902) bad('perft3 start ' + perft(startPos(), 3));
// kiwipete: castling, pins, ep
const kiwi = from('r...k..r/p.ppqpb./bn..pnp./...PN.../.p..P.../..N..Q.p/PPPBBPPP/R...K..R', 'w', 'KQkq');
if (perft(kiwi, 2) !== 2039) bad('kiwipete perft2 ' + perft(kiwi, 2));
// fool's mate
let p = startPos();
for (const s of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) p = mv(p, s);
if (status(p) !== 'checkmate' || !inCheck(p)) bad('fools mate');
// stalemate
if (status(from('k......./......../.Q....../......../......../......../......../.......K', 'b')) !== 'stalemate') bad('stalemate');
// en passant
p = startPos();
for (const s of ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']) p = mv(p, s);
if (p.board[sq('d5')] !== '.') bad('en passant capture');
// promotion
p = from('....k.../P......./......../......../......../......../......../....K...', 'w');
p = mv(p, 'a7a8', 'q');
if (p.board[0] !== 'Q') bad('promotion');
// castling
p = from('....k.../......../......../......../......../......../......../R...K..R', 'w', 'KQ');
if (mv(p, 'e1g1').board[sq('f1')] !== 'R') bad('castle K');
if (mv(p, 'e1c1').board[sq('d1')] !== 'R') bad('castle Q');
// cannot castle through check
p = from('....kr../......../......../......../......../......../......../R...K..R', 'w', 'KQ');
if (legalMoves(p).some((m: Move) => m.to === sq('g1') && m.from === sq('e1'))) bad('castled through check');
if (fails) process.exit(1);
console.log('chess rules ok');