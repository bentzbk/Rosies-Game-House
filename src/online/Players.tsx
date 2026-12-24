import React, { useEffect, useState } from 'react';
import { accounts, decide, useMe } from './api';
import { SignIn } from './SignIn';
import type { Account, Decision } from './protocol';
import { Btn, Oops, Page, Panel } from './ui';

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** #/players: who may play online, for the owner and the admins. The server gives it to nobody else and checks every decision again. */
export default function Players() {
  const me = useMe();
  const [list, setList] = useState<Account[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState('');
  const admin = !!me?.admin, owner = !!me?.owner;
  useEffect(() => {
    if (!admin) return;
    let dead = false;
    const look = () => { if (!document.hidden) accounts().then((l) => { if (!dead) { setList(l); setErr(''); } }).catch((e) => { if (!dead) setErr(e.message); }); };
    look();
    const t = window.setInterval(look, 15_000);
    document.addEventListener('visibilitychange', look);
    return () => { dead = true; window.clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [admin]);
  const act = async (a: Account, what: Decision) => { setBusy(a.id); setSure(''); setErr(''); try { setList(await decide(a.id, what)); } catch (e) { setErr((e as Error).message); } setBusy(''); };

  const home = () => { window.location.hash = '#/online'; };
  if (!me) return <Page title="PLAYERS" onBack={home} back="GAMES"><SignIn why="Admins can sign in here to see who wants to play." /></Page>;
  if (!admin) return <Page title="PLAYERS" onBack={home} back="GAMES"><Panel><p>Only Ben and the site's admins can see this page.</p><Btn onClick={home}>Your games</Btn></Panel></Page>;

  const row = (a: Account, buttons: React.ReactNode) => (
    <li key={a.id} className="flex flex-col gap-2 border-t-2 border-[#1c1a30]/20 pt-3 first:border-0 first:pt-0" aria-busy={busy === a.id}>
      <div><b className="block break-words">{a.google || a.name}</b><span className="block break-all">{a.email}</span>
        <span className="block text-[15px] opacity-80">{a.id === me.id ? 'You' : a.owner ? 'Runs the site' : `Plays as ${a.name}. Asked ${day(a.asked)}.`}{a.admin && !a.owner && ' Admin.'}</span></div>
      {buttons && <div className="flex gap-2">{buttons}</div>}
    </li>
  );
  const B = ({ a, what, main, children }: { a: Account; what: Decision; main?: boolean; children: React.ReactNode }) => <Btn className="flex-1" main={main} disabled={busy === a.id} onClick={() => void act(a, what)}>{children}</Btn>;
  const asks = list?.filter((a) => a.standing === 'new') ?? [], yes = list?.filter((a) => a.standing === 'ok') ?? [], no = list?.filter((a) => a.standing === 'no') ?? [];
  return (
    <Page title="PLAYERS" onBack={home} back="GAMES">
      <Oops>{err && <span className="text-[#ffb3c1]">{err}</span>}</Oops>
      {!list && !err && <Panel><p>Looking…</p></Panel>}
      {list && <Panel><h2 className="font-arcade text-[10px]">ASKING TO PLAY</h2>
        {asks.length ? <ul className="flex flex-col gap-3">{asks.map((a) => row(a, <><B a={a} what="ok" main>Approve</B><B a={a} what="no">Decline</B></>))}</ul> : <p>Nobody is waiting.</p>}</Panel>}
      {yes.length > 0 && <Panel><h2 className="font-arcade text-[10px]">CAN PLAY</h2>
        <ul className="flex flex-col gap-3">{yes.map((a) => row(a, a.owner || (a.admin && !owner) ? null : sure === a.id
          ? <><B a={a} what="no">Yes, remove</B><Btn className="flex-1" onClick={() => setSure('')}>Keep</Btn></>
          : <>{owner && <B a={a} what={a.admin ? 'player' : 'admin'}>{a.admin ? 'Stop being admin' : 'Make admin'}</B>}<Btn className="flex-1" onClick={() => setSure(a.id)}>Remove</Btn></>))}</ul>
        {sure && <p className="text-[15px]">Removing ends the games they have going, and the other player wins.</p>}
        {owner && !sure && yes.some((a) => !a.owner) && <p className="text-[15px]">Admins see this list, emails included, and can approve, decline and remove players. Only you choose the admins.</p>}</Panel>}
      {no.length > 0 && <Panel><h2 className="font-arcade text-[10px]">CAN'T PLAY</h2>
        <ul className="flex flex-col gap-3">{no.map((a) => row(a, <><B a={a} what="ok">Approve</B>{owner && <B a={a} what="forget">Delete</B>}</>))}</ul>
        {owner && <p className="text-[15px]">Delete erases their name and email here. They could sign in and ask again.</p>}</Panel>}
    </Page>
  );
}
