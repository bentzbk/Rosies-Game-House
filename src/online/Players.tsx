import React, { useEffect, useState } from 'react';
import { isHebrew, t } from '../shared/kidsMode';
import { accounts, decide, useMe } from './api';
import type { Account, Decision } from './protocol';
import { Btn, Head, Oops, Page, Panel, ShareLink } from './ui';

const day = (at: number) => {
  const d = new Date(at), days = Math.round((new Date(new Date().toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days === 0 ? t('today', 'היום') : days === 1 ? t('yesterday', 'אתמול') : d.toLocaleDateString(isHebrew() ? 'he-IL' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** #/players: the Users tab. Everyone who ever signed in, and who may come in. The server gives it to nobody but the admins and checks every decision again. */
export default function Players() {
  const me = useMe();
  const [list, setList] = useState<Account[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState<{ id: string; what: Decision } | null>(null);
  const admin = !!me?.admin, owner = !!me?.owner;
  useEffect(() => {
    if (!admin) return;
    let dead = false;
    const look = () => { if (!document.hidden) accounts().then((l) => { if (!dead) { setList(l); setErr(''); } }).catch((e) => { if (!dead) setErr(e.message); }); };
    look();
    const x = window.setInterval(look, 15_000);
    document.addEventListener('visibilitychange', look);
    return () => { dead = true; window.clearInterval(x); document.removeEventListener('visibilitychange', look); };
  }, [admin]);
  const act = async (a: Account, what: Decision) => { setBusy(a.id); setSure(null); setErr(''); try { setList(await decide(a.id, what)); } catch (e) { setErr((e as Error).message); } setBusy(''); };

  const home = () => { window.location.hash = '#/'; };
  const title = t('USERS', 'משתמשים'), back = t('HOUSE', 'הבית');
  if (!admin) return <Page title={title} onBack={home} back={back}><Panel><p>{t("Only the house's admins can see this page.", 'רק מנהלי הבית רואים את הדף הזה.')}</p></Panel></Page>;

  const B = ({ a, what, ask, main, children }: { a: Account; what: Decision; ask?: boolean; main?: boolean; children: React.ReactNode }) => <Btn className="flex-1 whitespace-nowrap" main={main} disabled={busy === a.id} onClick={() => (ask ? setSure({ id: a.id, what }) : void act(a, what))}>{children}</Btn>;
  const row = (a: Account, buttons: React.ReactNode) => {
    const facts = [
      a.owner ? t('Owner', 'בעלי הבית') : a.admin ? t('Admin', 'ניהול') : '',
      a.id === me!.id ? t("That's you", 'החשבון שלך') : '',
      a.name !== a.google ? t(`Plays as ${a.name}`, `השם במשחק: ${a.name}`) : '',
      t(`Signed up ${day(a.asked)}`, `הרשמה: ${day(a.asked)}`),
      a.standing !== 'new' && a.seen - a.asked > 86_400_000 ? t(`Last here ${day(a.seen)}`, `ביקור אחרון: ${day(a.seen)}`) : '',
      a.decider && a.decided && !a.owner ? (a.standing === 'no' ? t(`Blocked by ${a.decider} ${day(a.decided)}`, `חסימה: ${a.decider}, ${day(a.decided)}`) : t(`Allowed by ${a.decider} ${day(a.decided)}`, `אישור: ${a.decider}, ${day(a.decided)}`)) : '',
    ].filter(Boolean);
    return (
      <li key={a.id} className="flex flex-col gap-2 border-t-2 border-[#1c1a30]/20 pt-3 first:border-0 first:pt-0" aria-busy={busy === a.id}>
        <div><b className="block break-words" dir="auto">{a.google || a.name}</b><span className="block break-all text-start"><bdi>{a.email}</bdi></span>
          <span className="block text-[15px] opacity-80">{facts.join(' · ')}</span></div>
        {sure?.id === a.id ? (
          <>
            <p className="text-[15px]">{sure.what === 'no' ? t('Block them? Online games they have going end, and the other player wins.', 'לחסום? המשחקים הפתוחים ברשת ייגמרו, והצד השני ינצח.')
              : t('Remove them? Their name, email and online games go. They can sign in and ask again.', 'להסיר? השם, המייל והמשחקים ברשת יימחקו. אפשר יהיה להיכנס ולבקש שוב.')}</p>
            <div className="flex gap-2"><Btn main className="flex-1" onClick={() => void act(a, sure.what)}>{sure.what === 'no' ? t('Yes, block', 'כן, לחסום') : t('Yes, remove', 'כן, להסיר')}</Btn><Btn className="flex-1" onClick={() => setSure(null)}>{t('No', 'לא')}</Btn></div>
          </>
        ) : buttons && <div className="flex flex-wrap gap-2">{buttons}</div>}
      </li>
    );
  };
  const asks = list?.filter((a) => a.standing === 'new') ?? [], yes = list?.filter((a) => a.standing === 'ok') ?? [], no = list?.filter((a) => a.standing === 'no') ?? [];
  yes.sort((a, b) => Number(b.owner) - Number(a.owner) || Number(b.admin) - Number(a.admin) || b.asked - a.asked);
  return (
    <Page title={title} onBack={home} back={back}>
      <Oops>{err && <span className="text-[#ffb3c1]">{err}</span>}</Oops>
      {!list && !err && <Panel><p>{t('Looking…', 'טוענים…')}</p></Panel>}
      {list && (
        <Panel><Head>{t('WAITING', 'מחכים לאישור')} ({asks.length})</Head>
          {asks.length ? <ul className="flex flex-col gap-3">{asks.map((a) => row(a, <><B a={a} what="ok" main>{t('Allow', 'לאשר')}</B><B a={a} what="no" ask>{t('Block', 'לחסום')}</B></>))}</ul> : <p>{t('Nobody is waiting.', 'אין כרגע בקשות.')}</p>}
        </Panel>
      )}
      {list && (
        <Panel><Head>{t('INVITE SOMEONE', 'להזמין מישהו')}</Head>
          <p>{t('Everyone gets the same link. They sign in with Google and show up here for a yes.', 'כולם מקבלים את אותו קישור. נכנסים עם Google, והבקשה מופיעה כאן לאישור.')}</p>
          <ShareLink hash="" text={t("Come play in Rosie's Game House. Sign in with Google, and we'll let you in:", 'בואו לשחק בבית המשחקים של רוזי. נכנסים עם Google, ואנחנו מאשרים:')} />
        </Panel>
      )}
      {yes.length > 0 && (
        <Panel><Head>{t('ALLOWED', 'מאושרים')} ({yes.length})</Head>
          <ul className="flex flex-col gap-3">{yes.map((a) => row(a, a.owner || (a.admin && !owner) ? null
            : <>{owner && <B a={a} what={a.admin ? 'player' : 'admin'}>{a.admin ? t('Stop being admin', 'להסיר מהניהול') : t('Make admin', 'להפוך למנהל')}</B>}<B a={a} what="no" ask>{t('Block', 'לחסום')}</B>{owner && <B a={a} what="forget" ask>{t('Remove', 'להסיר')}</B>}</>))}</ul>
          <p className="text-[15px]">{owner ? t('Everyone here sees the games only, in the clean version. An admin can also open this page and allow or block people. Owners are the two of you, and nobody can change that.', 'כל מי שמופיע כאן רואה רק את המשחקים, בגרסה הנקייה. מנהלים יכולים גם לפתוח את הדף הזה, לאשר ולחסום. בעלי הבית הם שניכם, ואף אחד לא יכול לשנות את זה.')
            : t('You can allow and block people. Ben and Shay choose the admins.', 'אפשר לאשר ולחסום. את המנהלים בוחרים בן ושי.')}</p>
        </Panel>
      )}
      {no.length > 0 && (
        <Panel><Head>{t('BLOCKED', 'חסומים')} ({no.length})</Head>
          <ul className="flex flex-col gap-3">{no.map((a) => row(a, <><B a={a} what="ok">{t('Allow', 'לאשר')}</B>{owner && <B a={a} what="forget" ask>{t('Remove', 'להסיר')}</B>}</>))}</ul>
        </Panel>
      )}
    </Page>
  );
}
