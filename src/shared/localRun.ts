// Mid-level state belongs to this browser, not the cross-device score sync.
const key = (id: string) => `rgh-local:${id}:run-v1`;

export function readLocalRun(id: string): unknown {
  try { return JSON.parse(localStorage.getItem(key(id)) || 'null'); } catch { return null; }
}

export function writeLocalRun(id: string, state: unknown) {
  try { localStorage.setItem(key(id), JSON.stringify(state)); } catch { /* Storage may be blocked. */ }
}

export function watchLocalRun(flush: () => void) {
  const onVisibility = () => { if (document.hidden) flush(); };
  const timer = window.setInterval(flush, 1200);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', flush);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', flush);
    flush();
  };
}
