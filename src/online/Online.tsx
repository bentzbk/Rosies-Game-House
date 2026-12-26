import React, { useEffect, useState } from 'react';
import { appScript, newTable, rename, session, signOut, useGames } from './api';
import { Pending, SignIn } from './SignIn';
import { MINUTES, type GameRow, type Kind } from './protocol';
import { Btn, Oops, Page, Panel, Pick } from './ui';

const go = (hash: string) => { window.location.hash = hash; };
export const KIND: Record<Kind, string> = { chess: 'Chess', slugs: 'Slugs' };
const MAPS: [string, string][] = [['bathroom', 'Bathroom'], ['kitchen', 'Kitchen'], ['living-room', 'Living room'], ['yard', 'Yard']];
const ONLINE_KINDS: Kind[] = ['chess', 'slugs'];

/** #/online: your games, and a new one. */
export default function Online({ kind }: { kind: Kind | null }) {
  const { me, games, asks, error } = useGames(15_000);
  if (!me) {
    return (
      <Page title="PLAY ONLINE" onBack={() => go('#/')}>
        <SignIn why="Sign in to play a friend on another phone, live or a turn at a time." />
        <Panel><p>As a guest you can still play every game in the house on this device.</p><Btn onClick={() => go('#/')}>Keep playing as a guest</Btn></Panel>
      </Page>
    );
  }
  if (me.standing !== 'ok') return <Page title="PLAY ONLINE" onBack={() => go('#/')}><Pending /><Panel><p>You can play every game in the house on this device meanwhile.</p><Btn onClick={() => go('#/')}>Go to the map</Btn></Panel></Page>;
  const now = games?.filter((g) => g.phase !== 'over') ?? [], done = games?.filter((g) => g.phase === 'over').slice(0, 12) ?? [];
  return (
    <Page title="PLAY ONLINE" onBack={() => go('#/')}>
      <Oops>{error && <span className="text-[#ffb3c1]">{error}</span>}</Oops>
      {asks > 0 && <Panel><p>{asks === 1 ? 'Someone is' : `${asks} people are`} asking to play.</p><Btn main onClick={() => go('#/players')}>See who</Btn></Panel>}
      {now.length > 0 && <Panel><h2 className="font-arcade text-[10px]">YOUR GAMES</h2><List games={now} /></Panel>}
      <NewGame first={kind} />
      {done.length > 0 && <Panel><h2 className="font-arcade text-[10px]">FINISHED</h2><List games={done} /></Panel>}
      <Alerts />
      <Account name={me.name} admin={me.admin} />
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

/** Alerts on this phone when it's your turn. Only the installed app can do that, so the plain web page shows nothing. */
function Alerts() {
  const [, again] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const f = () => again((n) => n + 1), s = session();
    window.addEventListener('gamehouse', f);
    if (s) void appScript()?.alerts.mend('turns', s.token);
    return () => window.removeEventListener('gamehouse', f);
  }, []);
  const a = appScript()?.alerts, how = a?.state('turns');
  if (!a || !how || how === 'no') return null;
  const flip = async () => {
    const s = session();
    if (!s) return;
    setBusy(true); setErr('');
    try { await (how === 'on' ? a.off('turns', s.token) : a.on('turns', s.token)); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Panel>
      <h2 className="font-arcade text-[10px]">ALERTS</h2>
      {how === 'install' ? <p>To get an alert when it's your turn, add the app first: tap Share, then Add to Home Screen.</p>
        : how === 'blocked' ? <p>Alerts are blocked. Allow notifications for this app in your phone settings.</p>
          : <><p>{how === 'on' ? "This device tells you when it's your turn." : "Get an alert on this device when it's your turn."}</p><Btn disabled={busy} onClick={() => void flip()}>{busy ? 'One moment…' : how === 'on' ? 'Turn alerts off' : 'Turn alerts on'}</Btn></>}
      <Oops>{err}</Oops>
    </Panel>
  );
}

function Account({ name, admin }: { name: string; admin: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await rename(draft!); setDraft(null); setErr(''); } catch (x) { setErr((x as Error).message); }
  };
  return (
    <Panel>
      <p>Signed in as <b>{name}</b></p>
      {draft !== null && (
        <form onSubmit={(e) => void save(e)} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">The name other players see
            <input className="w-full min-h-11 px-3 py-2 bg-white border-[3px] border-[#1c1a30] text-[17px] text-[#1c1a30]" name="nickname" autoComplete="nickname" maxLength={20} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </label>
          <Oops>{err}</Oops>
          <Btn main type="submit">Save name</Btn>
        </form>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={() => { setDraft(draft === null ? name : null); setErr(''); }}>{draft === null ? 'Change name' : 'Never mind'}</Btn>
        <Btn className="flex-1" onClick={() => void signOut()}>Sign out</Btn>
      </div>
      {admin && <Btn onClick={() => go('#/players')}>Who can play</Btn>}
      <a className="underline text-[15px]" href="privacy.html">What we keep about players</a>
    </Panel>
  );
}
