import React, { useEffect, useState } from 'react';
import { ExitButton } from '../../shared/ExitButton';
import { t as tr } from '../../shared/kidsMode';
import { linkTo } from '../../online/api';
import { other, type Result, type SeatNo } from '../../online/protocol';
import type { TableHandle } from '../../online/table';
import { Ending, Waiting } from '../../online/Waiting';
import { Board, MoveList, Shell } from './Board';
import { apply, inCheck, type Move, type Pos } from './rules';

/** A name inside a sentence that has to be plain text: the marks do what <bdi> does, so a Hebrew name can't reorder an English line or the other way round. */
const iso = (name: string) => `\u2068${name}\u2069`;
/** "to Dana" in Hebrew. A name in other letters gets a hyphen after the ל. */
const toHe = (name: string) => `ל${/^[\u05d0-\u05ea]/.test(name) ? '' : '־'}${iso(name)}`;

const ends = (r: Result, seat: SeatNo, name: string) => {
  const them = iso(name), winsHe = `הניצחון הולך ${toHe(name)}.`;
  const won = r.winner === seat;
  switch (r.how) {
    case 'checkmate': return won ? tr('Checkmate. You win!', 'מט! ניצחתם!') : tr(`Checkmate. ${them} wins.`, `מט. ${winsHe}`);
    case 'resigned': return won ? tr(`${them} resigned. You win!`, `כניעה של ${them}. ניצחתם!`) : tr(`You resigned. ${them} wins.`, `נכנעתם. ${winsHe}`);
    case 'time': return won ? tr(`${them} ran out of time. You win!`, `נגמר הזמן של ${them}. ניצחתם!`) : tr(`You ran out of time. ${them} wins.`, `נגמר לכם הזמן. ${winsHe}`);
    case 'stalemate': return tr('Stalemate. A draw.', 'פט. תיקו.');
    case 'agreed': return tr('You agreed on a draw.', 'הסכמתם על תיקו.');
    default: return r.winner === -1 ? tr('A draw.', 'תיקו.') : won ? tr('You win!', 'ניצחתם!') : tr(`${them} wins.`, winsHe);
  }
};
const mmss = (ms: number) => { const s = Math.max(0, ms) / 1000; return s < 20 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

/** Chess against someone on another device. The server checks every move; this shows the game and asks. */
export default function OnlineChess({ h, onExit }: { h: TableHandle; onExit: () => void }) {
  const t = h.table!, c = t.chess!, seat = h.seat, them = t.seats[other(seat)] ?? tr('your friend', 'הצד השני');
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

  useEffect(() => { const old = document.title; if (mine) document.title = `${tr('Your move', 'התור שלכם')} · ${old}`; return () => { document.title = old; }; }, [mine]);
  // straight on to the rematch for whoever is still looking at the finished board when it's their own tap
  const [asked, setAsked] = useState(false);
  useEffect(() => { if (asked && t.rematch) window.location.hash = `#/t/${t.rematch}`; }, [asked, t.rematch]);

  const move = (m: Move) => { setAhead({ n: t.turn, pos: apply(c.pos, m), m }); h.send({ t: 'move', n: t.turn, from: m.from, to: m.to, ...(m.promo ? { promo: m.promo } : {}) }); };
  const waiting = tr(`Waiting for ${iso(them)}`, `מחכים ${toHe(them)}`);
  const banner = over ? ends(t.result!, seat, them) : !on ? '' : shown ? waiting : mine ? (inCheck(c.pos) ? tr('Your move. You are in check.', 'התור שלכם. שח!') : tr('Your move', 'התור שלכם')) : waiting;
  const nudge = `https://wa.me/?text=${encodeURIComponent(`${t.live ? tr("I'm in our chess game. Come and play", 'כבר נכנסתי למשחק השחמט שלנו, מחכה לך') : tr('Your move in our chess game', 'תורך במשחק השחמט שלנו')}: ${linkTo(`#/t/${t.id}`)}`)}`;
  const rematch = () => { if (t.rematch) window.location.hash = `#/t/${t.rematch}`; else { setAsked(true); h.send({ t: 'rematch' }); } };

  const row = (s: SeatNo) => (
    <div className="flex items-center justify-between gap-2 my-1" data-testid={s === seat ? 'me' : 'them'}>
      <span className="flex items-center gap-2 min-w-0">
        <span aria-hidden="true" className="inline-block w-4 h-4 rounded-full border-2 shrink-0" style={s === 0 ? { background: '#fff8e1', borderColor: '#f0b400' } : { background: '#1f2a52', borderColor: '#3fd0c9' }} />
        <b className="truncate">{s === seat ? <><bdi>{t.seats[s]}</bdi> {tr('(you)', '(אתם)')}</> : <bdi>{them}</bdi>}</b>
        {s !== seat && on && <span className="text-xs opacity-80 shrink-0">{t.here[s] ? tr('● here now', '● כאן עכשיו') : tr('○ away', '○ לא כאן')}</span>}
      </span>
      {t.clock && <span className="font-mono text-lg px-2 rounded" style={on && t.toMove === s ? { background: '#ffd966', color: '#2a2118' } : { background: '#2a2520' }}>{mmss(left(s))}</span>}
    </div>
  );
  return (
    <Shell title={t.live ? tr('Live chess', 'שחמט בזמן אמת') : tr('Chess by turns', 'שחמט לפי תורות')} left={<ExitButton onExit={onExit} label={tr('GAMES', 'משחקים')} />} right={<button className="cx-btn" style={{ padding: '4px 12px' }} onClick={() => setFlip(!flip)}>{tr('Flip', 'לסובב')}</button>}>
      <div className="w-full max-w-[480px] mx-auto px-2 pb-6">
        {h.link !== 'on' && <p role="status" className="text-center text-sm py-1 rounded bg-[#5a3c22]">{tr('Reconnecting… Nothing is lost.', 'מתחברים מחדש… שום דבר לא הלך לאיבוד.')}</p>}
        {(t.phase === 'open' || t.phase === 'wait') && <div className="my-2"><Waiting t={t} seat={seat} onExit={onExit} /></div>}
        {over && <div className="my-2"><Ending t={t} seat={seat} text={banner} onExit={onExit} onRematch={rematch} /></div>}
        {row(other(seat))}
        <Board pos={shown?.pos ?? c.pos} last={shown ? [shown.m.from, shown.m.to] : [c.from, c.to]} flip={(seat === 1) !== flip} canMove={mine && !shown} onMove={move} />
        {row(seat)}
        {on && <div data-testid="banner" role="status" className="text-center font-semibold my-2 text-lg" style={{ color: mine ? '#ffd966' : '#f3ead8' }}>{banner}</div>}
        {early && <p className="text-center text-sm mb-2"><bdi>{them}</bdi>{tr(` isn't here right now, and that's fine: ${mine ? 'make your move, and ' : ''}the clock starts when you're both here.`, ` עוד לא כאן, וזה בסדר: ${mine ? 'אפשר לשחק את המהלך שלכם, ו' : ''}השעון יתחיל כששניכם תהיו כאן.`)}</p>}
        {h.note && <p className="text-center text-sm text-red-300">{h.note}</p>}
        {on && t.draw === other(seat) && (
          <div className="text-center my-2"><p className="mb-2"><bdi>{them}</bdi>{tr(' offers a draw.', ': מה דעתכם על תיקו?')}</p><div className="flex justify-center gap-2"><button className="cx-btn cx-main" onClick={() => h.send({ t: 'draw', yes: true })}>{tr('Accept', 'מסכימים')}</button><button className="cx-btn" onClick={() => h.send({ t: 'draw', yes: false })}>{tr('Play on', 'ממשיכים לשחק')}</button></div></div>
        )}
        <div className="flex justify-center gap-2 mt-3 flex-wrap">
          {on && (t.live ? !t.here[other(seat)] : !mine) && <a className="cx-btn" href={nudge} target="_blank" rel="noopener noreferrer">{tr('Nudge on WhatsApp', 'תזכורת בוואטסאפ')}</a>}
          {on && !sure && t.draw === null && <button className="cx-btn" onClick={() => h.send({ t: 'draw', yes: true })}>{tr('Offer a draw', 'להציע תיקו')}</button>}
          {on && !sure && t.draw === seat && <span className="self-center text-sm opacity-80">{tr('Draw offered', 'הצעתם תיקו')}</span>}
          {on && !sure && <button className="cx-btn" onClick={() => setSure(true)}>{tr('Resign', 'להיכנע')}</button>}
          {on && sure && <><button className="cx-btn cx-main" onClick={() => h.send({ t: 'resign' })}>{tr('Yes, resign', 'כן, נכנעים')}</button><button className="cx-btn" onClick={() => setSure(false)}>{tr('Play on', 'ממשיכים לשחק')}</button></>}
        </div>
        <MoveList moves={c.moves} />
      </div>
    </Shell>
  );
}
