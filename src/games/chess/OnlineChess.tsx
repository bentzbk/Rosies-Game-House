import React, { useEffect, useState } from 'react';
import { ExitButton } from '../../shared/ExitButton';
import { linkTo } from '../../online/api';
import { other, type Result, type SeatNo } from '../../online/protocol';
import type { TableHandle } from '../../online/table';
import { Ending, Waiting } from '../../online/Waiting';
import { Board, MoveList, Shell } from './Board';
import { apply, inCheck, type Move, type Pos } from './rules';

const ends = (r: Result, seat: SeatNo, them: string) => {
  const won = r.winner === seat;
  switch (r.how) {
    case 'checkmate': return won ? 'Checkmate. You win!' : `Checkmate. ${them} wins.`;
    case 'resigned': return won ? `${them} resigned. You win!` : `You resigned. ${them} wins.`;
    case 'time': return won ? `${them} ran out of time. You win!` : `You ran out of time. ${them} wins.`;
    case 'stalemate': return 'Stalemate. A draw.';
    case 'agreed': return 'You agreed on a draw.';
    default: return r.winner === -1 ? 'A draw.' : won ? 'You win!' : `${them} wins.`;
  }
};
const mmss = (ms: number) => { const s = Math.max(0, ms) / 1000; return s < 20 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

/** Chess against someone on another device. The server checks every move; this shows the game and asks. */
export default function OnlineChess({ h, onExit }: { h: TableHandle; onExit: () => void }) {
  const t = h.table!, c = t.chess!, seat = h.seat, them = t.seats[other(seat)] ?? 'your friend';
  const over = t.phase === 'over', on = t.phase === 'play', mine = on && t.toMove === seat;
  // live, and they haven't been here together yet: moves are fine, but no clock runs
  const early = on && t.live && t.met === false;
  // my own move shows at once and is replaced by the server's word a moment later
  const [ahead, setAhead] = useState<{ n: number; pos: Pos; m: Move } | null>(null);
  useEffect(() => { setAhead(null); }, [t.turn, h.note, over]);
  const shown = ahead && ahead.n === t.turn && !over ? ahead : null;
  const [flip, setFlip] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => { setSure(false); }, [t.turn, over]);

  const [, tick] = useState(0);
  const ticking = !!t.clock?.running;
  useEffect(() => { if (!ticking) return; const x = window.setInterval(() => tick((n) => n + 1), 200); return () => window.clearInterval(x); }, [ticking]);
  const left = (s: SeatNo) => t.clock!.left[s] - (ticking && t.toMove === s && !shown ? performance.now() - h.at : 0);

  useEffect(() => { const old = document.title; if (mine) document.title = `Your move · ${old}`; return () => { document.title = old; }; }, [mine]);
  // straight on to the rematch for whoever is still looking at the finished board when it's their own tap
  const [asked, setAsked] = useState(false);
  useEffect(() => { if (asked && t.rematch) window.location.hash = `#/t/${t.rematch}`; }, [asked, t.rematch]);

  const move = (m: Move) => { setAhead({ n: t.turn, pos: apply(c.pos, m), m }); h.send({ t: 'move', n: t.turn, from: m.from, to: m.to, ...(m.promo ? { promo: m.promo } : {}) }); };
  const banner = over ? ends(t.result!, seat, them) : !on ? '' : shown ? `Waiting for ${them}` : mine ? (inCheck(c.pos) ? 'Your move. You are in check.' : 'Your move') : `Waiting for ${them}`;
  const nudge = `https://wa.me/?text=${encodeURIComponent(`${t.live ? "I'm in our chess game. Come and play" : 'Your move in our chess game'}: ${linkTo(`#/t/${t.id}`)}`)}`;
  const rematch = () => { if (t.rematch) window.location.hash = `#/t/${t.rematch}`; else { setAsked(true); h.send({ t: 'rematch' }); } };

  const row = (s: SeatNo) => (
    <div className="flex items-center justify-between gap-2 my-1" data-testid={s === seat ? 'me' : 'them'}>
      <span className="flex items-center gap-2 min-w-0">
        <span aria-hidden="true" className="inline-block w-4 h-4 rounded-full border-2 shrink-0" style={s === 0 ? { background: '#fff8e1', borderColor: '#f0b400' } : { background: '#1f2a52', borderColor: '#3fd0c9' }} />
        <b className="truncate">{s === seat ? `${t.seats[s]} (you)` : them}</b>
        {s !== seat && on && <span className="text-xs opacity-80 shrink-0">{t.here[s] ? '● here now' : '○ away'}</span>}
      </span>
      {t.clock && <span className="font-mono text-lg px-2 rounded" style={on && t.toMove === s ? { background: '#ffd966', color: '#2a2118' } : { background: '#2a2520' }}>{mmss(left(s))}</span>}
    </div>
  );
  return (
    <Shell title={t.live ? 'Live chess' : 'Chess by turns'} left={<ExitButton onExit={onExit} label="GAMES" />} right={<button className="cx-btn" style={{ padding: '4px 12px' }} onClick={() => setFlip(!flip)}>Flip</button>}>
      <div className="w-full max-w-[480px] mx-auto px-2 pb-6">
        {h.link !== 'on' && <p role="status" className="text-center text-sm py-1 rounded bg-[#5a3c22]">Reconnecting… Nothing is lost.</p>}
        {(t.phase === 'open' || t.phase === 'wait') && <div className="my-2"><Waiting t={t} seat={seat} onExit={onExit} /></div>}
        {over && <div className="my-2"><Ending t={t} seat={seat} text={banner} onExit={onExit} onRematch={rematch} /></div>}
        {row(other(seat))}
        <Board pos={shown?.pos ?? c.pos} last={shown ? [shown.m.from, shown.m.to] : [c.from, c.to]} flip={(seat === 1) !== flip} canMove={mine && !shown} onMove={move} />
        {row(seat)}
        {on && <div data-testid="banner" role="status" className="text-center font-semibold my-2 text-lg" style={{ color: mine ? '#ffd966' : '#f3ead8' }}>{banner}</div>}
        {early && <p className="text-center text-sm mb-2">{them} isn't here right now, and that's fine: {mine ? 'make your move, and ' : ''}the clock starts when you're both here.</p>}
        {h.note && <p className="text-center text-sm text-red-300">{h.note}</p>}
        {on && t.draw === other(seat) && (
          <div className="text-center my-2"><p className="mb-2">{them} offers a draw.</p><div className="flex justify-center gap-2"><button className="cx-btn cx-main" onClick={() => h.send({ t: 'draw', yes: true })}>Accept</button><button className="cx-btn" onClick={() => h.send({ t: 'draw', yes: false })}>Play on</button></div></div>
        )}
        <div className="flex justify-center gap-2 mt-3 flex-wrap">
          {on && (t.live ? !t.here[other(seat)] : !mine) && <a className="cx-btn" href={nudge} target="_blank" rel="noopener noreferrer">Nudge on WhatsApp</a>}
          {on && !sure && t.draw === null && <button className="cx-btn" onClick={() => h.send({ t: 'draw', yes: true })}>Offer a draw</button>}
          {on && !sure && t.draw === seat && <span className="self-center text-sm opacity-80">Draw offered</span>}
          {on && !sure && <button className="cx-btn" onClick={() => setSure(true)}>Resign</button>}
          {on && sure && <><button className="cx-btn cx-main" onClick={() => h.send({ t: 'resign' })}>Yes, resign</button><button className="cx-btn" onClick={() => setSure(false)}>Play on</button></>}
        </div>
        <MoveList moves={c.moves} />
      </div>
    </Shell>
  );
}
