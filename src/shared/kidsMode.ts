/**
 * Kids mode (example): enabled with `?kids=1` in the URL, e.g.
 *   https://…/Rosies-Game-House/?kids=1#/
 * The query string survives hash navigation, so the mode stays on while
 * moving between the map and games. Without it the regular version is
 * completely unchanged.
 *
 * In kids mode only KIDS_GAME_IDS appear on the house map and can be
 * opened, the home-dashboard link is hidden, and Tidy the Closet's bonus
 * item is a golden bone instead of the thong.
 *
 * Kids mode is in Hebrew: t(en, he) picks the Hebrew string there and the
 * English one everywhere else, so the regular version stays exactly as-is.
 */
export const KIDS_GAME_IDS: ReadonlySet<string> = new Set([
  'cabinet-breaker',
  'roomba-fling',
  'tidy-closet',
  'yard-race',
  'rosie-walk',
  'garden-defense',
  'boulevard-runner',
  'squeegee',
  'turtle-crossing',
]);

export function isKidsMode(): boolean {
  if (typeof window === 'undefined') return false;
  const v = new URLSearchParams(window.location.search).get('kids');
  return v === '1' || v === 'true';
}

export const isKidsGame = (id: string) => KIDS_GAME_IDS.has(id);

/** Kids mode speaks Hebrew; the regular version keeps the English string. */
export const t = (en: string, he: string): string => (isKidsMode() ? he : en);
