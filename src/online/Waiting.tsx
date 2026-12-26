import React, { useState } from 'react';
import { AlertOffer } from './Alerts';
import { cancelInvite, useGames } from './api';
import { other, type SeatNo, type TableView } from './protocol';
import { Btn, Oops, Panel, ShareLink } from './ui';

const GAME = { chess: 'chess', slugs: 'Slugs' };

/** In the game, but the other player isn't yet. Shown on top of the game itself, which starts under it. */
export function Waiting({ t, seat, onExit, children }: { t: TableView; seat: SeatNo; onExit: () => void; children?: React.ReactNode }) {
  const them = t.seats[other(seat)], open = t.phase === 'open', game = GAME[t.kind];
  const [err, setErr] = useState('');
  const { asks } = useGames(10_000);
  return (
    <div data-testid="waiting" className="flex flex-col gap-3 font-pixel text-[17px] leading-snug text-start">
      {open && asks > 0 && <Panel><p>{asks === 1 ? 'Someone is' : `${asks} people are`} asking to play. If that's your friend, approve them and they come straight in.</p><Btn main onClick={() => { window.location.hash = '#/players'; }}>See who</Btn></Panel>}
      <Panel>
        <h2 role="status" className="text-[21px] leading-tight">Waiting for <b>{them ?? 'your friend'}</b></h2>
        <p>{open
          ? t.live ? "You're in the game. Send your friend the link, and it starts by itself when they come in." : "Send your friend the link. The game starts when they've joined."
          : `You're in the game. It starts by itself when ${them} comes in.`}</p>
        <p className="text-[15px]">{t.live ? 'You can lock your phone or use another app meanwhile. You keep your place.' : 'You can leave this page. The game is under your games.'}</p>
        <ShareLink id={t.id} text={open ? `${t.seats[seat]} invites you to play ${game}${t.live ? ' live' : ''} in Rosie's Game House. Tap to join:` : `I'm in our ${game} game, waiting for you. Tap to come in:`} label={open ? 'Send on WhatsApp' : `Tell ${them} on WhatsApp`} />
        {children}
        <Oops>{err}</Oops>
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={onExit}>Your games</Btn>
          {open && <Btn className="flex-1" onClick={() => void cancelInvite(t.id).then(onExit).catch((e) => setErr((e as Error).message))}>Cancel invite</Btn>}
        </div>
      </Panel>
      <AlertOffer />
    </div>
  );
}

/** The end of a game: play again without leaving it. One tap asks and goes in; the other player sees that here and follows. */
export function Ending({ t, seat, text, onExit, onRematch, note }: { t: TableView; seat: SeatNo; text: string; onExit: () => void; onRematch: () => void; note?: string }) {
  const them = t.seats[other(seat)] ?? 'Your friend';
  return (
    <Panel className="font-pixel text-[17px] leading-snug text-start">
      <p data-testid="banner" role="status" className="text-[21px] leading-tight">{text}</p>
      {t.rematch && <p><b>{them}</b> wants a rematch and is waiting in the new game.</p>}
      <Oops>{note}</Oops>
      <div className="flex gap-2">
        <Btn main className="flex-1" onClick={onRematch}>{t.rematch ? 'Play again' : 'Rematch'}</Btn>
        <Btn className="flex-1" onClick={onExit}>Your games</Btn>
      </div>
    </Panel>
  );
}
