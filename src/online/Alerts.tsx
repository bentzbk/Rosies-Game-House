import React, { useEffect, useState } from 'react';
import { householdPass } from '../shared/household';
import { usesHomeLists } from '../shared/testCopy';
import { appScript, session, type AlertState } from './api';
import { Btn, Oops, Page, Panel } from './ui';

/** The offer of turn alerts, where people play. The switches themselves are in the settings (src/settings/Settings.tsx). */
const LATER = 'rg-alerts-later', WEEK = 7 * 86_400_000;
const saidLater = () => { try { return Date.now() - Number(localStorage.getItem(LATER) ?? 0) < WEEK; } catch { return false; } };
const state = (): AlertState => appScript()?.alerts.state() ?? 'no';
/** They could be on here, aren't, and nobody said "Not now" in the last week. */
const worthOffering = () => { const s = state(); return s !== 'no' && !(s === 'on' && appScript()!.alerts.wants('turns')) && !saidLater(); };

/** Draws again when anything about the app changes: alerts, a new version, a way to install it. */
export function useApp() {
  const [, again] = useState(0);
  useEffect(() => { const f = () => again((n) => n + 1); window.addEventListener('gamehouse', f); return () => window.removeEventListener('gamehouse', f); }, []);
  return appScript();
}

/** It goes away once turn alerts are on, or for a week after "Not now". */
export function AlertOffer() {
  const app = useApp(), how = state();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { const s = session(); if (s) void app?.alerts.mend('player', s.token); }, []);
  if (!worthOffering()) return null;
  const on = async () => {
    const s = session();
    if (!s || !app) return;
    setBusy(true); setErr('');
    try { await app.alerts.set({ on: true, kinds: { turns: true, live: true } }, { player: s.token }); if (usesHomeLists()) void app.alerts.mend('home', householdPass); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const later = () => { try { localStorage.setItem(LATER, String(Date.now())); } catch { /* asks again next time */ } window.dispatchEvent(new Event('gamehouse')); };
  const can = how === 'off' || how === 'on';
  return (
    <Panel>
      <h2 className="font-arcade text-[10px]">TURN ALERTS</h2>
      <p>{can ? "Want an alert on this phone when it's your turn?" : how === 'install' ? "To get an alert when it's your turn, add the app first: tap Share, then Add to Home Screen." : 'Alerts are blocked. Allow notifications for this app in your phone settings.'}</p>
      <Oops>{err}</Oops>
      <div className="flex gap-2">
        {can && <Btn main className="flex-1" disabled={busy} onClick={() => void on()}>{busy ? 'One moment…' : 'Turn alerts on'}</Btn>}
        <Btn className="flex-1" onClick={later}>Not now</Btn>
      </div>
    </Panel>
  );
}

/** Asks once, before a game by turns opens. It never comes up in the middle of one. */
export function AlertsFirst({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  const [ask] = useState(worthOffering);
  useApp(); // draws again when the answer changes
  if (ask && worthOffering()) return <Page title="BEFORE YOU PLAY" onBack={onBack} back="GAMES"><AlertOffer /></Page>;
  return <>{children}</>;
}
