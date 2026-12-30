import React, { Suspense, lazy, useEffect, useState } from 'react';
import { HouseMap } from './map/HouseMap';
import { GAME_COMPONENTS, gameById } from './games/registry';
import type { RoomId } from './shared/types';
import { isHebrew, t } from './shared/kidsMode';
import { isTestCopy } from './shared/testCopy';
import { Gate } from './online/Gate';
import type { Kind } from './online/protocol';

const Online = lazy(() => import('./online/Online'));
const Settings = lazy(() => import('./settings/Settings'));
const NotInTest = lazy(() => import('./online/NotInTest'));
const Players = lazy(() => import('./online/Players'));
const Signed = lazy(() => import('./online/SignIn').then((m) => ({ default: m.Signed })));
const TablePage = lazy(() => import('./online/TablePage'));

/**
 * Rosie's Game House shell. Hash routes:
 *   #/               house map
 *   #/room/<roomId>  map with a room's games open
 *   #/play/<gameId>  a mini-game
 *   #/online/<game>  sign in, your online games, a new invite
 *   #/settings       all settings: account, alerts, sound, language, the app
 *   #/players        the Users tab: who may come in, for the admins
 *   #/signed/<code>  back from Google's sign-in page
 *   #/t/<id>         one online game: the invite link, and the game itself
 * Everything but the way back from Google stands behind the front door (online/Gate.tsx): sign in with Google, and one yes from Ben or Shay.
 */
type Route = { kind: 'map'; room: RoomId | null } | { kind: 'play'; gameId: string } | { kind: 'online'; game: Kind | null } | { kind: 'table'; id: string } | { kind: 'players' } | { kind: 'settings' } | { kind: 'signed'; code: string } | { kind: 'away' };

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  if (isTestCopy()) return { kind: 'away' };
  if (parts[0] === 'play' && parts[1] && gameById(parts[1]))
    return { kind: 'play', gameId: parts[1] };
  if (parts[0] === 'settings') return { kind: 'settings' };
  if (parts[0] === 'online') return { kind: 'online', game: parts[1] === 'chess' || parts[1] === 'slugs' ? parts[1] : null };
  if (parts[0] === 'players') return { kind: 'players' };
  if (parts[0] === 'signed') return { kind: 'signed', code: parts[1] ?? '' };
  if (parts[0] === 't' && /^[a-z0-9]{12}$/.test(parts[1] ?? '')) return { kind: 'table', id: parts[1] };
  if (parts[0] === 'room' && parts[1]) return { kind: 'map', room: parts[1] as RoomId };
  return { kind: 'map', room: null };
}

const go = (hash: string) => {
  window.location.hash = hash;
};

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    document.title = t("Rosie's Game House", 'בית המשחקים של רוזי');
    document.documentElement.lang = isHebrew() ? 'he' : 'en';
    document.documentElement.dir = isHebrew() ? 'rtl' : 'ltr';
    if (isHebrew()) {
      // the pixel fonts have no Hebrew letters
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;800&display=swap';
      document.head.appendChild(l);
    }
  }, []);

  if (route.kind === 'away') return <Suspense fallback={loading}><NotInTest /></Suspense>;
  if (route.kind === 'signed') return <Suspense fallback={loading}><Signed code={route.code} /></Suspense>;
  return <Gate><House route={route} /></Gate>;
}

const loading = <div className="gb-screen min-h-[100dvh] flex items-center justify-center font-arcade text-[11px]">{t('LOADING…', 'טוען…')}</div>;
function House({ route }: { route: Route }) {
  if (route.kind === 'settings') return <Suspense fallback={loading}><Settings /></Suspense>;
  if (route.kind === 'online') return <Suspense fallback={loading}><Online kind={route.game} /></Suspense>;
  if (route.kind === 'players') return <Suspense fallback={loading}><Players /></Suspense>;
  if (route.kind === 'table') return <Suspense fallback={loading}><TablePage key={route.id} id={route.id} /></Suspense>;
  if (route.kind === 'play') {
    const Game = GAME_COMPONENTS[route.gameId];
    const meta = gameById(route.gameId)!;
    return (
      <Suspense fallback={loading}>
        <Game key={route.gameId} onExit={() => go(`#/room/${meta.room}`)} />
      </Suspense>
    );
  }
  return <HouseMap room={route.kind === 'map' ? route.room : null} onSelectRoom={(r) => go(r ? `#/room/${r}` : '#/')} onPlay={(id) => go(`#/play/${id}`)} />;
}