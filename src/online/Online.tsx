import React, { useState } from 'react';
import { MIN_PASSWORD, newPassword, newTable, signOut, useGames } from './api';
import { SignIn } from './SignIn';
import { MINUTES, type GameRow, type Kind } from './protocol';
import { Btn, Oops, Page, Panel, Pick } from './ui';

const go = (hash: string) => { window.location.hash = hash; };
export const KIND: Record<Kind, string> = { chess: 'Chess', slugs: 'Slugs' };
const MAPS: [string, string][] = [['bathroom', 'Bathroom'], ['kitchen', 'Kitchen'], ['living-room', 'Living room'], ['yard', 'Yard']];
/** Games that can be started online. Slugs joins when its own folder supports it. */
export const ONLINE_KINDS: Kind[] = ['chess'];

/** #/online: your games, and a new one. */
export default function Online({ kind }: { kind: Kind | null }) {
  const { me, games, error, refresh } = useGames(15_000);
  if (!me) {
    return (
      <Page title="PLAY ONLINE" onBack={() => go('#/')}>
        <SignIn why="Sign in to play a friend on another phone, live or a turn at a time." onDone={refresh} />
        <Panel><p>As a guest you can still play every game in the house on this device.</p><Btn onClick={() => go('#/')}>Keep playing as a guest</Btn></Panel>
      </Page>
    );
  }
  const now = games?.filter((g) => g.phase !== 'over') ?? [], done = games?.filter((g) => g.phase === 'over').slice(0, 12) ?? [];
  return (
    <Page title="PLAY ONLINE" onBack={() => go('#/')}>
      <Oops>{error && <span className="text-[#ffb3c1]">{error}</span>}</Oops>
      {now.length > 0 && <Panel><h2 className="font-arcade text-[10px]">YOUR GAMES</h2><List games={now} /></Panel>}
      <NewGame first={kind} />
      {done.length > 0 && <Panel><h2 className="font-arcade text-[10px]">FINISHED</h2><List games={done} /></Panel>}
      <Account name={me.name} />
    </Page>
  );
}

const line = (g: GameRow) =>
  g.phase === 'open' ? 'Waiting for someone to take your invite'
    : g.phase === 'wait' ? 'Starts when you are both here'
      : g.phase === 'over' ? (g.won === null ? 'Draw' : g.won ? 'You won' : 'They won')
        : g.myTurn ? 'Your turn' : 'Their turn';
function List({ games }: { games: GameRow[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {games.map((g) => (
        <li key={g.id}>
          <button onClick={() => go(`#/t/${g.id}`)} className="gb-btn w-full min-h-11 px-3 py-2 text-start flex items-center justify-between gap-3" style={g.phase === 'play' && g.myTurn ? { background: '#f0c040' } : undefined}>
            <span className="min-w-0"><b className="block truncate">{KIND[g.kind]}{g.opponent ? ` with ${g.opponent}` : ''}</b><span className="text-[15px]">{line(g)}</span></span>
            <span className="text-[14px] opacity-75 shrink-0">{g.live ? 'Live' : 'By turns'}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function NewGame({ first }: { first: Kind | null }) {
  const [kind, setKind] = useState<Kind>(first && ONLINE_KINDS.includes(first) ? first : ONLINE_KINDS[0]);
  const [pace, setPace] = useState<'turns' | 'live'>('turns');
  const [minutes, setMinutes] = useState(10);
  const [side, setSide] = useState<'any' | 'w' | 'b'>('any');
  const [map, setMap] = useState('bathroom');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const live = pace === 'live';
  const start = async () => {
    setBusy(true); setErr('');
    try { go(`#/t/${await newTable({ kind, live, ...(kind === 'chess' ? { minutes, seat: side === 'any' ? undefined : side === 'w' ? 0 : 1 } : { map }) })}`); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Panel>
      <h2 className="font-arcade text-[10px]">INVITE A FRIEND</h2>
      {ONLINE_KINDS.length > 1 && <Pick label="Game" value={kind} options={ONLINE_KINDS.map((k) => [k, KIND[k]])} onPick={setKind} />}
      <Pick label="How" value={pace} options={[['turns', 'A turn at a time'], ['live', 'Live']]} onPick={setPace} />
      <p className="text-[15px] -mt-1">{live ? 'You both have the game open and play it through.' : 'Each of you plays when you have a minute, over hours or days.'}</p>
      {kind === 'chess' && live && <Pick label="Time for each player" value={minutes} options={MINUTES.map((m) => [m, `${m} min`])} onPick={setMinutes} />}
      {kind === 'chess' && <Pick label="You play" value={side} options={[['any', 'Either'], ['w', 'White'], ['b', 'Black']]} onPick={setSide} />}
      {kind === 'slugs' && <Pick label="Where" value={map} options={MAPS} onPick={setMap} />}
      <Oops>{err}</Oops>
      <Btn main disabled={busy} onClick={() => void start()}>{busy ? 'One moment…' : 'Get an invite link'}</Btn>
    </Panel>
  );
}

function Account({ name }: { name: string }) {
  const [edit, setEdit] = useState(false);
  const [pass, setPass] = useState('');
  const [note, setNote] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pass.length < MIN_PASSWORD) { setNote(`Use at least ${MIN_PASSWORD} characters.`); return; }
    try { await newPassword(pass); setPass(''); setEdit(false); setNote('Password changed. Other devices need to sign in again.'); } catch (x) { setNote((x as Error).message); }
  };
  return (
    <Panel>
      <p>Signed in as <b>{name}</b></p>
      {edit && (
        <form onSubmit={(e) => void save(e)} className="flex flex-col gap-2">
          <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />
          <label className="flex flex-col gap-1">New password
            <input className="w-full min-h-11 px-3 py-2 bg-white border-[3px] border-[#1c1a30] text-[17px]" type="password" name="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
          <Btn main type="submit">Save password</Btn>
        </form>
      )}
      {note && <p role="status" className="text-[15px]">{note}</p>}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={() => { setEdit(!edit); setNote(''); }}>{edit ? 'Never mind' : 'Change password'}</Btn>
        <Btn className="flex-1" onClick={() => void signOut()}>Sign out</Btn>
      </div>
    </Panel>
  );
}
