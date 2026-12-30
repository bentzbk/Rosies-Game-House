import React, { useEffect, useRef, useState } from 'react';
import { appScript } from '../online/api';
import { t } from '../shared/kidsMode';
import { householdPass } from '../shared/household';
import { usesHomeLists } from '../shared/testCopy';

let looked = false; // once a visit is enough

/** Ben and Shay only: one tap sends the other a heart, right here. app/app.js keeps the hearts and sends them; two quick taps are one heart. */
export function HeartButton() {
  const app = appScript(), hearts = usesHomeLists() ? app?.hearts : null;
  const [going, setGoing] = useState(false);
  const [sent, setSent] = useState(0);
  const here = useRef(true);
  const send = async () => {
    if (!hearts) return;
    setGoing(true);
    const r = await hearts.go(householdPass);
    if (!here.current) return;
    setGoing(false);
    if (r.sent) setSent((n) => n + 1);
    const came = r.waiting && r.last ? t(` ${r.waiting === 1 ? 'A heart' : `${r.waiting} hearts`} from ${r.last.first} ${r.waiting === 1 ? 'was' : 'were'} waiting for you.`, r.waiting === 1 ? ` וגם לב אחד מאת ${r.last.first} חיכה לך כאן.` : ` וגם ${r.waiting} לבבות מאת ${r.last.first} חיכו לך כאן.`) : '';
    if (r.text) app!.say(r.text + came, { ms: 6000 });
  };
  useEffect(() => {
    here.current = true;
    if (!hearts) return;
    // a phone whose alerts are on gets hearts without a visit to the settings
    if (!looked) { looked = true; void app!.alerts.mend('home', householdPass); }
    const later = () => { if (hearts.waiting && navigator.onLine) void send(); };
    later();
    window.addEventListener('online', later);
    return () => { here.current = false; window.removeEventListener('online', later); };
  }, []);
  if (!hearts) return null;
  return (
    <button type="button" aria-label={t('Send a heart', 'לשלוח לב')} onClick={() => { if (hearts.add()) void send(); }}
      className="gb-dialog relative shrink-0 px-2 py-1.5 text-[15px] leading-none cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
      <span className={`block ${going ? 'animate-heart-going' : ''}`}>❤️</span>
      {sent > 0 && <span key={sent} aria-hidden="true" className="absolute inset-0 grid place-items-center pointer-events-none animate-heart-sent">❤️</span>}
    </button>
  );
}
