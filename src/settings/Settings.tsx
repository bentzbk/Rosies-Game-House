import React, { useEffect, useRef, useState } from 'react';
import { GAMES } from '../games/registry';
import { useApp } from '../online/Alerts';
import { rename, session, signOut, useMe, type AlertKind } from '../online/api';
import { Pending, SignIn } from '../online/SignIn';
import { Btn, Oops, Page, Panel } from '../online/ui';
import { household, householdPass, householdSignIn } from '../shared/household';
import { load, save } from '../shared/storage';
import { usesHomeLists } from '../shared/testCopy';

const Head = ({ children }: { children: React.ReactNode }) => <h2 className="font-arcade text-[10px]">{children}</h2>;

function Switch({ label, note, on, disabled, onFlip, small }: { label: string; note?: string; on: boolean; disabled?: boolean; onFlip: (on: boolean) => void; small?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onFlip(!on)} className={`min-h-11 w-full flex items-center gap-3 text-start disabled:opacity-50 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#2a3570] ${small ? 'ps-3' : ''}`}>
      <span className="flex-1 min-w-0"><b className={small ? 'font-normal' : ''}>{label}</b>{note && <span className="block text-[15px] opacity-80">{note}</span>}</span>
      <span aria-hidden="true" className="relative shrink-0 w-[52px] h-[28px] border-[3px] border-[#1c1a30]" style={{ background: on ? '#58a038' : '#c9c3ad' }}><span className="absolute top-[2px] w-[18px] h-[18px] bg-[#faf6e6] border-2 border-[#1c1a30]" style={{ insetInlineStart: on ? 25 : 2, transition: 'inset-inline-start .12s' }} /></span>
    </button>
  );
}

/** #/settings: the one place for all of them, for the house and for the phone in it. */
export default function Settings() {
  const app = useApp(), me = useMe();
  // the home lists' sign-in: undefined while it is being looked up
  const [home, setHome] = useState<string | null | undefined>(usesHomeLists() ? undefined : null);
  useEffect(() => { if (app?.kept || app?.build) household().then(setHome).catch(() => setHome(null)); else setHome(null); }, [app?.kept]);
  return (
    <Page title="SETTINGS" onBack={() => { window.location.hash = '#/'; }} back="HOUSE">
      <Account home={home} onHome={setHome} />
      {me && me.standing !== 'ok' && <Pending />}
      <Alerts player={me?.standing === 'ok'} home={!!home && usesHomeLists()} />
      {!!home && usesHomeLists() && 'geolocation' in navigator && <Place />}
      <Sound />
      <Panel>
        <Head>LANGUAGE</Head>
        <p>The house speaks English. The kids' version is in Hebrew, with the kids' games only.</p>
        <Btn onClick={() => window.location.assign('?kids=1#/')}>Open the kids' version</Btn>
      </Panel>
      {app && (
        <Panel>
          <Head>THIS APP</Head>
          <p>{app.kept ? 'Everything is kept on this device and opens without a connection. New versions arrive by themselves.' : 'Getting the offline copy ready…'}</p>
          {app.canInstall && <Btn main onClick={() => void app.install()}>Install the app</Btn>}
          {!app.installed && app.apple && <p>To install it on an iPhone, tap Share, then Add to Home Screen.</p>}
          {app.build && <p className="text-[15px] opacity-80">Version {app.build}</p>}
        </Panel>
      )}
    </Page>
  );
}

function Account({ home, onHome }: { home: string | null | undefined; onHome: (email: string | null) => void }) {
  const me = useMe(), app = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await f(); } catch (e) { setErr(/popup-closed|cancelled/.test(String((e as { code?: string }).code)) ? 'You closed Google before it was done.' : (e as Error).message); } setBusy(false); };
  // Ben and Shay: one sign-in for the phone's lists and for playing online
  const both = () => run(async () => { await householdSignIn(); onHome(await household()); await app?.join(householdPass()); window.location.href = 'home/'; });
  const out = () => run(async () => { if (me) await signOut(); if (home) window.location.href = 'home/#signout'; });
  if (!me && !home) {
    return (
      <>
        <Panel>
          <Head>ACCOUNT</Head>
          <p>You're a guest. Every game in the house works without signing in.</p>
          {app && !app.test && <><p><b>Ben and Shay:</b> one sign-in opens the phone and online play.</p><Btn main disabled={busy || home === undefined} onClick={() => void both()}>{busy ? 'One moment…' : 'Sign in with Google'}</Btn><Oops>{err}</Oops></>}
        </Panel>
        <SignIn why="Friends sign in here to play online." />
      </>
    );
  }
  return (
    <Panel>
      <Head>ACCOUNT</Head>
      {me ? <p>You play online as <b>{me.name}</b></p> : home && <p>Not signed in for online play yet. Opening the phone does that.</p>}
      {home && <p className="break-words">The phone is signed in as <b>{home}</b></p>}
      {me && draft !== null && (
        <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await rename(draft); setDraft(null); }); }} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">The name other players see
            <input className="w-full min-h-11 px-3 py-2 bg-white border-[3px] border-[#1c1a30] text-[17px] text-[#1c1a30]" name="nickname" autoComplete="nickname" maxLength={20} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </label>
          <Btn main type="submit" disabled={busy}>Save name</Btn>
        </form>
      )}
      <Oops>{err}</Oops>
      <div className="flex gap-2">
        {me && <Btn className="flex-1" onClick={() => { setDraft(draft === null ? me.name : null); setErr(''); }}>{draft === null ? 'Change name' : 'Never mind'}</Btn>}
        <Btn className="flex-1" disabled={busy} onClick={() => void out()}>Sign out</Btn>
      </div>
      {me?.admin && <Btn onClick={() => { window.location.hash = '#/players'; }}>Who can play</Btn>}
      <a className="underline text-[15px]" href="privacy.html">What we keep about players</a>
    </Panel>
  );
}

const KINDS: { id: AlertKind; label: string; half: 'player' | 'home' }[] = [
  { id: 'turns', label: "Your turn in a game", half: 'player' }, { id: 'live', label: 'A friend waiting in a live game', half: 'player' },
  { id: 'shopping', label: 'New things on the shopping list', half: 'home' }, { id: 'hearts', label: 'Hearts', half: 'home' },
];
/** One switch for this device, and under it what it is for. Hearts and shopping are only there for the household. */
function Alerts({ player, home }: { player: boolean; home: boolean }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const mine = KINDS.filter((k) => (k.half === 'home' ? home : player));
  useEffect(() => { const s = session(); if (player && s) void app?.alerts.mend('player', s.token); if (home) void app?.alerts.mend('home', householdPass); }, [player, home]);
  const how = app?.alerts.state() ?? 'no', on = how === 'on', kinds = app?.alerts.kinds;
  const set = async (change: { on?: boolean; kinds?: Partial<Record<AlertKind, boolean>> }) => {
    const s = session();
    setBusy(true); setErr('');
    try { await app!.alerts.set(change, { ...(player && s ? { player: s.token } : {}), ...(home ? { home: householdPass } : {}) }); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  // the switch can't be on with nothing chosen
  const flip = (id: AlertKind, yes: boolean) => void set({ kinds: { [id]: yes }, ...(!yes && !mine.some((k) => k.id !== id && kinds?.[k.id]) ? { on: false } : {}) });
  const all = (yes: boolean) => void set({ on: yes, ...(yes && !mine.some((k) => kinds?.[k.id]) ? { kinds: Object.fromEntries(mine.map((k) => [k.id, true])) } : {}) });
  return (
    <Panel>
      <Head>ALERTS</Head>
      {!mine.length ? <p>Sign in first, and this phone can tell you when it's your turn.</p>
        : how === 'no' ? <p>{app ? "This browser can't show alerts." : 'Alerts come with the installed app.'}</p>
          : how === 'install' ? <p>Add the app to your home screen first: tap Share, then Add to Home Screen. Then turn alerts on here.</p>
            : how === 'blocked' ? <p>Alerts are blocked. Allow notifications for this app in your phone's settings, then come back.</p>
              : (
                <>
                  <Switch label="Alerts on this phone" on={on} disabled={busy} onFlip={all} />
                  {on && <div className="flex flex-col gap-1 border-t-2 border-[#1c1a30]/20 pt-2">{mine.map((k) => <React.Fragment key={k.id}><Switch small label={k.label} on={!!kinds?.[k.id]} disabled={busy} onFlip={(yes) => flip(k.id, yes)} /></React.Fragment>)}</div>}
                </>
              )}
      <Oops>{err}</Oops>
    </Panel>
  );
}

/** The phone's weather (home/2-index.html): it follows the trip or home, or this device once someone says so. The spot is rounded and stays here. */
function Place() {
  const [on, setOn] = useState(() => localStorage.getItem('gh-where') === 'me');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const flip = (yes: boolean) => {
    setErr('');
    if (!yes) { localStorage.removeItem('gh-where'); localStorage.removeItem('gh-spot'); setOn(false); return; }
    const near = (n: number) => Math.round(n * 10) / 10;
    setBusy(true);
    navigator.geolocation.getCurrentPosition((p) => {
      localStorage.setItem('gh-where', 'me'); localStorage.setItem('gh-spot', JSON.stringify([near(p.coords.latitude), near(p.coords.longitude)]));
      setBusy(false); setOn(true);
    }, (e) => { setBusy(false); setErr(e.code === 1 ? "Location is blocked for this app. Allow it in your phone's settings, then come back." : "This phone couldn't find where it is. Try again in a moment."); }, { maximumAge: 1_800_000, timeout: 15_000 });
  };
  return (
    <Panel>
      <Head>WEATHER</Head>
      <Switch label="Use this phone's location" note="Off: the weather is for your place on a trip, or home." on={on} disabled={busy} onFlip={flip} />
      <Oops>{err}</Oops>
    </Panel>
  );
}

/** Every game remembers its own sound; this sets them all at once. */
function Sound() {
  const ids = useRef(GAMES.map((g) => g.id));
  const quiet = () => ids.current.every((id) => load<boolean>(id, 'muted', false));
  const some = () => ids.current.some((id) => load<boolean>(id, 'muted', false));
  const [on, setOn] = useState(() => !quiet());
  const [mixed, setMixed] = useState(() => !quiet() && some());
  return (
    <Panel>
      <Head>SOUND</Head>
      <Switch label="Sound in the games" note={mixed ? 'Off in some games. Each game has its own button too.' : 'Each game has its own button too.'} on={on} onFlip={(yes) => { for (const id of ids.current) save(id, 'muted', !yes); setOn(yes); setMixed(false); }} />
      {mixed && <Btn onClick={() => { for (const id of ids.current) save(id, 'muted', false); setOn(true); setMixed(false); }}>Turn it on in all of them</Btn>}
    </Panel>
  );
}
