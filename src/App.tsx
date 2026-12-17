import React, { Suspense, useEffect, useState } from 'react';
import { HouseMap } from './map/HouseMap';
import { GAME_COMPONENTS, gameById } from './games/registry';
import type { RoomId } from './shared/types';
import { isKidsGame, isKidsMode, t } from './shared/kidsMode';

/**
 * Rosie's Game House shell. Hash routes:
 *   #/               house map
 *   #/room/<roomId>  map with a room's games open
 *   #/play/<gameId>  a mini-game
 */
type Route = { kind: 'map'; room: RoomId | null } | { kind: 'play'; gameId: string };

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  // In kids mode (?kids=1) only the kids' games can be opened, even by direct link.
  if (parts[0] === 'play' && parts[1] && gameById(parts[1]) && (!isKidsMode() || isKidsGame(parts[1])))
    return { kind: 'play', gameId: parts[1] };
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

  if (route.kind === 'play') {
    const Game = GAME_COMPONENTS[route.gameId];
    const meta = gameById(route.gameId)!;
    return (
      <Suspense fallback={<div className="gb-screen min-h-[100dvh] flex items-center justify-center font-arcade text-[11px]">{t('LOADING…', 'טוען…')}</div>}>
        <Game key={route.gameId} onExit={() => go(`#/room/${meta.room}`)} />
      </Suspense>
    );
  }
  return <HouseMap kids={isKidsMode()} room={route.room} onSelectRoom={(r) => go(r ? `#/room/${r}` : '#/')} onPlay={(id) => go(`#/play/${id}`)} />;
}