import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ROUND_END_EVENT, addPlay, answeredRight, answeredWrong, onBreak, pickQuestion, readState, shouldAsk, writeState,
  type PlayLimitState,
} from './playLimit';
import { KIDS_TRIVIA, TRIVIA, type TriviaQuestion } from './trivia';
import { isKidsMode, t as tr } from './kidsMode';

type View = { kind: 'question'; q: TriviaQuestion; order: number[] } | { kind: 'right' } | { kind: 'wrong'; answer: string };

const shuffle = (n: number) => {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Wraps a game. Counts play while it's on screen, asks a trivia question when a round ends
 * past the limit, and shows a break screen in place of the game while a break runs.
 */
export function PlayLimitGate({ onExit, children }: { onExit: () => void; children: React.ReactNode }) {
  const [st, setSt] = useState<PlayLimitState>(readState);
  const stRef = useRef(st);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [now, setNow] = useState(() => Date.now());

  const update = useCallback((f: (s: PlayLimitState) => PlayLimitState) => {
    const next = f(stRef.current);
    stRef.current = next;
    writeState(next);
    setSt(next);
  }, []);

  const ask = useCallback(() => {
    if (viewRef.current) return;
    const pool = isKidsMode() ? KIDS_TRIVIA : TRIVIA;
    const { id, state } = pickQuestion(stRef.current, pool.map((t) => t.id));
    update(() => state);
    setView({ kind: 'question', q: pool.find((t) => t.id === id)!, order: shuffle(3) });
  }, [update]);

  // Count play once a second while the game is visible and nothing covers it.
  useEffect(() => {
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (!document.hidden && !viewRef.current && !onBreak(stRef.current, n)) update((x) => addPlay(x, n));
    }, 1000);
    return () => window.clearInterval(t);
  }, [update]);

  // A finished round past the limit brings up the question, a beat later so the result shows first.
  useEffect(() => {
    let timer = 0;
    const onEnd = () => {
      if (!shouldAsk(stRef.current, Date.now())) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(ask, 900);
    };
    window.addEventListener(ROUND_END_EVENT, onEnd);
    return () => { window.removeEventListener(ROUND_END_EVENT, onEnd); window.clearTimeout(timer); };
  }, [ask]);

  const breaking = onBreak(st, now);
  useEffect(() => {
    if (!breaking && view?.kind === 'wrong') setView(null);
  }, [breaking, view]);

  const panel = (body: React.ReactNode) => (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
      <div className="gb-panel w-full max-w-sm p-4 text-center">{body}</div>
    </div>
  );
  const btn = 'gb-btn font-arcade text-[10px] px-3 py-2 w-full';

  if (breaking) {
    return panel(
      <>
        <div className="font-arcade text-[12px] mb-3">{tr('TIME OUT', 'הפסקה')}</div>
        {view?.kind === 'wrong' && <p className="text-sm mb-2">{tr('Wrong! The answer was:', 'לא נכון! התשובה הנכונה:')} <b>{view.answer}</b></p>}
        <p className="text-sm mb-3">{tr('Go do something else together. The game opens again in', 'זמן לעשות משהו אחר ביחד. המשחק ייפתח שוב בעוד')}</p>
        <div className="font-arcade text-[22px] mb-4" aria-live="polite">{mmss(st.breakUntil - now)}</div>
        <button className={btn} onClick={onExit}>{tr('◀ MAP', 'למפה ▶')}</button>
      </>,
    );
  }

  let overlay: React.ReactNode = null;
  if (view?.kind === 'question') {
    const { q, order } = view;
    overlay = panel(
      <>
        <div className="font-arcade text-[11px] mb-3">{tr('TIME-OUT TRIVIA', 'שאלת הפסקה')}</div>
        <p className="text-base font-semibold mb-4">{q.q}</p>
        <div className="flex flex-col gap-2">
          {order.map((i) => (
            <button
              key={i}
              className="gb-btn text-sm px-3 py-2 w-full text-start"
              onClick={() => {
                const n = Date.now();
                if (i === 0) { update((s) => answeredRight(s, n)); setView({ kind: 'right' }); }
                else { update((s) => answeredWrong(s, n)); setNow(n); setView({ kind: 'wrong', answer: q.answers[0] }); }
              }}
            >
              {q.answers[i]}
            </button>
          ))}
        </div>
      </>,
    );
  } else if (view?.kind === 'right') {
    overlay = panel(
      <>
        <div className="font-arcade text-[12px] mb-3">{tr('CORRECT!', 'נכון מאוד!')}</div>
        <p className="text-sm mb-4">{tr('You earned 3 more minutes.', 'קיבלתם עוד 3 דקות משחק.')}</p>
        <button className={btn} onClick={() => setView(null)}>{tr('KEEP PLAYING', 'ממשיכים לשחק')}</button>
      </>,
    );
  }

  return (
    <>
      {children}
      {overlay}
    </>
  );
}
