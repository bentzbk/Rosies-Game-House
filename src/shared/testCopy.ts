/**
 * True in the test app only (app/app.js knows its address). The game server and the trip's Google access accept the real
 * site's address and no other, so the test app leaves out what would end in an error page.
 */
export const isTestCopy = () => typeof window !== 'undefined' && (window as Window & { GameHouse?: { test?: boolean } }).GameHouse?.test === true;

/** True on a phone that is signed in to the home lists (home/2-index.html notes it). Only those can send hearts, so only they see the button. */
export const usesHomeLists = () => { try { return !isTestCopy() && localStorage.getItem('gh-home') === 'in'; } catch { return false; } };
