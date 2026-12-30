import React, { useEffect, useState } from 'react';
import { t } from '../shared/kidsMode';
import { householdPass } from '../shared/household';
import { usesHomeLists } from '../shared/testCopy';
import { appScript, session, type AlertState } from './api';
import { Btn, Head, Oops, Page, Panel } from './ui';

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
      <Head>{t('TURN ALERTS', 'התראות על התור שלך')}</Head>
      <p>{can ? t("Want an alert on this phone when it's your turn?", 'לקבל התראה בטלפון הזה כשמגיע התור שלך?') : how === 'install' ? t("To get an alert when it's your turn, add the app first: tap Share, then Add to Home Screen.", 'כדי לקבל התראה כשמגיע התור שלך, קודם מוסיפים את האפליקציה: לוחצים על שיתוף, ואז על הוספה למסך הבית.') : t('Alerts are blocked. Allow notifications for this app in your phone settings.', 'ההתראות חסומות. אפשר לאשר התראות לאפליקציה הזאת בהגדרות הטלפון.')}</p>
      <Oops>{err}</Oops>
      <div className="flex gap-2">
        {can && <Btn main className="flex-1" disabled={busy} onClick={() => void on()}>{busy ? t('One moment…', 'רק רגע…') : t('Turn alerts on', 'להפעיל התראות')}</Btn>}
        <Btn className="flex-1" onClick={later}>{t('Not now', 'לא עכשיו')}</Btn>
      </div>
    </Panel>
  );
}

/** Asks once, before a game by turns opens. It never comes up in the middle of one. */
export function AlertsFirst({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  const [ask] = useState(worthOffering);
  useApp(); // draws again when the answer changes
  if (ask && worthOffering()) return <Page title={t('BEFORE YOU PLAY', 'רגע לפני שמשחקים')} onBack={onBack} back={t('GAMES', 'משחקים')}><AlertOffer /></Page>;
  return <>{children}</>;
}
