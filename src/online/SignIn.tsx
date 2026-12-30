import React, { useEffect, useState } from 'react';
import { t } from '../shared/kidsMode';
import { backFromGoogle, goToGoogle, linkTo, mine, signOut, useMe, wentFrom } from './api';
import { Btn, Oops, Page, Panel, WhatsApp } from './ui';

const G = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

/** The only way in: Google's own page. Nothing is typed here. */
export function SignIn({ why }: { why: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // Coming back with the browser's back button shows this page as it was left
  useEffect(() => { const f = () => setBusy(false); window.addEventListener('pageshow', f); return () => window.removeEventListener('pageshow', f); }, []);
  const go = () => { setBusy(true); setErr(''); goToGoogle().catch((e) => { setErr((e as Error).message); setBusy(false); }); };
  return (
    <Panel>
      <p>{why}</p>
      <button type="button" onClick={go} disabled={busy} className="min-h-12 px-4 py-2 flex items-center justify-center gap-3 bg-white text-[#1f1f1f] border-2 border-[#1c1a30] text-[17px] disabled:opacity-60" style={{ fontFamily: 'Roboto, Arial, sans-serif' }}>
        <G />{busy ? t('Opening Google…', 'פותחים את Google…') : t('Sign in with Google', 'כניסה עם Google')}
      </button>
      <Oops>{err}</Oops>
      <p className="text-[15px] opacity-80">{t("Ben, Shay and the admins they choose see your Google name and email. Other players only see the name you play under.", 'בן, שי והמנהלים שהם בוחרים רואים את השם והמייל שלך ב־Google. שאר השחקנים רואים רק את השם שלך במשחק.')} <a className="underline" href="privacy.html">{t('What we keep', 'איזה מידע נשמר')}</a></p>
    </Panel>
  );
}

/** #/signed/<code>: Google has sent this person back. */
export function Signed({ code }: { code: string }) {
  const [err, setErr] = useState('');
  useEffect(() => {
    let dead = false;
    backFromGoogle(code).then((hash) => { if (!dead) window.location.replace(hash); }).catch((e) => { if (!dead) setErr((e as Error).message); });
    return () => { dead = true; };
  }, [code]);
  return <Page title={t('SIGN IN', 'כניסה')}><Panel>{err ? <><p>{err}</p><Btn main onClick={() => window.location.replace(wentFrom())}>{t('Back', 'חזרה')}</Btn></> : <p>{t('Signing you in…', 'נכנסים…')}</p>}</Panel></Page>;
}

/** Signed in, but not let in yet. Notices the yes by itself. */
export function Pending() {
  const me = useMe();
  const isNew = me?.standing === 'new';
  useEffect(() => {
    if (!isNew) return;
    const look = () => { if (!document.hidden) mine().catch(() => {}); };
    look();
    const x = window.setInterval(look, 8000);
    document.addEventListener('visibilitychange', look);
    return () => { window.clearInterval(x); document.removeEventListener('visibilitychange', look); };
  }, [isNew]);
  if (!me || me.standing === 'ok') return null;
  return (
    <Panel>
      {isNew ? (
        <>
          <h2 role="status" className="text-[21px] leading-tight">{t(`Hi ${me.name}, you're waiting for a yes.`, `היי ${me.name}, מחכים לאישור.`)}</h2>
          <p>{t('Ben and Shay can see that you asked. Once one of them says yes, the house opens here by itself.', 'בן ושי רואים שביקשת להיכנס. ברגע שאחד מהם יאשר, הבית ייפתח כאן מעצמו.')}</p>
          <p>{t('You can close this page and open the same link later. You only need the yes once.', 'אפשר לסגור את הדף ולפתוח את אותו קישור אחר כך. צריך אישור רק פעם אחת.')}</p>
          <WhatsApp text={t(`I'd like to play in Rosie's Game House. I signed in as ${me.name}. You can say yes here:`, `אני רוצה לשחק בבית המשחקים של רוזי. נכנסתי בשם ${me.name}. אפשר לאשר כאן:`)} link={linkTo('#/players')} label={t('Remind them on WhatsApp', 'תזכורת בוואטסאפ')} />
        </>
      ) : <><h2 className="text-[21px] leading-tight">{t("This account can't come in.", 'אי אפשר להיכנס עם החשבון הזה.')}</h2><p>{t(`You're signed in as ${me.name}. If that's a mistake, ask Ben or Shay.`, `נכנסת בשם ${me.name}. אם זו טעות, אפשר לפנות אל בן או שי.`)}</p></>}
      <Btn onClick={() => void signOut()}>{isNew ? t('Use another account', 'כניסה עם חשבון אחר') : t('Sign out', 'יציאה מהחשבון')}</Btn>
    </Panel>
  );
}
