import React, { Suspense, lazy, useMemo, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { chessPlayers, firebaseConfig } from '../../shared/firebaseConfig';
import { load, save } from '../../shared/storage';
import { isTestCopy } from '../../shared/testCopy';
import { Board, MoveList, Shell } from './Board';
import { apply, inCheck, san, startPos, status, type Move, type Pos } from './rules';

const Household = lazy(() => import('./household'));

interface Local { pos: Pos; from: number; to: number; moves: string[] }
const fresh = (): Local => ({ pos: startPos(), from: -1, to: -1, moves: [] });

/** Coffee Table Chess: two people on this device, or on to online play. */
export default function Chess({ onExit }: GameProps) {
  const [local, setLocal] = useState(() => typeof location !== 'undefined' && (location.search + location.hash).includes('chess-demo'));
  const saved = useMemo(() => load<Local | null>('chess', 'table', null), [local]);
  if (firebaseConfig && chessPlayers) return <Suspense fallback={null}><Household onExit={onExit} /></Suspense>;
  if (local) return <OnePhone onExit={onExit} onMenu={() => setLocal(false)} />;
  return (
    <Shell title="Coffee Table Chess" left={<ExitButton onExit={onExit} />}>
      <div className="w-full max-w-[480px] mx-auto px-4 mt-6 flex flex-col gap-3 text-center">
        <div className="text-6xl" aria-hidden="true">♞</div>
        {isTestCopy() ? <p className="text-sm opacity-80">Playing a friend online isn't in the test app.</p> : <>
          <button className="cx-btn cx-main" onClick={() => { window.location.hash = '#/online/chess'; }}>Play a friend online</button>
          <p className="text-sm opacity-80 -mt-1">Live, or a move whenever each of you has a minute. You send them a link.</p>
        </>}
        <button className="cx-btn" onClick={() => setLocal(true)}>{saved?.moves.length ? 'Go on with the game on this device' : 'Two players on this device'}</button>
        <p className="text-sm opacity-80 -mt-1">No sign-in needed.</p>
        {!isTestCopy() && <a href="https://home-dashboard-bs.web.app/#/play/chess" className="inline-flex justify-center min-h-11 items-center mt-4 underline text-sm">Open the household board</a>}
      </div>
    </Shell>
  );
}

function OnePhone({ onExit, onMenu }: GameProps & { onMenu: () => void }) {
  const [g, setG] = useState<Local>(() => load<Local | null>('chess', 'table', null) ?? fresh());
  const [turnBoard, setTurnBoard] = useState(false);
  const set = (n: Local) => { setG(n); save('chess', 'table', n); };
  const st = status(g.pos), side = g.pos.turn === 'w' ? 'White' : 'Black';
  const move = (m: Move) => set({ pos: apply(g.pos, m), from: m.from, to: m.to, moves: [...g.moves, san(g.pos, m)] });
  const again = () => { if (st !== 'play' || g.moves.length < 2 || window.confirm('Clear the board and start again?')) set(fresh()); };
  const banner = st === 'checkmate' ? `Checkmate. ${side === 'White' ? 'Black' : 'White'} wins.` : st === 'stalemate' ? 'Stalemate. A draw.' : st === 'draw' ? 'A draw.' : `${side} to move${inCheck(g.pos) ? ', in check' : ''}`;
  return (
    <Shell title="Coffee Table Chess" left={<ExitButton onExit={onExit} />} right={<button className="cx-btn" style={{ padding: '4px 12px' }} onClick={onMenu}>Menu</button>}>
      <div className="w-full max-w-[480px] mx-auto px-2 pb-6">
        <div data-testid="banner" role="status" className="text-center font-semibold my-2 text-[#ffd966]">{banner}</div>
        <Board pos={g.pos} last={[g.from, g.to]} flip={turnBoard && g.pos.turn === 'b'} canMove={st === 'play'} onMove={move} />
        <div className="flex justify-center gap-2 mt-4 flex-wrap">
          <button className="cx-btn" aria-pressed={turnBoard} onClick={() => setTurnBoard(!turnBoard)}>{turnBoard ? 'Keep the board still' : 'Turn the board each move'}</button>
          <button className={`cx-btn ${st === 'play' ? '' : 'cx-main'}`} onClick={again}>New game</button>
        </div>
        <MoveList moves={g.moves} />
      </div>
    </Shell>
  );
}
