import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { apply, colorOf, inCheck, legalMoves, san, startPos, status, type Move, type Pos } from './rules';
import { Piece, type Who } from './sprites';
declare const __BUILD_ID__: string;
const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
import { connect, DEFAULT_PREFS, type Cloud, type GameDoc, type NotifyMode, type Prefs } from './cloud';

import { chessPlayers, firebaseConfig } from '../../shared/firebaseConfig';

const [BEN, SHAY] = chessPlayers ?? ['player-one', 'player-two'];
const NAMES: Record<string, string> = { [BEN]: 'Player One', [SHAY]: 'Player Two' };
const nameOf = (e: string) => NAMES[e] || e.split('@')[0] || '?';
const whoOf = (e: string): Who => (e === SHAY ? 'shai' : 'bentzi');

const freshDoc = (white: string, black: string, prev?: GameDoc | null): GameDoc => ({
  ...startPos(), white, black, over: false, result: '', winner: '', from: -1, to: -1, n: 0, moves: [],
  endedAt: 0, wins: prev?.wins ?? {}, games: (prev?.games ?? 0) + (prev ? 1 : 0), at: Date.now(), ping: prev?.ping,
});
const lobbyDoc = (prev?: GameDoc | null): GameDoc => ({ ...freshDoc('', '', prev), over: true, lobby: true, games: prev?.games ?? 0 });
const firstName = (e: string) => nameOf(e);
const evt = (type: string, by: string, to: string, n: number, game: number, extra: Record<string, unknown> = {}) =>
  ({ last: { type, by: firstName(by), to: firstName(to), at: Date.now(), n, game, ...extra } });
const posOf = (d: GameDoc): Pos => ({ board: d.board, turn: d.turn, castle: d.castle, ep: d.ep, half: d.half });

const CSS = `
.g-chess { background: #1d1a17; color: #f3ead8; font-family: 'Fredoka', system-ui, sans-serif; }
.g-chess .cx-sq { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; position: relative; line-height: 1; user-select: none; touch-action: manipulation; }
.g-chess .cx-l { background: #e8d4aa; } .g-chess .cx-d { background: #a97a4f; }
.g-chess .cx-last { box-shadow: inset 0 0 0 100px rgba(255, 214, 64, .45); }
.g-chess .cx-sel { box-shadow: inset 0 0 0 100px rgba(80, 170, 255, .55); }
.g-chess .cx-chk { box-shadow: inset 0 0 0 100px rgba(255, 60, 60, .6); }
.g-chess .cx-dot::after { content: ''; position: absolute; width: 28%; height: 28%; border-radius: 50%; background: rgba(20, 140, 70, .85); box-shadow: 0 0 0 2px rgba(255,255,255,.85); z-index: 2; }
.g-chess .cx-cap::after { width: 90%; height: 90%; background: none; border: 4px solid rgba(20, 140, 70, .95); box-shadow: 0 0 0 2px rgba(255,255,255,.85); box-sizing: border-box; border-radius: 50%; }
.g-chess .cx-w { color: #fffdf6; text-shadow: 0 0 2px #000, 0 0 2px #000, 0 1px 1px #000; }
.g-chess .cx-b { color: #1a1410; text-shadow: 0 0 1px #e8d4aa; }
.g-chess button.cx-btn, .g-chess a.cx-btn { font-weight: 600; border-radius: 12px; padding: 10px 18px; background: #f3ead8; color: #2a2118; touch-action: manipulation; }
`;

export default function Chess({ onExit }: GameProps) {
  const demo = typeof location !== 'undefined' && (location.search + location.hash).includes('chess-demo');
  const [cloud, setCloud] = useState<Cloud | null>(null);
  const [me, setMe] = useState<string | null | undefined>(demo ? BEN : undefined);
  const [doc, setDoc] = useState<GameDoc | null | undefined>(demo ? lobbyDoc() : undefined);
  const [msg, setMsg] = useState('');
  const [sel, setSel] = useState(-1);
  const [promo, setPromo] = useState<Move | null>(null);
  const [flip, setFlip] = useState<boolean | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [menu, setMenu] = useState(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  useEffect(() => {
    if (demo) return;
    if (!firebaseConfig || !chessPlayers) { setMe(null); return; }
    let off = () => {};
    let dead = false;
    connect().then((c) => {
      if (dead) return;
      setCloud(c);
      c.onUser((email) => {
        setMe(email);
        off();
        if (email) off = c.watch((d) => setDoc(d), (m) => { setMsg(m); setDoc(null); });
      });
    }).catch(() => setMsg("Couldn't reach the sign-in service. Check your connection."));
    return () => { dead = true; off(); };
  }, [demo]);

  useEffect(() => {
    if (demo || !cloud || !me) return;
    return cloud.watchPrefs(me, setPrefs);
  }, [cloud, me, demo]);
  const changePrefs = (p: Prefs) => { setPrefs(p); if (demo) return; void cloud?.savePrefs(me!, p).then(() => cloud.announce({ prefs: { [firstName(me!)]: p } })).catch((e) => setMsg(String(e.message || e))); };
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);

  // The first person in creates an empty table; whoever starts a game picks their color.
  useEffect(() => {
    if (demo || !cloud || !me || doc === undefined) return;
    if (doc === null && !msg) void cloud.save(lobbyDoc());
  }, [cloud, me, doc, msg, demo]);

  const pos = useMemo(() => (doc ? posOf(doc) : null), [doc]);
  const legal = useMemo(() => (pos && doc && !doc.over ? legalMoves(pos) : []), [pos, doc]);
  const myColor = doc && me ? (me === doc.white ? 'w' : me === doc.black ? 'b' : null) : null;
  const myTurn = !!doc && !doc.over && (demo || (myColor !== null && myColor === doc.turn));
  const view = flip ?? (demo ? false : myColor === 'b');

  const commit = useCallback((m: Move) => {
    const d = docRef.current;
    if (!d) return;
    const p = posOf(d), s = san(p, m), np = apply(p, m), st = status(np);
    const mover = nameOf(d.turn === 'w' ? d.white : d.black);
    const next: GameDoc = { ...d, ...np, from: m.from, to: m.to, n: d.n + 1, at: Date.now(), moves: [...d.moves, s].slice(-60) };
    if (st !== 'play') {
      next.over = true;
      next.endedAt = Date.now();
      if (st === 'checkmate') {
        next.winner = d.turn === 'w' ? d.white : d.black;
        next.result = `${mover} wins by checkmate`;
        next.wins = { ...d.wins, [next.winner]: (d.wins[next.winner] ?? 0) + 1 };
      } else next.result = st === 'stalemate' ? 'Draw by stalemate' : 'Draw';
    }
    setSel(-1); setPromo(null);
    if (demo) setDoc(next);
    else {
      void cloud?.save(next).then(() => {
        const to = d.turn === 'w' ? d.black : d.white, by = d.turn === 'w' ? d.white : d.black;
        return cloud.announce(evt(next.over ? 'over' : 'move', by, to, next.n, next.games, next.over ? { result: next.result } : {}));
      }).catch((e) => setMsg(String(e.message || e)));
    }
  }, [cloud, demo]);

  const opp = me === BEN ? SHAY : me === SHAY ? BEN : '';
  const startGame = (choice: 'w' | 'b' | 'random') => {
    const d = docRef.current;
    if (!me || !opp) return;
    const c = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    const next = freshDoc(c === 'w' ? me : opp, c === 'w' ? opp : me, d ?? undefined);
    setSel(-1); setPromo(null); setFlip(null);
    if (demo) setDoc(next);
    else void cloud?.save(next).then(() => cloud.announce(evt('start', me, opp, 0, next.games))).catch((e) => setMsg(String(e.message || e)));
  };

  const resetToStart = () => {
    const d = docRef.current;
    if (!d || !me) return;
    if (d.n > 0 && !d.over && !window.confirm('Abandon this game and pick colors again?')) return;
    const next = lobbyDoc(d);
    setSel(-1); setPromo(null); setFlip(null);
    if (demo) setDoc(next);
    else void cloud?.save(next).catch((e) => setMsg(String(e.message || e)));
  };

  const tap = (i: number) => {
    if (!doc || !pos || !myTurn || promo) return;
    const ch = pos.board[i];
    if (sel >= 0) {
      const ms = legal.filter((m) => m.from === sel && m.to === i);
      if (ms.length) {
        if (ms[0].promo) setPromo(ms[0]); else commit(ms[0]);
        return;
      }
    }
    setSel(colorOf(ch) === pos.turn && legal.some((m) => m.from === i) ? i : -1);
  };

  const settings = (
    <div className="p-3 rounded-lg text-sm" style={{ background: '#2a2520' }} data-testid="prefs">
      <div className="font-semibold mb-2">Notification preference:</div>
      <select className="w-full p-2 rounded" style={{ background: '#f3ead8', color: '#2a2118' }} value={prefs.mode} onChange={(e) => changePrefs({ ...prefs, mode: e.target.value as NotifyMode })}>
        <option value="start">Only when a game starts</option>
        <option value="move">Every move</option>
        <option value="delay">My turn and I have not moved yet</option>
      </select>
      {prefs.mode === 'delay' && (
        <label className="block mt-2">Delay: <select className="p-1 rounded" style={{ background: '#f3ead8', color: '#2a2118' }} value={prefs.delayMin} onChange={(e) => changePrefs({ ...prefs, delayMin: Number(e.target.value) })}>
          {[15, 30, 60, 120, 240, 480, 1440].map((m) => <option key={m} value={m}>{m >= 60 ? `${m / 60} hour${m > 60 ? 's' : ''}` : `${m} minutes`}</option>)}
        </select></label>
      )}
    </div>
    );

  const inGame = !!doc && !doc.lobby && !doc.over && !!opp && !!me;
  const menuPanel = menu && (
    <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: 'rgba(0,0,0,.55)' }} onClick={() => setMenu(false)} data-testid="menu">
      <div className="w-full max-w-[480px] p-4 rounded-t-2xl" style={{ background: '#1d1a17', borderTop: '2px solid #5a3c22' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <div className="font-bold text-lg">Menu</div>
          <button className="cx-btn" style={{ padding: '4px 12px' }} onClick={() => setMenu(false)}>Close</button>
        </div>
        {me ? settings : null}
        {doc && !doc.lobby && (
          <div className="flex gap-2 mt-3 flex-wrap">
            <button className="cx-btn" onClick={() => { setFlip(!view); setMenu(false); }}>Flip board</button>
            {inGame && <button className="cx-btn" onClick={() => { setMenu(false); resetToStart(); }}>{doc!.n === 0 ? 'Change colors' : 'New game'}</button>}
          </div>
        )}
        <div className="mt-4 text-xs opacity-70 flex justify-between items-center">
          <span>{me ? `Signed in as ${nameOf(me)}` : ''} {me ? <button className="underline ml-1" onClick={() => void cloud?.signOut()}>sign out</button> : null}</span>
          <span data-testid="build">build {BUILD_ID}</span>
        </div>
      </div>
    </div>
  );

  const body = () => {
    if (me === undefined) return <p className="mt-10 text-center opacity-70">{msg || 'Loading…'}</p>;
    if (me === null && (!firebaseConfig || !chessPlayers))
      return (
        <div className="mt-10 text-center px-6">
          <p className="opacity-80">The shared online board lives on the household site.</p>
          <a href="https://home-dashboard-bs.web.app/#/play/chess" className="cx-btn inline-flex min-h-11 items-center mt-4 no-underline">Open online chess</a>
          <p className="mt-4 text-sm opacity-80">Use your usual Google account to open the shared game.</p>
          <a href="?chess-demo#/play/chess" className="inline-flex min-h-11 items-center mt-2 px-3 underline">Try the local demo</a>
        </div>
      );
    if (me === null)
      return (
        <div className="mt-10 text-center px-6">
          <p className="mb-4 opacity-80">Sign in with your approved Google account to play.</p>
          <button className="cx-btn" onClick={() => void cloud?.signIn().catch((e) => setMsg(String(e.message || e)))}>Sign in with Google</button>
          <p className="mt-3 text-sm text-red-300">{msg}</p>
        </div>
      );
    if (doc === undefined) return <p className="mt-10 text-center opacity-70">{msg || 'Loading…'}</p>;
    if (!doc || !pos) return <p className="mt-10 px-6 text-center text-red-300">{msg || 'Setting up the board…'}</p>;
    const startPanel = (
      <div className="mt-4 text-center" data-testid="start">
        {opp ? (
          <>
            <p className="mb-3 opacity-90">{doc.lobby ? `Start a game with ${nameOf(opp)}. Pick your color:` : `Play again with ${nameOf(opp)}. Pick your color:`}</p>
            <div className="flex justify-center gap-2 flex-wrap">
              <button className="cx-btn" onClick={() => startGame('w')}>♔ White</button>
              <button className="cx-btn" onClick={() => startGame('b')}>♚ Black</button>
              <button className="cx-btn" onClick={() => startGame('random')}>Random</button>
            </div>
          </>
        ) : <p className="opacity-70">Only the configured players can start a game.</p>}
      </div>
    );
    if (doc.lobby) {
      const tally = Object.entries(doc.wins).map(([e, n]) => `${nameOf(e)} ${n}`).join(' · ');
      return (
        <div className="w-full max-w-[480px] mx-auto px-4 mt-8">
          <div className="text-6xl text-center">♞</div>
          <p className="text-center mt-2 opacity-80">One long game, a move whenever you each have a minute.</p>
          {tally && <p className="text-center text-sm mt-2 opacity-70">Wins: {tally}</p>}
          {startPanel}
          <p className="text-center text-xs opacity-60 mt-6">Signed in as {nameOf(me)}</p>
          {msg && <p className="mt-2 text-sm text-red-300 text-center">{msg}</p>}
        </div>
      );
    }
    const cells = Array.from({ length: 64 }, (_, k) => (view ? 63 - k : k));
    const chk = !doc.over && inCheck(pos) ? pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1;
    const targets = new Map(legal.filter((m) => m.from === sel).map((m) => [m.to, pos.board[m.to] !== '.' || m.to === pos.ep]));
    const turnEmail = doc.turn === 'w' ? doc.white : doc.black;
    const turnName = nameOf(turnEmail);
    const banner = doc.over ? doc.result
      : myTurn ? (inCheck(pos) ? 'Your move (you are in check)' : 'Your move')
      : myColor ? `Waiting for ${turnName}` : `${turnName} to move (you are watching)`;
    return (
      <div className="w-full max-w-[480px] mx-auto px-2">
        <div className="flex justify-between text-sm opacity-80 mt-1">
          <span>⚪ {nameOf(doc.white)}{doc.wins[doc.white] ? ` · ${doc.wins[doc.white]} wins` : ''}</span>
          <span>⚫ {nameOf(doc.black)}{doc.wins[doc.black] ? ` · ${doc.wins[doc.black]} wins` : ''}</span>
        </div>
        <div data-testid="banner" className="text-center font-semibold my-2" style={{ color: myTurn ? '#ffd966' : '#f3ead8' }}>{banner}</div>
        <div className="grid grid-cols-8 border-4 border-[#5a3c22] rounded-md overflow-hidden" data-testid="board">
          {cells.map((i) => {
            const ch = pos.board[i], dark = (i >> 3) % 2 !== (i & 7) % 2;
            const cls = ['cx-sq', dark ? 'cx-d' : 'cx-l'];
            if (i === doc.from || i === doc.to) cls.push('cx-last');
            if (i === sel) cls.push('cx-sel');
            if (i === chk) cls.push('cx-chk');
            if (targets.has(i)) cls.push('cx-dot', targets.get(i) ? 'cx-cap' : '');
            return (
              <div key={i} className={cls.join(' ')} data-sq={i} onClick={() => tap(i)} style={{ fontSize: 'min(10.5vw, 48px)' }}>
                {ch !== '.' && <Piece ch={ch} who={whoOf(ch === 'K' ? doc.white : doc.black)} idx={i} />}
              </div>
            );
          })}
        </div>
        {doc.over && startPanel}
        {!doc.over && myColor && !myTurn && (() => {
          const mine = doc.ping && doc.ping.by === me ? doc.ping : null;
          const wait = mine ? Math.max(0, Math.ceil((10 * 60000 - (now - mine.at)) / 60000)) : 0;
          return (
            <div className="mt-3 text-center">
              <button className="cx-btn" disabled={wait > 0} style={wait > 0 ? { opacity: 0.5 } : undefined} onClick={() => void cloud?.ping(me!, (doc.ping?.seq ?? 0) + 1).then(() => cloud.announce(evt('ping', me!, turnEmail, doc.n, doc.games))).catch((e) => setMsg(String(e.message || e)))}>
                Ping {nameOf(turnEmail)}
              </button>
              <div className="text-xs opacity-70 mt-1">{wait > 0 ? `Pinged. You can ping again in ${wait} min.` : "Nudge them: \"I'm waiting for you\""}</div>
            </div>
          );
        })()}
        {promo && (
          <div className="flex justify-center gap-2 mt-3">
            {['q', 'r', 'b', 'n'].map((q) => (
              <button key={q} className="cx-btn" style={{ padding: 6 }} onClick={() => commit({ ...promo, promo: q })}>
                <span style={{ display: 'inline-block', width: 44 }}><Piece ch={doc.turn === 'w' ? q.toUpperCase() : q} who={whoOf(doc.turn === 'w' ? doc.white : doc.black)} /></span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 text-xs opacity-70 leading-5" data-testid="moves">
          {doc.moves.length ? doc.moves.map((m, k) => `${((doc.n - doc.moves.length + k) >> 1) + 1}${(doc.n - doc.moves.length + k) % 2 ? '…' : '.'} ${m}`).join('  ') : 'No moves yet. White starts.'}
        </div>
        {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
      </div>
    );
  };

  return (
    <div className="g-chess overflow-y-auto" style={{ position: "fixed", inset: 0 }}>
      <style>{CSS}</style>
      <div className="flex items-center gap-3 p-2">
        <ExitButton onExit={onExit} />
        <h1 className="text-lg font-bold">Coffee Table Chess</h1>
        <button aria-label="Menu" className="cx-btn ml-auto" style={{ padding: '4px 12px', fontSize: 20 }} onClick={() => setMenu(true)} data-testid="gear">⚙</button>
      </div>
      {menuPanel}
      {body()}
    </div>
  );
}
