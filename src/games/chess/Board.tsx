import React, { useEffect, useMemo, useState } from 'react';
import { colorOf, inCheck, legalMoves, type Move, type Pos } from './rules';
import { Piece } from './sprites';
import { isHebrew, t } from '../../shared/kidsMode';

export const CSS = `
.g-chess { background: #1d1a17; color: #f3ead8; font-family: 'Fredoka', 'Rubik', system-ui, sans-serif; }
.g-chess .cx-sq { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; position: relative; line-height: 1; user-select: none; touch-action: manipulation; }
.g-chess .cx-l { background: #e8d4aa; } .g-chess .cx-d { background: #a97a4f; }
.g-chess .cx-last { box-shadow: inset 0 0 0 100px rgba(255, 214, 64, .45); }
.g-chess .cx-sel { box-shadow: inset 0 0 0 100px rgba(80, 170, 255, .55); }
.g-chess .cx-chk { box-shadow: inset 0 0 0 100px rgba(255, 60, 60, .6); }
.g-chess .cx-dot::after { content: ''; position: absolute; width: 28%; height: 28%; border-radius: 50%; background: rgba(20, 140, 70, .85); box-shadow: 0 0 0 2px rgba(255,255,255,.85); z-index: 2; }
.g-chess .cx-cap::after { width: 90%; height: 90%; background: none; border: 4px solid rgba(20, 140, 70, .95); box-shadow: 0 0 0 2px rgba(255,255,255,.85); box-sizing: border-box; border-radius: 50%; }
.g-chess .cx-w { color: #fffdf6; text-shadow: 0 0 2px #000, 0 0 2px #000, 0 1px 1px #000; }
.g-chess .cx-b { color: #1a1410; text-shadow: 0 0 1px #e8d4aa; }
.g-chess button.cx-btn, .g-chess a.cx-btn { font-weight: 600; border-radius: 12px; padding: 10px 18px; background: #f3ead8; color: #2a2118; touch-action: manipulation; }
.g-chess button.cx-btn:disabled { opacity: .5; }
.g-chess .cx-main { background: #ffd966 !important; }
`;

/** A chess board you can tap. White's king is drawn as Bentzi and Black's as Shai, whoever is playing. */
export function Board({ pos, last, flip, canMove, onMove }: { pos: Pos; last: [number, number]; flip: boolean; canMove: boolean; onMove: (m: Move) => void }) {
  const [sel, setSel] = useState(-1);
  const [promo, setPromo] = useState<Move | null>(null);
  useEffect(() => { setSel(-1); setPromo(null); }, [pos.board, pos.turn, canMove]);
  const legal = useMemo(() => (canMove ? legalMoves(pos) : []), [pos, canMove]);
  const tap = (i: number) => {
    if (!canMove || promo) return;
    const m = sel >= 0 ? legal.find((x) => x.from === sel && x.to === i) : undefined;
    if (m) { if (m.promo) setPromo(m); else onMove(m); return; }
    setSel(colorOf(pos.board[i]) === pos.turn && legal.some((x) => x.from === i) ? i : -1);
  };
  const cells = Array.from({ length: 64 }, (_, k) => (flip ? 63 - k : k));
  const chk = inCheck(pos) ? pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1;
  const targets = new Map(legal.filter((m) => m.from === sel).map((m) => [m.to, pos.board[m.to] !== '.' || m.to === pos.ep]));
  return (
    <>
      <div className="grid grid-cols-8 border-4 border-[#5a3c22] rounded-md overflow-hidden" dir="ltr" data-testid="board">
        {cells.map((i) => {
          const ch = pos.board[i];
          const cls = ['cx-sq', (i >> 3) % 2 !== (i & 7) % 2 ? 'cx-d' : 'cx-l'];
          if (last.includes(i)) cls.push('cx-last');
          if (i === sel) cls.push('cx-sel');
          if (i === chk) cls.push('cx-chk');
          if (targets.has(i)) cls.push('cx-dot', targets.get(i) ? 'cx-cap' : '');
          return <div key={i} className={cls.join(' ')} data-sq={i} onClick={() => tap(i)} style={{ fontSize: 'min(10.5vw, 48px)' }}>{ch !== '.' && <Piece ch={ch} who={ch === 'K' ? 'bentzi' : 'shai'} idx={i} />}</div>;
        })}
      </div>
      {promo && (
        <div className="flex justify-center gap-2 mt-3" role="group" aria-label={t('Turn the pawn into', 'הכתרת הרגלי')}>
          {['q', 'r', 'b', 'n'].map((q) => (
            <button key={q} className="cx-btn" style={{ padding: 6 }} onClick={() => onMove({ ...promo, promo: q })} data-promo={q}>
              <span style={{ display: 'inline-block', width: 44, height: 44 }}><Piece ch={pos.turn === 'w' ? q.toUpperCase() : q} who="bentzi" /></span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** The last moves in chess notation, numbered. */
export function MoveList({ moves }: { moves: string[] }) {
  const from = Math.max(0, moves.length - 60);
  return (
    <div className="mt-3 text-xs opacity-70 leading-5" dir={moves.length || !isHebrew() ? 'ltr' : 'rtl'} data-testid="moves">
      {moves.length ? moves.slice(from).map((m, k) => `${((from + k) >> 1) + 1}${(from + k) % 2 ? '…' : '.'} ${m}`).join('  ') : t('No moves yet. White starts.', 'עוד אין מהלכים. הלבן מתחיל.')}
    </div>
  );
}

export function Shell({ title, children, left, right }: { title: string; left: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="g-chess overflow-y-auto" style={{ position: 'fixed', inset: 0 }}>
      <style>{CSS}</style>
      <div className="flex items-center gap-3 p-2">{left}<h1 className="text-lg font-bold">{title}</h1><span className="ms-auto">{right}</span></div>
      {children}
    </div>
  );
}
