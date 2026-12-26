import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { ApiError, cancelInvite, doneAccepting, invite, join, nowAccepting, useMe, wasAccepting } from './api';
import { AlertOffer, AlertsFirst } from './Alerts';
import { KIND } from './Online';
import { Pending, SignIn } from './SignIn';
import type { Invite } from './protocol';
import { useTable } from './table';
import { Btn, Oops, Page, Panel, ShareLink } from './ui';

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
  // the sender waits here for the friend, so notice when the invite is taken
  const waiting = inv?.phase === 'open' && inv.mySeat !== null;
  useEffect(() => { if (!waiting) return; const t = window.setInterval(() => { if (!document.hidden) void look(); }, 4000); return () => window.clearInterval(t); }, [waiting, look]);
  const accept = async () => { setBusy(true); try { await join(id); await look(); } catch (e) { setErr((e as Error).message); void invite(id).then(setInv).catch(() => {}); } setBusy(false); };
  // Someone who signed in to take this invite is seated as soon as they may play, without another tap.
  const ready = me?.standing === 'ok' && inv?.phase === 'open' && inv.mySeat === null;
  useEffect(() => { if (ready && wasAccepting(id)) { doneAccepting(); void accept(); } });
  // Waiting for an admin on this page counts too.
  useEffect(() => { if (me?.standing === 'new') nowAccepting(id); }, [me?.standing, id]);

  if (inv && inv.mySeat !== null && inv.phase !== 'open') return <Room key={id} id={id} />;
  const title = inv ? `${KIND[inv.kind].toUpperCase()} ONLINE` : 'PLAY ONLINE';
  if (!inv) return <Page title={title} onBack={toGames} back="GAMES"><Panel>{err ? <><p>{err}</p><Btn main onClick={() => void look()}>Try again</Btn></> : <p>Looking for the game…</p>}</Panel></Page>;

  const game = KIND[inv.kind].toLowerCase();
  if (inv.mySeat !== null) {
    return (
      <Page title={title} onBack={toGames} back="GAMES">
        <Panel>
          <p>Your invite is ready. The first person who opens the link and accepts plays you: {game}, {pace(inv)}.</p>
          <ShareLink id={id} text={`${inv.from} invites you to play ${game} in Rosie's Game House. Tap to join:`} />
          <p className="text-[15px]">{inv.live ? 'Keep this page open. The game starts when you are both here.' : "You can leave this page. The game shows up under your games once they've joined."}</p>
          <Oops>{err}</Oops>
          <Btn onClick={() => void cancelInvite(id).then(toGames).catch((e) => setErr(e.message))}>Cancel this invite</Btn>
        </Panel>
        {!inv.live && <AlertOffer />}
      </Page>
    );
  }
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
        <p>You'd play {pace(inv)}.</p>
        <Oops>{err}</Oops>
        {me?.standing === 'ok' && <Btn main disabled={busy} onClick={() => void accept()}>{busy ? 'One moment…' : `Play as ${me.name}`}</Btn>}
      </Panel>
      {!me && <SignIn why="Sign in with Google to accept." />}
      {me?.standing !== 'ok' && <Pending />}
      {me?.standing !== 'ok' && <Panel><p>You can play the other games in the house without an account.</p><Btn onClick={() => go('#/')}>Look around</Btn></Panel>}
    </Page>
  );
}

function Room({ id }: { id: string; key?: string }) {
  const h = useTable(id);
  if (h.link === 'gone') return <Page title="PLAY ONLINE" onBack={toGames} back="GAMES"><Panel><p>This game isn't here any more.</p><Btn main onClick={toGames}>Your games</Btn></Panel></Page>;
  const wait = <Page title="PLAY ONLINE" onBack={toGames} back="GAMES"><Panel><p>Connecting…</p></Panel></Page>;
  if (!h.table) return wait;
  const them = h.table.seats[h.seat === 0 ? 1 : 0] ?? 'your friend';
  if (h.table.phase === 'wait') {
    return (
      <Page title={`${KIND[h.table.kind].toUpperCase()} ONLINE`} onBack={toGames} back="GAMES">
        <Panel>
          <p>Waiting for <b>{them}</b> to open the game. It starts as soon as you are both here.</p>
          <ShareLink id={id} text={`I'm here and ready to play ${KIND[h.table.kind].toLowerCase()}. Tap to join:`} label={`Tell ${them} on WhatsApp`} />
        </Panel>
      </Page>
    );
  }
  const game = <Suspense fallback={wait}>{h.table.kind === 'slugs' ? <OnlineSlugs h={h} onExit={toGames} /> : <OnlineChess h={h} onExit={toGames} />}</Suspense>;
  return h.table.live || h.table.phase === 'over' ? game : <AlertsFirst onBack={toGames}>{game}</AlertsFirst>;
}
