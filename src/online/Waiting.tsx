import React, { useState } from 'react';
import { t as tr } from '../shared/kidsMode';
import { AlertOffer } from './Alerts';
import { cancelInvite, useGames } from './api';
import { other, type SeatNo, type TableView } from './protocol';
import { Btn, Oops, Panel, ShareLink } from './ui';

const GAME = { chess: tr('chess', 'שחמט'), slugs: tr('Slugs', 'חשופיות') };

/** In the game, but the other player isn't yet. Shown on top of the game itself, which starts under it. */
export function Waiting({ t, seat, onExit, children }: { t: TableView; seat: SeatNo; onExit: () => void; children?: React.ReactNode }) {
  const them = t.seats[other(seat)], open = t.phase === 'open', game = GAME[t.kind];
  const [err, setErr] = useState('');
  const { asks } = useGames(10_000);
  return (
    <div data-testid="waiting" className="flex flex-col gap-3 font-pixel text-[17px] leading-snug text-start">
      {open && asks > 0 && <Panel><p>{asks === 1 ? tr("Someone is waiting for a yes. If that's your friend, allow them and they come straight in.", 'יש בקשת כניסה. אם זה הצד השני שלך, אחרי האישור הכניסה למשחק היא מיד.') : tr(`${asks} people are waiting for a yes. If one of them is your friend, allow them and they come straight in.`, `יש ${asks} בקשות כניסה. אם הצד השני שלך ביניהן, אחרי האישור הכניסה למשחק היא מיד.`)}</p><Btn main onClick={() => { window.location.hash = '#/players'; }}>{tr('See who', 'לראות מי')}</Btn></Panel>}
      <Panel>
        <h2 role="status" className="text-[21px] leading-tight">{tr('Waiting for', 'מחכים ל:')} <b>{them ?? tr('your friend', 'הצד השני')}</b></h2>
        <p>{open
          ? t.live ? tr("You're in the game. Send your friend the link, and it starts by itself when they come in.", 'נכנסת למשחק. עכשיו שולחים את הקישור, והמשחק מתחיל מעצמו כשהצד השני נכנס.') : tr("Send your friend the link. The game starts when they've joined.", 'שולחים את הקישור, והמשחק מתחיל כשהצד השני מצטרף.')
          : tr(`You're in the game. It starts by itself when ${them} comes in.`, `נכנסת למשחק. הוא מתחיל מעצמו עם הכניסה של ${them}.`)}</p>
        <p className="text-[15px]">{t.live ? tr('You can lock your phone or use another app meanwhile. You keep your place.', 'אפשר לנעול את הטלפון או לעבור לאפליקציה אחרת בינתיים. המקום שלך נשמר.') : tr('You can leave this page. The game is under your games.', 'אפשר לצאת מהדף. המשחק מחכה ברשימת המשחקים שלך.')}</p>
        <ShareLink id={t.id} text={open ? tr(`${t.seats[seat]} invites you to play ${game}${t.live ? ' live' : ''} in Rosie's Game House. Tap to join:`, `הזמנה מ${/^[א-ת]/.test(t.seats[seat] ?? '') ? '' : '־'}${t.seats[seat]} למשחק ${game}${t.live ? ' חי' : ''} בבית המשחקים של רוזי. לוחצים כדי להצטרף:`) : tr(`I'm in our ${game} game, waiting for you. Tap to come in:`, `נכנסתי למשחק ה${game} שלנו ואני כאן. לוחצים כדי להיכנס:`)} label={open ? undefined : tr(`Tell ${them} on WhatsApp`, `להודיע ל־${them} בוואטסאפ`)} />
        {children}
        <Oops>{err}</Oops>
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={onExit}>{tr('Your games', 'המשחקים שלך')}</Btn>
          {open && <Btn className="flex-1" onClick={() => void cancelInvite(t.id).then(onExit).catch((e) => setErr((e as Error).message))}>{tr('Cancel invite', 'ביטול ההזמנה')}</Btn>}
        </div>
      </Panel>
      <AlertOffer />
    </div>
  );
}

/** The end of a game: play again without leaving it. One tap asks and goes in; the other player sees that here and follows. */
export function Ending({ t, seat, text, onExit, onRematch, note }: { t: TableView; seat: SeatNo; text: string; onExit: () => void; onRematch: () => void; note?: string }) {
  const them = t.seats[other(seat)] ?? tr('Your friend', 'הצד השני');
  return (
    <Panel className="font-pixel text-[17px] leading-snug text-start">
      <p data-testid="banner" role="status" className="text-[21px] leading-tight">{text}</p>
      {t.rematch && <p>{tr('A rematch?', 'עוד סיבוב?')} <b>{them}</b> {tr('is waiting in the new game.', 'כבר במשחק החדש.')}</p>}
      <Oops>{note}</Oops>
      <div className="flex gap-2">
        <Btn main className="flex-1" onClick={onRematch}>{t.rematch ? tr('Play again', 'לשחק שוב') : tr('Rematch', 'עוד סיבוב')}</Btn>
        <Btn className="flex-1" onClick={onExit}>{tr('Your games', 'המשחקים שלך')}</Btn>
      </div>
    </Panel>
  );
}
