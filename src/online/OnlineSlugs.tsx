import React, { useEffect, useMemo, useRef, useState } from 'react';
import Slugs from '../games/slugs';
import type { SlugsTable } from '../games/slugs/online';
import { t as tr } from '../shared/kidsMode';
import { LandscapeFrame } from '../shared/LandscapeFrame';
import { AWAY_MS, other, type SlugsStart } from './protocol';
import type { OnlineTable, TableHandle } from './table';
import { Btn, Panel, ShareLink } from './ui';
import { Ending, Waiting } from './Waiting';

// a new key starts the game afresh
const Battle = Slugs as React.ComponentType<React.ComponentProps<typeof Slugs> & { key?: number }>;

/** Slugs between two devices. The game plays the turns; this keeps it in step with the server and shows who is there. */
export default function OnlineSlugs({ h, onExit }: { h: TableHandle; onExit: () => void }) {
  const t = h.table!, seat = h.seat, them = t.seats[other(seat)] ?? tr('your friend', 'הצד השני');
  // `start` is what this mounted game began from; a new one starts the game again from the server's copy
  const [start, setStart] = useState<{ from: SlugsStart; key: number } | null>(null);
  const [first, setFirst] = useState(false); // plays the first turn without waiting for the other one to watch
  const known = useRef(0); // turns this device has seen
  const live = useRef<TableHandle>(h);
  live.current = h;
  const listeners = useRef(new Set<{ acts(a: unknown[]): void; turn(r: { seat: 0 | 1; acts: unknown[]; state: unknown }): void }>());

  useEffect(() => {
    const s = h.slugs;
    if (!s) return;
    if (!start) { known.current = s.turn; setStart({ from: s, key: 0 }); return; }
    if (s.turn === known.current || (s.turn === known.current - 1 && h.sending())) return; // the same, or my last turn is on its way
    if (s.turn === known.current + 1 && s.last && s.last.seat !== seat) { known.current = s.turn; const { before: _, ...r } = s.last; listeners.current.forEach((l) => l.turn(r)); return; }
    known.current = s.turn;
    setStart({ from: s, key: start.key + 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.slugs]);
  useEffect(() => h.onAct((a) => listeners.current.forEach((l) => l.acts(a))), [h.onAct]);
  useEffect(() => h.onTurn((r, turn) => {
    if (turn <= known.current) return;
    known.current = turn;
    // not on screen yet: begin from this turn instead
    if (!listeners.current.size) setStart((o) => ({ from: { turn, state: r.state, last: null }, key: (o?.key ?? 0) + 1 }));
    else listeners.current.forEach((l) => l.turn(r));
  }), [h.onTurn]);

  const online = useMemo<OnlineTable | null>(() => start && {
    seat, names: [t.seats[0] ?? '', t.seats[1] ?? ''], live: t.live, seed: t.seed, options: { map: t.options.map ?? 'bathroom' }, start: start.from,
    stream: (acts) => { if (live.current.table?.live) live.current.send({ t: 'act', n: known.current, acts }); },
    endTurn: (x) => { live.current.send({ t: 'turn', n: known.current, ...x }); known.current++; },
    listen: (l) => { listeners.current.add(l); return () => { listeners.current.delete(l); }; },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, t.seats[0], t.seats[1]]);
  // The other one isn't in yet. The battlefield shows as they would see it from the side, so no turn runs behind the waiting screen.
  const apart = t.live && t.phase === 'play' && t.met === false;
  const wait = t.phase === 'open' || t.phase === 'wait' || (apart && t.turn === 0 && !(first && t.toMove === seat));
  const preview = useMemo(() => ({
    seat: 1 as const, names: ['', ''] as [string, string], live: false, seed: t.seed, options: { map: t.options.map ?? 'bathroom' }, start: { turn: 0, state: null, last: null },
    stream() {}, endTurn() {}, listen: () => () => {},
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [t.id]);

  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => { const x = window.setInterval(() => setNow(performance.now()), 1000); return () => window.clearInterval(x); }, []);
  const [asked, setAsked] = useState(false);
  useEffect(() => { if (asked && t.rematch) window.location.hash = `#/t/${t.rematch}`; }, [asked, t.rematch]);

  const over = t.phase === 'over', gone = !t.here[other(seat)], theirs = !over && t.toMove !== seat;
  const awayFor = gone ? t.away[other(seat)] + (now - h.at) : 0;
  const early = over && (t.result!.how === 'resigned' || t.result!.how === 'left');
  // let the last throw land before the ending covers it
  const [settled, setSettled] = useState(over);
  useEffect(() => { if (!over) { setSettled(false); return; } const x = window.setTimeout(() => setSettled(true), early ? 0 : 6000); return () => window.clearTimeout(x); }, [over, early]);

  const rematch = () => { if (t.rematch) window.location.hash = `#/t/${t.rematch}`; else { setAsked(true); h.send({ t: 'rematch' }); } };

  let sheet: React.ReactNode = null, line = '';
  if (wait) { /* the waiting screen says it all */ } else if (over && settled) {
    const won = t.result!.winner === seat, why = t.result!.how === 'resigned' ? (won ? tr(`${them} gave up. `, `המשחק נגמר בפרישה של ${them}. `) : tr('You gave up. ', 'פרשת. ')) : t.result!.how === 'left' ? (won ? tr(`${them} left. `, `${them} כבר לא כאן. `) : tr('You were away too long. ', 'לא היית כאן יותר מדי זמן. ')) : '';
    sheet = <Ending t={t} seat={seat} text={`${why}${t.result!.winner === -1 ? tr('Nobody wins.', 'אין מנצחים.') : won ? tr('You win!', 'ניצחת!') : tr(`${them} wins.`, `הניצחון של ${them}.`)}`} onExit={onExit} onRematch={rematch} note={h.note} />;
  } else if (leaving) {
    sheet = <Panel><p>{t.live ? tr(`${them} can claim the win if you stay away on your turn.`, 'אם לא חוזרים בתור שלך, הצד השני יכול לקחת את הניצחון.') : tr('The battle waits for you under your games.', 'הקרב מחכה לך ברשימת המשחקים שלך.')}</p>{theirs && !t.live && <ShareLink id={t.id} text={tr('Your turn in our Slugs battle:', 'התור שלך בקרב החשופיות שלנו:')} label={tr(`Nudge ${them} on WhatsApp`, 'תזכורת בוואטסאפ')} />}<div className="flex gap-2"><Btn main className="flex-1" onClick={() => setLeaving(false)}>{tr('Stay', 'להישאר')}</Btn><Btn className="flex-1" onClick={onExit}>{tr('Leave', 'לצאת')}</Btn><Btn className="flex-1" onClick={() => { h.send({ t: 'resign' }); setLeaving(false); }}>{tr('Give up', 'לפרוש')}</Btn></div></Panel>;
  } else if (!over && h.link !== 'on') line = tr('Reconnecting… Nothing is lost.', 'מתחברים מחדש… שום דבר לא הלך לאיבוד.');
  else if (theirs && gone && apart) line = tr(`${them} isn't here right now. The game waits for them.`, `${them} לא כאן כרגע. המשחק מחכה.`);
  else if (theirs && t.live && gone) line = awayFor >= AWAY_MS ? 'claim' : tr(`${them} dropped out. Waiting ${Math.max(1, Math.ceil((AWAY_MS - awayFor) / 1000))} s for them to come back.`, `החיבור של ${them} נותק. מחכים עוד ${Math.max(1, Math.ceil((AWAY_MS - awayFor) / 1000))} שניות.`);

  if (!online) return null;
  if (wait) {
    return (
      <div className="fixed inset-0">
        <Battle key={-1} onExit={onExit} online={preview as unknown as SlugsTable} />
        <div className="absolute inset-0 z-30 bg-black/50 overflow-y-auto">
          <div className="min-h-full flex items-center justify-center p-3">
            <div className="w-full max-w-[420px]">
              <Waiting t={t} seat={seat} onExit={onExit}>{apart && t.toMove === seat && <Btn main onClick={() => setFirst(true)}>{tr('You go first: start now', 'התור הראשון שלך: להתחיל עכשיו')}</Btn>}</Waiting>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0">
      <Battle key={start!.key} onExit={() => { if (over) onExit(); else setLeaving(true); }} onAgain={() => { if (over) { setSettled(true); rematch(); } }} online={online as unknown as SlugsTable} />
      {(sheet || line) && (
        <div className={`absolute inset-0 z-30 ${sheet ? 'bg-black/50' : 'pointer-events-none'}`}>
          <LandscapeFrame>
            <div className={`w-full h-full flex justify-center font-pixel text-[17px] ${sheet ? 'items-center p-3' : 'items-end pb-2'}`}>
              {sheet ? <div role="dialog" aria-modal="true" className="w-full max-w-[420px]">{sheet}</div>
                : <div role="status" className="gb-panel px-3 py-2 pointer-events-auto">{line === 'claim' ? <span className="flex items-center gap-3">{tr(`${them} is gone.`, `${them} כבר לא כאן.`)} <Btn main onClick={() => h.send({ t: 'claim' })}>{tr('Claim the win', 'לקחת את הניצחון')}</Btn></span> : line}</div>}
            </div>
          </LandscapeFrame>
        </div>
      )}
    </div>
  );
}
