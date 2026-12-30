import React, { useEffect, useRef, useState } from 'react';
import { GAMES } from '../games/registry';
import { useApp } from '../online/Alerts';
import { cleanHere, rename, session, setCleanHere, signOut, useMe, type AlertKind } from '../online/api';
import { Languages } from '../online/Gate';
import { Btn, Head, Oops, Page, Panel } from '../online/ui';
import { household, householdPass, householdSignIn } from '../shared/household';
import { lang, t } from '../shared/kidsMode';
import { load, save } from '../shared/storage';
import { usesHomeLists } from '../shared/testCopy';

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
  const [home, setHome] = useState<string | null | undefined>(me?.owner || usesHomeLists() ? undefined : null);
  useEffect(() => { if ((app?.kept || app?.build) && (me?.owner || usesHomeLists())) household().then(setHome).catch(() => setHome(null)); else setHome(null); }, [app?.kept, me?.owner]);
  return (
    <Page title={t('SETTINGS', 'הגדרות')} onBack={() => { window.location.hash = '#/'; }} back={t('HOUSE', 'הבית')}>
      <Panel><Head>{lang() === 'he' ? 'שפה · LANGUAGE' : 'LANGUAGE · שפה'}</Head><Languages /></Panel>
      <Account home={home} onHome={setHome} />
      <Alerts admin={!!me?.admin} home={!!home && usesHomeLists()} />
      {me?.owner && <Version />}
      {!!home && usesHomeLists() && 'geolocation' in navigator && <Place />}
      <Sound />
      {app && (
        <Panel>
          <Head>{t('THIS APP', 'האפליקציה')}</Head>
          <p>{app.kept ? t('Everything is kept on this device and opens without a connection. New versions arrive by themselves.', 'הכול שמור על המכשיר ונפתח גם בלי חיבור. גרסאות חדשות מגיעות מעצמן.') : t('Getting the offline copy ready…', 'מכינים עותק שעובד בלי חיבור…')}</p>
          {app.canInstall && <Btn main onClick={() => void app.install()}>{t('Install the app', 'להתקין את האפליקציה')}</Btn>}
          {!app.installed && app.apple && <p>{t('To install it on an iPhone, tap Share, then Add to Home Screen.', 'כדי להתקין באייפון, לוחצים על שיתוף ואז על הוספה למסך הבית.')}</p>}
          {app.build && <p className="text-[15px] opacity-80">{t('Version', 'גרסה')} <bdi>{app.build}</bdi></p>}
        </Panel>
      )}
    </Page>
  );
}

/** For Ben and Shay only. Everyone else has the clean version and never hears of another. */
function Version() {
  const [clean, setClean] = useState(cleanHere);
  return (
    <Panel>
      <Head>{t('YOUR VERSION', 'הגרסה שלכם')}</Head>
      <Switch label={t('Clean version on this phone', 'גרסה נקייה בטלפון הזה')} note={t('For when children or guests play on it. Off: the two of you see your own jokes.', 'לזמן שילדים או אורחים משחקים בו. כשזה כבוי, אתם רואים את הבדיחות שלכם.')} on={clean} onFlip={(yes) => { setCleanHere(yes); setClean(yes); }} />
    </Panel>
  );
}

function Account({ home, onHome }: { home: string | null | undefined; onHome: (email: string | null) => void }) {
  const me = useMe(), app = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await f(); } catch (e) { setErr(/popup-closed|cancelled/.test(String((e as { code?: string }).code)) ? t('You closed Google before it was done.', 'החלון של Google נסגר לפני הסוף.') : (e as Error).message); } setBusy(false); };
  // Ben and Shay's lists keep a sign-in of their own
  const lists = () => run(async () => { await householdSignIn(); onHome(await household()); window.location.href = 'home/'; });
  const out = () => run(async () => { await signOut(); if (home || usesHomeLists()) window.location.href = 'home/#signout'; else window.location.hash = '#/'; });
  if (!me) return null;
  return (
    <Panel>
      <Head>{t('ACCOUNT', 'חשבון')}</Head>
      <p>{t('You play as', 'השם שלך במשחק:')} <b>{me.name}</b></p>
      {home && <p className="break-words">{t('The phone is signed in as', 'הטלפון מחובר לחשבון')} <b><bdi>{home}</bdi></b></p>}
      {draft !== null && (
        <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await rename(draft); setDraft(null); }); }} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">{t('The name other players see', 'השם ששאר השחקנים רואים')}
            <input className="w-full min-h-11 px-3 py-2 bg-white border-[3px] border-[#1c1a30] text-[17px] text-[#1c1a30]" dir="auto" name="nickname" autoComplete="nickname" maxLength={20} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </label>
          <Btn main type="submit" disabled={busy}>{t('Save name', 'לשמור את השם')}</Btn>
        </form>
      )}
      {me.owner && home === null && app && !app.test && <Btn main disabled={busy} onClick={() => void lists()}>{busy ? t('One moment…', 'רק רגע…') : t('Sign in to your lists', 'כניסה לרשימות שלכם')}</Btn>}
      <Oops>{err}</Oops>
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={() => { setDraft(draft === null ? me.name : null); setErr(''); }}>{draft === null ? t('Change name', 'לשנות שם') : t('Never mind', 'ביטול')}</Btn>
        <Btn className="flex-1" disabled={busy} onClick={() => void out()}>{t('Sign out', 'יציאה מהחשבון')}</Btn>
      </div>
      {me.admin && <Btn onClick={() => { window.location.hash = '#/players'; }}>{t('Users', 'משתמשים')}</Btn>}
      <a className="underline text-[15px]" href="privacy.html">{t('What we keep about players', 'איזה מידע נשמר על שחקנים')}</a>
    </Panel>
  );
}

const KINDS: { id: AlertKind; label: string; half: 'player' | 'home' | 'admin' }[] = [
  { id: 'asks', label: t('Someone new asks to come in', 'בקשת כניסה חדשה'), half: 'admin' },
  { id: 'turns', label: t('Your turn in a game', 'התור שלך במשחק'), half: 'player' }, { id: 'live', label: t('A friend waiting in a live game', 'מחכים לך במשחק חי'), half: 'player' },
  { id: 'shopping', label: t('New things on the shopping list', 'דברים חדשים ברשימת הקניות'), half: 'home' }, { id: 'hearts', label: t('Hearts', 'לבבות'), half: 'home' },
];
/** One switch for this device, and under it what it is for. Hearts and shopping are only there for the household, new people only for the admins. */
function Alerts({ admin, home }: { admin: boolean; home: boolean }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const mine = KINDS.filter((k) => (k.half === 'home' ? home : k.half === 'admin' ? admin : true));
  useEffect(() => { const s = session(); if (s) void app?.alerts.mend('player', s.token); if (home) void app?.alerts.mend('home', householdPass); }, [home]);
  const how = app?.alerts.state() ?? 'no', on = how === 'on', kinds = app?.alerts.kinds;
  const set = async (change: { on?: boolean; kinds?: Partial<Record<AlertKind, boolean>> }) => {
    const s = session();
    setBusy(true); setErr('');
    try { await app!.alerts.set(change, { ...(s ? { player: s.token } : {}), ...(home ? { home: householdPass } : {}) }); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  // the switch can't be on with nothing chosen
  const flip = (id: AlertKind, yes: boolean) => void set({ kinds: { [id]: yes }, ...(!yes && !mine.some((k) => k.id !== id && kinds?.[k.id]) ? { on: false } : {}) });
  const all = (yes: boolean) => void set({ on: yes, ...(yes && !mine.some((k) => kinds?.[k.id]) ? { kinds: Object.fromEntries(mine.map((k) => [k.id, true])) } : {}) });
  return (
    <Panel>
      <Head>{t('ALERTS', 'התראות')}</Head>
      {how === 'no' ? <p>{app ? t("This browser can't show alerts.", 'הדפדפן הזה לא יכול להציג התראות.') : t('Alerts come with the installed app.', 'ההתראות מגיעות עם האפליקציה המותקנת.')}</p>
          : how === 'install' ? <p>{t('Add the app to your home screen first: tap Share, then Add to Home Screen. Then turn alerts on here.', 'קודם מוסיפים את האפליקציה למסך הבית: לוחצים על שיתוף ואז על הוספה למסך הבית. אחר כך מפעילים כאן את ההתראות.')}</p>
            : how === 'blocked' ? <p>{t("Alerts are blocked. Allow notifications for this app in your phone's settings, then come back.", 'ההתראות חסומות. מאשרים התראות לאפליקציה הזאת בהגדרות הטלפון, וחוזרים לכאן.')}</p>
              : (
                <>
                  <Switch label={t('Alerts on this phone', 'התראות בטלפון הזה')} on={on} disabled={busy} onFlip={all} />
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
    }, (e) => { setBusy(false); setErr(e.code === 1 ? t("Location is blocked for this app. Allow it in your phone's settings, then come back.", 'המיקום חסום לאפליקציה הזאת. מאשרים אותו בהגדרות הטלפון, וחוזרים לכאן.') : t("This phone couldn't find where it is. Try again in a moment.", 'הטלפון לא הצליח למצוא את המיקום. אפשר לנסות שוב בעוד רגע.')); }, { maximumAge: 1_800_000, timeout: 15_000 });
  };
  return (
    <Panel>
      <Head>{t('WEATHER', 'מזג אוויר')}</Head>
      <Switch label={t("Use this phone's location", 'לפי המיקום של הטלפון')} note={t('Off: the weather is for your place on a trip, or home.', 'כבוי: מזג האוויר הוא לפי היעד בטיול, או לפי הבית.')} on={on} disabled={busy} onFlip={flip} />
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
      <Head>{t('SOUND', 'צלילים')}</Head>
      <Switch label={t('Sound in the games', 'צלילים במשחקים')} note={mixed ? t('Off in some games. Each game has its own button too.', 'כבויים בחלק מהמשחקים. יש גם כפתור בכל משחק.') : t('Each game has its own button too.', 'יש גם כפתור בכל משחק.')} on={on} onFlip={(yes) => { for (const id of ids.current) save(id, 'muted', !yes); setOn(yes); setMixed(false); }} />
      {mixed && <Btn onClick={() => { for (const id of ids.current) save(id, 'muted', false); setOn(true); setMixed(false); }}>{t('Turn it on in all of them', 'להפעיל בכולם')}</Btn>}
    </Panel>
  );
}
