import React, { Suspense, lazy, useEffect, useState } from 'react';
import { HouseMap } from './map/HouseMap';
import { GAME_COMPONENTS, gameById } from './games/registry';
import type { RoomId } from './shared/types';
import { isKidsGame, isKidsMode, t } from './shared/kidsMode';
import { isTestCopy } from './shared/testCopy';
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
 *   #/players        the admins' list of who may play online
 *   #/signed/<code>  back from Google's sign-in page
 *   #/t/<id>         one online game: the invite link, and the game itself
 */
type Route = { kind: 'map'; room: RoomId | null } | { kind: 'play'; gameId: string } | { kind: 'online'; game: Kind | null } | { kind: 'table'; id: string } | { kind: 'players' } | { kind: 'settings' } | { kind: 'signed'; code: string } | { kind: 'away' };

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  // In kids mode (?kids=1) only the kids' games can be opened, even by direct link.
  if (parts[0] === 'play' && parts[1] && gameById(parts[1]) && (!isKidsMode() || isKidsGame(parts[1])))
    return { kind: 'play', gameId: parts[1] };
  if (parts[0] === 'settings' && !isKidsMode()) return { kind: 'settings' };
  if (isTestCopy() && !isKidsMode() && ['online', 'players', 'signed', 't'].includes(parts[0])) return { kind: 'away' };
  // Online play is not part of kids mode.
  if (parts[0] === 'online' && !isKidsMode()) return { kind: 'online', game: parts[1] === 'chess' || parts[1] === 'slugs' ? parts[1] : null };
  if (parts[0] === 'players' && !isKidsMode()) return { kind: 'players' };
  if (parts[0] === 'signed' && !isKidsMode()) return { kind: 'signed', code: parts[1] ?? '' };
  if (parts[0] === 't' && /^[a-z0-9]{12}$/.test(parts[1] ?? '') && !isKidsMode()) return { kind: 'table', id: parts[1] };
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
    const kids = isKidsMode();
    document.title = kids ? 'בית המשחקים של רוזי — ילדים' : "Rosie's Game House";
    document.documentElement.lang = kids ? 'he' : 'en';
    document.documentElement.dir = kids ? 'rtl' : 'ltr';
    if (kids) {
      // Hebrew-capable font for kids mode (pixel fonts have no Hebrew glyphs).
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;800&display=swap';
      document.head.appendChild(l);
    }
  }, []);

  const loading = <div className="gb-screen min-h-[100dvh] flex items-center justify-center font-arcade text-[11px]">{t('LOADING…', 'טוען…')}</div>;
  if (route.kind === 'away') return <Suspense fallback={loading}><NotInTest /></Suspense>;
  if (route.kind === 'settings') return <Suspense fallback={loading}><Settings /></Suspense>;
  if (route.kind === 'online') return <Suspense fallback={loading}><Online kind={route.game} /></Suspense>;
  if (route.kind === 'players') return <Suspense fallback={loading}><Players /></Suspense>;
  if (route.kind === 'signed') return <Suspense fallback={loading}><Signed code={route.code} /></Suspense>;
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
  return <HouseMap kids={isKidsMode()} room={route.room} onSelectRoom={(r) => go(r ? `#/room/${r}` : '#/')} onPlay={(id) => go(`#/play/${id}`)} />;
}