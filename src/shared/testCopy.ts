/**
 * True in the test app only (app/app.js knows its address). The game server and the trip's Google access accept the real
 * site's address and no other, so the test app leaves out what would end in an error page.
 */
export const isTestCopy = () => typeof window !== 'undefined' && (window as Window & { GameHouse?: { test?: boolean } }).GameHouse?.test === true;

/** How many new things wait on the phone in the living room: only for someone signed in to the home lists, and only a number (home/2-index.html counts). */
export const phoneBadge = () => { try { return usesHomeLists() ? Math.max(0, Number(localStorage.getItem('gh-badge')) || 0) : 0; } catch { return 0; } };

/** True on a phone that is signed in to the home lists (home/2-index.html notes it). Only those can send hearts, so only they see the button. */
export const usesHomeLists = () => { try { return !isTestCopy() && localStorage.getItem('gh-home') === 'in'; } catch { return false; } };
