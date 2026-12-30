/**
 * The language, and one version for everybody.
 *
 * t('English', 'Hebrew') picks the language of whoever is using this device. It is chosen in the settings or on the sign-in page,
 * remembered here and on the account (src/online/api.ts), and has nothing to do with who may see what: that is extras.ts.
 * The page is loaded again when it changes, so a text may be picked once, when a file loads.
 */
export type Lang = 'en' | 'he';
const KEY = 'gh-lang', MINE = 'gh-lang-mine';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* no storage: the browser's own language */ } };
/** Old links to the kids' version (?kids=1) open the one app, in Hebrew as they always did unless someone chose otherwise. */
const kidsLink = () => /^(1|true)$/.test(new URLSearchParams(window.location.search).get('kids') ?? '');

function find(): Lang {
  // the checks in scripts/ have no page; GH_LANG=he runs them in Hebrew
  if (typeof window === 'undefined') return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.GH_LANG === 'he' ? 'he' : 'en';
  const kept = read(KEY);
  if (kept === 'en' || kept === 'he') return kept;
  if (kidsLink()) return 'he';
  return /^(he|iw)\b/i.test(navigator.language ?? '') ? 'he' : 'en';
}
const now: Lang = find();
if (typeof window !== 'undefined' && kidsLink()) {
  write(KEY, now);
  const u = new URL(window.location.href); u.searchParams.delete('kids');
  window.history.replaceState(window.history.state, '', u);
}

export const lang = (): Lang => now;
export const isHebrew = () => now === 'he';
export const t = (en: string, he: string): string => (now === 'he' ? he : en);

/** Someone chose a language on this device. The account hears of it with the next call to the game server. */
export function chooseLang(l: Lang) { write(MINE, '1'); write(KEY, l); if (l !== now) window.location.reload(); }
/** The account's own language, unless this device has a newer choice that the server doesn't know yet. True when the page has to load again to show it. */
export function followLang(l: Lang | null): boolean { if (!l || read(MINE)) return false; write(KEY, l); return l !== now && read(KEY) === l; }
/** A choice made here that the account hasn't heard of. */
export const newLang = (): Lang | null => (read(MINE) && (read(KEY) === 'he' || read(KEY) === 'en') ? (read(KEY) as Lang) : null);
export const langSent = () => write(MINE, null);
