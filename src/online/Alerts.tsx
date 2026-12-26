import React, { useEffect, useState } from 'react';
import { appScript, session } from './api';
import { Btn, Oops, Page, Panel } from './ui';

/** Alerts on this device when it's your turn. They come from the app's own script (app/app.js); without it there is nothing to show. */
const LATER = 'rg-alerts-later', WEEK = 7 * 86_400_000;
const state = () => appScript()?.alerts.state('turns') ?? 'no';
const saidLater = () => { try { return Date.now() - Number(localStorage.getItem(LATER) ?? 0) < WEEK; } catch { return false; } };
/** Whether to offer them: they could be on here, aren't, and nobody said "Not now" in the last week. */
const worthOffering = () => state() !== 'on' && state() !== 'no' && !saidLater();

function useAlerts() {
  const [, again] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { const f = () => again((n) => n + 1); window.addEventListener('gamehouse', f); return () => window.removeEventListener('gamehouse', f); }, []);
  const flip = async (on: boolean) => {
    const s = session(), a = appScript()?.alerts;
    if (!s || !a) return;
    setBusy(true); setErr('');
    try { await a[on ? 'on' : 'off']('turns', s.token); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const later = () => { try { localStorage.setItem(LATER, String(Date.now())); } catch { /* asks again next time */ } again((n) => n + 1); };
  return { how: state(), busy, err, flip, later };
}
const how2 = (how: string) => (how === 'install' ? "To get an alert when it's your turn, add the app first: tap Share, then Add to Home Screen." : 'Alerts are blocked. Allow notifications for this app in your phone settings.');

/** The offer, where people play: it goes away once alerts are on, or for a week after "Not now". */
export function AlertOffer() {
  const { how, busy, err, flip, later } = useAlerts();
  if (!worthOffering()) return null;
  return (
    <Panel>
      <h2 className="font-arcade text-[10px]">TURN ALERTS</h2>
      <p>{how === 'off' ? "Want an alert on this phone when it's your turn?" : how2(how)}</p>
      <Oops>{err}</Oops>
      <div className="flex gap-2">
        {how === 'off' && <Btn main className="flex-1" disabled={busy} onClick={() => void flip(true)}>{busy ? 'One moment…' : 'Turn alerts on'}</Btn>}
        <Btn className="flex-1" onClick={later}>Not now</Btn>
      </div>
    </Panel>
  );
}

/** Asks once, before a game by turns opens. It never comes up in the middle of one. */
export function AlertsFirst({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  const [ask] = useState(worthOffering);
  useAlerts(); // draws again when the answer changes
  if (ask && worthOffering()) return <Page title="BEFORE YOU PLAY" onBack={onBack} back="GAMES"><AlertOffer /></Page>;
  return <>{children}</>;
}

/** The switch, always at the same place under your games. */
export function AlertSwitch() {
  const { how, busy, err, flip } = useAlerts();
  useEffect(() => { const s = session(); if (s) void appScript()?.alerts.mend('turns', s.token); }, []);
  if (how === 'no' || worthOffering()) return null; // the offer above has the same button
  return (
    <Panel>
      <h2 className="font-arcade text-[10px]">TURN ALERTS</h2>
      {how === 'on' || how === 'off'
        ? <><p>{how === 'on' ? "This device tells you when it's your turn." : "Get an alert on this device when it's your turn."}</p><Btn disabled={busy} onClick={() => void flip(how === 'off')}>{busy ? 'One moment…' : how === 'on' ? 'Turn alerts off' : 'Turn alerts on'}</Btn></>
        : <p>{how2(how)}</p>}
      <Oops>{err}</Oops>
    </Panel>
  );
}
