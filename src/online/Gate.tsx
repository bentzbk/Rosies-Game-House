import React, { useEffect, useRef, useState } from 'react';
import { rosieSprite } from '../map/art';
import { householdPass } from '../shared/household';
import { chooseLang, lang, t } from '../shared/kidsMode';
import { usesHomeLists } from '../shared/testCopy';
import { appScript, cleanHere, fetchExtras, mine, nowAccepting, session, signedElsewhere, stayedOut, useMe } from './api';
import { Pending, SignIn } from './SignIn';
import { Btn, Page, Panel } from './ui';

/** English or Hebrew, each in its own letters. */
export function Languages() {
  return (
    <div role="group" aria-label={t('Language', 'שפה')} className="grid grid-cols-2 gap-2">
      {([['en', 'English'], ['he', 'עברית']] as const).map(([l, name]) => <Btn key={l} lang={l} on={lang() === l} aria-pressed={lang() === l} onClick={() => chooseLang(l)}>{name}</Btn>)}
    </div>
  );
}

function Rosie() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { ref.current?.getContext('2d')?.drawImage(rosieSprite('down', 'a'), 0, 0); }, []);
  return <canvas ref={ref} width={16} height={16} aria-hidden="true" className="mx-auto w-[96px] h-[96px]" style={{ imageRendering: 'pixelated' }} />;
}

/**
 * The front door. Nothing of the house shows until someone is signed in with Google and was let in once by Ben, Shay or an admin.
 * The answer is kept on the device with the sign-in, so the house also opens without a connection. The server decides again with
 * every call: a removed or blocked account loses its place here as soon as the phone is online.
 */
export function Gate({ children }: { children: React.ReactNode }) {
  const me = useMe(), ok = me?.standing === 'ok';
  // Signed in to the home lists on this phone already: the same Google account opens the house
  const [joining, setJoining] = useState(() => !session() && !stayedOut() && usesHomeLists() && !!appScript());
  useEffect(() => {
    if (!joining) return;
    let dead = false;
    const done = () => { if (!dead) { signedElsewhere(); setJoining(false); } };
    const limit = window.setTimeout(done, 10_000);
    (appScript()?.join(householdPass()) ?? Promise.resolve()).then(done, done);
    return () => { dead = true; window.clearTimeout(limit); };
  }, [joining]);
  useEffect(() => {
    if (!ok) return;
    const look = () => { if (!document.hidden && navigator.onLine) mine().catch(() => {}); };
    look();
    const x = window.setInterval(look, 60_000);
    window.addEventListener('online', look); document.addEventListener('visibilitychange', look);
    return () => { window.clearInterval(x); window.removeEventListener('online', look); document.removeEventListener('visibilitychange', look); };
  }, [ok, me?.id]);
  // A game picks its texts when it opens, so for an owner who lands straight in one it waits a moment for theirs
  const [ready, setReady] = useState(() => !me?.owner || cleanHere() || !navigator.onLine || !/^#\/play\//.test(window.location.hash));
  useEffect(() => {
    if (ready) return;
    const go = () => setReady(true), limit = window.setTimeout(go, 2500);
    void fetchExtras().then(go);
    return () => window.clearTimeout(limit);
  }, [ready]);
  const invited = /^#\/t\/([a-z0-9]{12})$/.exec(window.location.hash)?.[1];
  // whoever came for a friend's game goes straight into it after the yes
  useEffect(() => { if (me?.standing === 'new' && invited) nowAccepting(invited); }, [me?.standing, invited]);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const f = () => setOnline(navigator.onLine); window.addEventListener('online', f); window.addEventListener('offline', f); return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); }; }, []);
  if (ok) return ready ? <>{children}</> : <div className="gb-screen min-h-[100dvh]" />;
  return (
    <Page title="" plain>
      <Rosie />
      <h1 className="font-arcade text-[16px] leading-relaxed text-center">{t("ROSIE'S GAME HOUSE", 'בית המשחקים של רוזי')}</h1>
      {joining ? <Panel><p role="status">{t('One moment…', 'רק רגע…')}</p></Panel> : me ? <Pending /> : (
        <>
          <SignIn why={invited ? t('A friend sent you a game. Sign in with Google to join it. The first time, Ben or Shay has to say yes, and then you go straight in.', 'הזמינו אותך למשחק. נכנסים עם Google ומצטרפים. בפעם הראשונה בן או שי צריכים לאשר, ואז נכנסים ישר למשחק.')
            : t('Sign in with Google to come in. The first time, Ben or Shay has to say yes. After that the house is always open to you.', 'נכנסים עם Google. בפעם הראשונה בן או שי צריכים לאשר, ומאז הבית תמיד פתוח בשבילך.')} />
          {!online && <Panel><p>{t("You're offline. Signing in needs a connection.", 'אין חיבור לאינטרנט. כדי להיכנס צריך חיבור.')}</p></Panel>}
        </>
      )}
      <Languages />
    </Page>
  );
}
