import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, doneAccepting, invite, join, nowAccepting, useMe, wasAccepting } from './api';
import { AlertsFirst } from './Alerts';
import { KIND } from './Online';
import { Pending, SignIn } from './SignIn';
import type { Invite } from './protocol';
import { useTable } from './table';
import { Btn, Oops, Page, Panel } from './ui';

const OnlineChess = lazy(() => import('../games/chess/OnlineChess'));
const OnlineSlugs = lazy(() => import('./OnlineSlugs'));

const go = (hash: string) => { window.location.hash = hash; };
const toGames = () => go('#/online');
const pace = (i: Invite) => (i.live ? (i.minutes ? `live, with ${i.minutes} minutes each` : 'live') : 'a turn at a time');

/** #/t/<id>: one link for a whole game. New people see an invite; its two players see the game. */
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
  // Waiting for an admin on this page counts too.
  useEffect(() => { if (me?.standing === 'new') nowAccepting(id); }, [me?.standing, id]);

  if (inv && inv.mySeat !== null) return <Room key={id} id={id} />;
  const title = inv ? `${KIND[inv.kind].toUpperCase()} ONLINE` : 'PLAY ONLINE';
  if (!inv) return <Page title={title} onBack={toGames} back="GAMES"><Panel>{err ? <><p>{err}</p><Btn main onClick={() => void look()}>Try again</Btn></> : <p>Looking for the game…</p>}</Panel></Page>;

  const game = KIND[inv.kind].toLowerCase();
  if (inv.phase !== 'open') {
    return (
      <Page title={title} onBack={() => go('#/')}>
        <Panel><p>{me ? 'Two people are already playing this game.' : `This is ${inv.from}'s ${game} game, and both places are taken. If one of them is yours, sign in.`}</p>{me?.standing === 'ok' && <Btn main onClick={toGames}>Start a game of your own</Btn>}</Panel>
        {me ? <Pending /> : <SignIn />}
      </Page>
    );
  }
  return (
    <Page title={title} onBack={() => go('#/')}>
      <Panel>
        <p className="text-[21px] leading-tight"><b>{inv.from}</b> invites you to play {game}.</p>
        <p>You'd play {pace(inv)}.{inv.live && (inv.fromHere ? ` ${inv.from} is in the game, waiting for you.` : ` You can go in now, even if ${inv.from} isn't there yet.`)}</p>
        <Oops>{err}</Oops>
        {me?.standing === 'ok' && <Btn main disabled={busy} onClick={() => void accept()}>{busy ? 'One moment…' : `Play as ${me.name}`}</Btn>}
      </Panel>
      {!me && <SignIn why="Sign in with Google to accept. If it's your first time, Ben or an admin approves you once, and then you go straight into the game." />}
      {me?.standing !== 'ok' && <Pending then={`you go straight into the game with ${inv.from}`} />}
      {me?.standing !== 'ok' && <Panel><p>You can play the other games in the house without an account.</p><Btn onClick={() => go('#/')}>Look around</Btn></Panel>}
    </Page>
  );
}

function Room({ id }: { id: string; key?: string }) {
  const h = useTable(id);
  // the offer of alerts is part of the waiting screen, so nobody is asked again as their friend walks in
  const waited = useRef(false);
  if (h.table?.phase === 'open') waited.current = true;
  if (h.link === 'gone') return <Page title="PLAY ONLINE" onBack={toGames} back="GAMES"><Panel><p>This game isn't here any more.</p><Btn main onClick={toGames}>Your games</Btn></Panel></Page>;
  const wait = <Page title="PLAY ONLINE" onBack={toGames} back="GAMES"><Panel><p>Connecting…</p></Panel></Page>;
  if (!h.table) return wait;
  const game = <Suspense fallback={wait}>{h.table.kind === 'slugs' ? <OnlineSlugs h={h} onExit={toGames} /> : <OnlineChess h={h} onExit={toGames} />}</Suspense>;
  return h.table.live || waited.current || h.table.phase === 'over' ? game : <AlertsFirst onBack={toGames}>{game}</AlertsFirst>;
}
