import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { SocialPostReveal } from './shared/socialPost';
import './index.css';
import { startSync } from './shared/sync';

void startSync();

// Phones keep old copies of this page. Compare against the live build id and reload once if stale.
// The installed app has its own way of moving to a new version (app/app.js), so this is for plain web pages.
declare const __BUILD_ID__: string;
if (typeof __BUILD_ID__ === 'string' && !__BUILD_ID__.startsWith('local') && !navigator.serviceWorker?.controller) {
  fetch(`./version.json?t=${Date.now()}`, {cache: 'no-store'})
    .then((r) => (r.ok ? r.json() : null))
    .then((v) => {
      if (!v || !v.build || v.build === __BUILD_ID__) return;
      const key = 'rg-reload-' + v.build;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
      const u = new URL(location.href);
      u.searchParams.set('v', String(Date.now()));
      location.replace(u.toString());
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <SocialPostReveal />
  </StrictMode>,
);