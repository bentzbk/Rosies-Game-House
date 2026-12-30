import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ROUND_END_EVENT, IDLE_RESET_MS, addPlay, answeredRight, answeredWrong, idleCheck, onBreak, pickQuestion, readState, shouldAsk, shouldAskSolo, writeState,
  type PlayLimitState,
} from './playLimit';
import { TRIVIA, type TriviaQuestion } from './trivia';
import { extraTrivia } from './extras';
import { t as tr } from './kidsMode';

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

export interface SoloPlayControls {
  /** Returns false and shows the stored break if it is too soon to start another solo round. */
  start: (solo: boolean, active: () => boolean) => boolean;
  finish: (resultPreviewMs: number) => void;
  abandon: () => void;
  blocked: () => boolean;
}

export function SoloPlayGate({ game, onExit, children }: {
  game: 'slugs' | 'yard-race'; onExit: () => void; children: (controls: SoloPlayControls) => React.ReactNode;
}) {
  return <PlayLimitGate scope={game} onExit={onExit}>{children}</PlayLimitGate>;
}

/** Wraps Closet as before; solo games opt in only during an actual CPU matchup. */
export function PlayLimitGate({ onExit, scope, children }: {
  onExit: () => void; scope?: string; children: React.ReactNode | ((controls: SoloPlayControls) => React.ReactNode);
}) {
  const [st, setSt] = useState<PlayLimitState>(() => readState(scope));
  const stRef = useRef(st);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [engaged, setEngaged] = useState(false);
  const engagedRef = useRef(false);
  const [pending, setPending] = useState(false);
  const timer = useRef(0);
  const active = useRef<(() => boolean) | null>(null);
  const lastTick = useRef(0);
  const rounds = useRef(0);
  const focusPanel = useRef<HTMLDivElement>(null);

  const show = useCallback((next: View | null) => {
    viewRef.current = next;
    setView(next);
  }, []);
  const update = useCallback((f: (s: PlayLimitState) => PlayLimitState) => {
    const next = f(stRef.current);
    stRef.current = next;
    writeState(next, scope);
    setSt(next);
  }, [scope]);

  const ask = useCallback(() => {
    if (viewRef.current) return;
    const pool = extraTrivia() ?? TRIVIA;
    const { id, state } = pickQuestion(stRef.current, pool.map((t) => t.id));
    update(() => state);
    show({ kind: 'question', q: pool.find((t) => t.id === id)!, order: shuffle(3) });
  }, [show, update]);

  const blocked = useCallback(() => !!(timer.current || viewRef.current || (engagedRef.current && onBreak(stRef.current, Date.now()))), []);
  const abandon = useCallback(() => {
    if (!active.current) return;
    rounds.current = 0;
    active.current = null;
    lastTick.current = 0;
  }, []);
  const start = useCallback((solo: boolean, isActive: () => boolean) => {
    if (blocked()) return false;
    if (!solo) {
      abandon();
      rounds.current = 0;
      engagedRef.current = false;
      setEngaged(false);
      return true;
    }
    const n = Date.now();
    engagedRef.current = true;
    setEngaged(true);
    setNow(n);
    if (onBreak(stRef.current, n)) return false;
    if (stRef.current.lastActive && n - stRef.current.lastActive > IDLE_RESET_MS) {
      rounds.current = 0;
      update((s) => idleCheck(s, n));
    }
    active.current = isActive;
    lastTick.current = n;
    return true;
  }, [abandon, blocked, update]);
  const finish = useCallback((resultPreviewMs: number) => {
    if (!active.current) return;
    const n = Date.now();
    active.current = null;
    lastTick.current = 0;
    if (!shouldAskSolo(stRef.current, n, ++rounds.current)) return;
    rounds.current = 0;
    setPending(true);
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      ask();
      setPending(false);
    }, resultPreviewMs);
  }, [ask]);

  useEffect(() => {
    const resetTick = () => { lastTick.current = 0; };
    const t = window.setInterval(() => {
      const n = Date.now();
      if (!scope || engagedRef.current) setNow(n);
      if (document.hidden || viewRef.current || onBreak(stRef.current, n)) { resetTick(); return; }
      if (!scope) { update((s) => addPlay(s, n)); return; }
      if (!active.current?.()) { resetTick(); return; }
      if (stRef.current.lastActive && n - stRef.current.lastActive > IDLE_RESET_MS) rounds.current = 0;
      const previous = lastTick.current || n;
      lastTick.current = n;
      update((s) => addPlay({ ...idleCheck(s, n), lastActive: previous }, n));
    }, 1000);
    if (scope) document.addEventListener('visibilitychange', resetTick);
    return () => {
      window.clearInterval(t);
      if (scope) document.removeEventListener('visibilitychange', resetTick);
    };
  }, [scope, update]);

  useEffect(() => {
    const onEnd = () => {
      if (!shouldAsk(stRef.current, Date.now())) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { timer.current = 0; ask(); }, 900);
    };
    if (!scope) window.addEventListener(ROUND_END_EVENT, onEnd);
    return () => { window.removeEventListener(ROUND_END_EVENT, onEnd); window.clearTimeout(timer.current); timer.current = 0; };
  }, [ask, scope]);

  const controls = useMemo(() => ({ start, finish, abandon, blocked }), [start, finish, abandon, blocked]);

  const breaking = (!scope || engaged) && onBreak(st, now);
  const panelOpen = breaking || !!view;
  useEffect(() => {
    if (!breaking && view?.kind === 'wrong') show(null);
  }, [breaking, show, view]);
  useEffect(() => { if (scope && panelOpen) focusPanel.current?.focus(); }, [scope, panelOpen, view?.kind]);

  const panel = (body: React.ReactNode) => (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-labelledby="play-limit-heading" ref={focusPanel} tabIndex={-1}>
      <div className="gb-panel w-full max-w-sm p-4 text-center">{body}</div>
    </div>
  );
  const btn = 'gb-btn font-arcade text-[10px] px-3 py-2 w-full';

  let overlay: React.ReactNode = null;
  if (breaking) {
    overlay = panel(
      <>
        <div id="play-limit-heading" className="font-arcade text-[12px] mb-3">{tr('TIME OUT', 'הפסקה')}</div>
        {view?.kind === 'wrong' && <p className="text-sm mb-2">{tr('Wrong! The answer was:', 'לא נכון! התשובה הנכונה:')} <b>{view.answer}</b></p>}
        <p className="text-sm mb-3">{scope ? tr('Take a breather. Solo play opens again in', 'לוקחים אוויר. המשחק נגד המחשב ייפתח שוב בעוד') : tr('Go do something else together. The game opens again in', 'זמן לעשות משהו אחר ביחד. המשחק ייפתח שוב בעוד')}</p>
        <div className="font-arcade text-[22px] mb-4" aria-live="polite">{mmss(st.breakUntil - now)}</div>
        <button className={btn} onClick={onExit}>{tr('◀ MAP', 'למפה ▶')}</button>
      </>,
    );
  } else if (view?.kind === 'question') {
    const { q, order } = view;
    overlay = panel(
      <>
        <div id="play-limit-heading" className="font-arcade text-[11px] mb-3">{tr('TIME-OUT TRIVIA', 'שאלת הפסקה')}</div>
        <p className="text-base font-semibold mb-4">{q.q}</p>
        <div className="flex flex-col gap-2">
          {order.map((i) => (
            <button
              key={i}
              className="gb-btn text-sm px-3 py-2 w-full text-start"
              onClick={() => {
                const n = Date.now();
                if (i === 0) { update((s) => answeredRight(s, n)); show({ kind: 'right' }); }
                else { update((s) => answeredWrong(s, n)); setNow(n); show({ kind: 'wrong', answer: q.answers[0] }); }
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
        <div id="play-limit-heading" className="font-arcade text-[12px] mb-3">{tr('CORRECT!', 'נכון מאוד!')}</div>
        <p className="text-sm mb-4">{scope ? tr('Back to the game. Your round count and timer have reset.', 'חוזרים למשחק. ספירת הסיבובים והשעון התאפסו.') : tr('You earned 3 more minutes.', 'קיבלתם עוד 3 דקות משחק.')}</p>
        <button className={btn} onClick={() => show(null)}>{tr('KEEP PLAYING', 'ממשיכים לשחק')}</button>
      </>,
    );
  }

  if (scope && typeof children === 'function') {
    return <><div inert={pending || panelOpen}>{children(controls)}</div>{overlay}</>;
  }
  if (breaking) return overlay;
  return (
    <>
      {typeof children === 'function' ? null : children}
      {overlay}
    </>
  );
}
