import React, { useState } from 'react';
import { t } from '../shared/kidsMode';
import { AlertOffer } from './Alerts';
import { newTable, useGames } from './api';
import { MINUTES, type GameRow, type Kind } from './protocol';
import { Btn, Head, Oops, Page, Panel, Pick } from './ui';

const go = (hash: string) => { window.location.hash = hash; };
export const KIND: Record<Kind, string> = { chess: t('Chess', 'שחמט'), slugs: t('Slugs', 'חשופיות') };
const MAPS: [string, string][] = [['bathroom', t('Bathroom', 'אמבטיה')], ['kitchen', t('Kitchen', 'מטבח')], ['living-room', t('Living room', 'סלון')], ['yard', t('Yard', 'חצר')]];
const ONLINE_KINDS: Kind[] = ['chess', 'slugs'];

/** #/online: your games, and a new one. */
export default function Online({ kind }: { kind: Kind | null }) {
  const { me, games, asks, error } = useGames(15_000);
  if (!me) return null; // the front door (Gate.tsx) is closed
  const now = games?.filter((g) => g.phase !== 'over') ?? [], done = games?.filter((g) => g.phase === 'over').slice(0, 12) ?? [];
  return (
    <Page title={t('PLAY ONLINE', 'משחק ברשת')} onBack={() => go('#/')}>
      <Oops>{error && <span className="text-[#ffb3c1]">{error}</span>}</Oops>
      {asks > 0 && <Panel><p>{asks === 1 ? t('Someone is waiting for a yes.', 'יש בקשת כניסה אחת.') : t(`${asks} people are waiting for a yes.`, `יש ${asks} בקשות כניסה.`)}</p><Btn main onClick={() => go('#/players')}>{t('See who', 'לראות מי')}</Btn></Panel>}
      <AlertOffer />
      {now.length > 0 && <Panel><Head>{t('YOUR GAMES', 'המשחקים שלך')}</Head><List games={now} /></Panel>}
      <NewGame first={kind} />
      {done.length > 0 && <Panel><Head>{t('FINISHED', 'משחקים שנגמרו')}</Head><List games={done} /></Panel>}
      <Panel>
        <p>{t('You play as', 'השם שלך במשחק:')} <b>{me.name}</b></p>
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={() => go('#/settings')}>{t('Settings', 'הגדרות')}</Btn>
          {me.admin && <Btn className="flex-1" onClick={() => go('#/players')}>{t('Users', 'משתמשים')}</Btn>}
        </div>
      </Panel>
    </Page>
  );
}

const line = (g: GameRow) =>
  g.phase === 'open' ? (g.live ? t('Go in and wait for your friend', 'אפשר להיכנס ולחכות לצד השני') : t('Waiting for someone to take your invite', 'מחכים שמישהו ייענה להזמנה'))
    : g.phase === 'wait' ? t('Go in. It starts when you have both come', 'אפשר להיכנס. מתחילים כששני הצדדים הגיעו')
      : g.phase === 'over' ? (g.won === null ? t('Draw', 'תיקו') : g.won ? t('You won', 'ניצחת') : t('They won', 'הצד השני ניצח'))
        : g.myTurn ? t('Your turn', 'התור שלך') : t('Their turn', 'התור של הצד השני');
function List({ games }: { games: GameRow[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {games.map((g) => (
        <li key={g.id}>
          <button onClick={() => go(`#/t/${g.id}`)} className="gb-btn w-full min-h-11 px-3 py-2 text-start flex items-center justify-between gap-3" style={g.phase === 'play' && g.myTurn ? { background: '#f0c040' } : undefined}>
            <span className="min-w-0"><b className="block truncate">{KIND[g.kind]}{g.opponent ? t(` with ${g.opponent}`, ` עם ${g.opponent}`) : ''}</b><span className="text-[15px]">{line(g)}</span></span>
            <span className="text-[14px] opacity-75 shrink-0">{g.live ? t('Live', 'חי') : t('By turns', 'לפי תורות')}</span>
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
      <Head>{t('INVITE A FRIEND', 'להזמין למשחק')}</Head>
      {ONLINE_KINDS.length > 1 && <Pick label={t('Game', 'משחק')} value={kind} options={ONLINE_KINDS.map((k) => [k, KIND[k]])} onPick={setKind} />}
      <Pick label={t('How', 'איך')} value={pace} options={[['turns', t('A turn at a time', 'תור בכל פעם')], ['live', t('Live', 'משחק חי')]]} onPick={setPace} />
      <p className="text-[15px] -mt-1">{live ? t('You play it through together. Go in and wait: it starts by itself when your friend comes.', 'משחקים יחד מההתחלה עד הסוף. נכנסים ומחכים, והמשחק מתחיל מעצמו כשהצד השני מגיע.') : t('Each of you plays when you have a minute, over hours or days.', 'כל צד משחק כשיש לו רגע פנוי, לאורך שעות או ימים.')}</p>
      {kind === 'chess' && live && <Pick label={t('Time for each player', 'זמן לכל צד')} value={minutes} options={MINUTES.map((m) => [m, t(`${m} min`, `${m} דק׳`)])} onPick={setMinutes} />}
      {kind === 'chess' && <Pick label={t('You play', 'הצבע שלך')} value={side} options={[['any', t('Either', 'לא משנה')], ['w', t('White', 'לבן')], ['b', t('Black', 'שחור')]]} onPick={setSide} />}
      {kind === 'slugs' && <Pick label={t('Where', 'איפה')} value={map} options={MAPS} onPick={setMap} />}
      <Oops>{err}</Oops>
      <Btn main disabled={busy} onClick={() => void start()}>{busy ? t('One moment…', 'רק רגע…') : t('Open the game and invite', 'לפתוח משחק ולהזמין')}</Btn>
    </Panel>
  );
}
