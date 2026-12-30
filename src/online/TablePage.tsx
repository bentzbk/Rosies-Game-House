import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../shared/kidsMode';
import { ApiError, doneAccepting, invite, join, useMe, wasAccepting } from './api';
import { AlertsFirst } from './Alerts';
import { KIND } from './Online';
import type { Invite } from './protocol';
import { useTable } from './table';
import { Btn, Oops, Page, Panel } from './ui';

const OnlineChess = lazy(() => import('../games/chess/OnlineChess'));
const OnlineSlugs = lazy(() => import('./OnlineSlugs'));

const go = (hash: string) => { window.location.hash = hash; };
const toGames = () => go('#/online');
const pace = (i: Invite) => (i.live ? (i.minutes ? t(`You'd play live, with ${i.minutes} minutes each.`, `משחק חי, ${i.minutes} דקות לכל שחקן.`) : t("You'd play live.", 'משחק חי.')) : t("You'd play a turn at a time.", 'משחק בתורות.'));

/** #/t/<id>: one link for a whole game. New people see an invite; its two players see the game. Whoever isn't let in yet meets the front door first (Gate.tsx). */
export default function TablePage({ id }: { id: string }) {
  const me = useMe();
  const [inv, setInv] = useState<Invite | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const look = useCallback(() => invite(id).then((i) => { setInv(i); setErr(''); }).catch((e: ApiError) => { setErr(e.message); if (e.status === 404) setInv(null); }), [id]);
  useEffect(() => { setInv(null); void look(); }, [look, me?.id, me?.standing]);
  const accept = async () => { setBusy(true); try { await join(id); await look(); } catch (e) { setErr((e as Error).message); void invite(id).then(setInv).catch(() => {}); } setBusy(false); };
  // Someone who signed in to take this invite is seated as soon as they may play, without another tap.
  const ready = me?.standing === 'ok' && inv?.phase === 'open' && inv.mySeat === null;
  useEffect(() => { if (ready && wasAccepting(id)) { doneAccepting(); void accept(); } });

  if (inv && inv.mySeat !== null) return <Room key={id} id={id} />;
  const title = inv ? t(`${KIND[inv.kind].toUpperCase()} ONLINE`, `${KIND[inv.kind]} ברשת`) : t('PLAY ONLINE', 'משחק ברשת');
  if (!inv) return <Page title={title} onBack={toGames} back={t('GAMES', 'משחקים')}><Panel>{err ? <><p>{err}</p><Btn main onClick={() => void look()}>{t('Try again', 'לנסות שוב')}</Btn></> : <p>{t('Looking for the game…', 'מחפשים את המשחק…')}</p>}</Panel></Page>;

  const game = KIND[inv.kind].toLowerCase();
  if (inv.phase !== 'open') {
    return (
      <Page title={title} onBack={() => go('#/')}>
        <Panel><p>{t('Two people are already playing this game.', 'שני שחקנים כבר משחקים במשחק הזה.')}</p>{me?.standing === 'ok' && <Btn main onClick={toGames}>{t('Start a game of your own', 'לפתוח משחק חדש')}</Btn>}</Panel>
      </Page>
    );
  }
  return (
    <Page title={title} onBack={() => go('#/')}>
      <Panel>
        <p className="text-[21px] leading-tight"><b>{inv.from}</b>{t(` invites you to play ${game}.`, `: הזמנה למשחק ${game}.`)}</p>
        <p>{pace(inv)}{inv.live && (inv.fromHere ? t(` ${inv.from} is in the game, waiting for you.`, ` ${inv.from} כבר במשחק ומחכה לך.`) : t(` You can go in now, even if ${inv.from} isn't there yet.`, ' אפשר להיכנס כבר עכשיו ולחכות בפנים.'))}</p>
        <Oops>{err}</Oops>
        {me?.standing === 'ok' && <Btn main disabled={busy} onClick={() => void accept()}>{busy ? t('One moment…', 'רק רגע…') : t(`Play as ${me.name}`, `לשחק בשם ${me.name}`)}</Btn>}
      </Panel>
    </Page>
  );
}

function Room({ id }: { id: string; key?: string }) {
  const h = useTable(id);
  // the offer of alerts is part of the waiting screen, so nobody is asked again as their friend walks in
  const waited = useRef(false);
  if (h.table?.phase === 'open') waited.current = true;
  if (h.link === 'gone') return <Page title={t('PLAY ONLINE', 'משחק ברשת')} onBack={toGames} back={t('GAMES', 'משחקים')}><Panel><p>{t("This game isn't here any more.", 'המשחק הזה כבר לא כאן.')}</p><Btn main onClick={toGames}>{t('Your games', 'המשחקים שלך')}</Btn></Panel></Page>;
  const wait = <Page title={t('PLAY ONLINE', 'משחק ברשת')} onBack={toGames} back={t('GAMES', 'משחקים')}><Panel><p>{t('Connecting…', 'מתחברים…')}</p></Panel></Page>;
  if (!h.table) return wait;
  const game = <Suspense fallback={wait}>{h.table.kind === 'slugs' ? <OnlineSlugs h={h} onExit={toGames} /> : <OnlineChess h={h} onExit={toGames} />}</Suspense>;
  return h.table.live || waited.current || h.table.phase === 'over' ? game : <AlertsFirst onBack={toGames}>{game}</AlertsFirst>;
}
