import React, { Suspense, lazy, useMemo, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { chessPlayers, firebaseConfig } from '../../shared/firebaseConfig';
import { load, save } from '../../shared/storage';
import { isTestCopy } from '../../shared/testCopy';
import { Board, MoveList, Shell } from './Board';
import { SocialPostButton } from '../../shared/socialPost';
import { t } from '../../shared/kidsMode';
import { meta } from './meta';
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
    <Shell title={meta.title} left={<ExitButton onExit={onExit} />}>
      <div className="w-full max-w-[480px] mx-auto px-4 mt-6 flex flex-col gap-3 text-center">
        <div className="text-6xl" aria-hidden="true">♞</div>
        {isTestCopy() ? <p className="text-sm opacity-80">{t("Playing a friend online isn't in the test app.", 'אי אפשר לשחק אונליין באפליקציית הניסיון.')}</p> : <>
          <button className="cx-btn cx-main" onClick={() => { window.location.hash = '#/online/chess'; }}>{t('Play a friend online', 'משחקים אונליין עם חברים')}</button>
          <p className="text-sm opacity-80 -mt-1">{t('Live, or a move whenever each of you has a minute. You send them a link.', 'בזמן אמת, או מהלך בכל פעם שיש דקה פנויה. שולחים קישור ומתחילים.')}</p>
        </>}
        <button className="cx-btn" onClick={() => setLocal(true)}>{saved?.moves.length ? t('Go on with the game on this device', 'ממשיכים את המשחק במכשיר הזה') : t('Two players on this device', 'שני שחקנים במכשיר הזה')}</button>
        <p className="text-sm opacity-80 -mt-1">{t('No sign-in needed.', 'לא צריך להתחבר.')}</p>
      </div>
    </Shell>
  );
}

function OnePhone({ onExit, onMenu }: GameProps & { onMenu: () => void }) {
  const [g, setG] = useState<Local>(() => load<Local | null>('chess', 'table', null) ?? fresh());
  const [turnBoard, setTurnBoard] = useState(false);
  const set = (n: Local) => { setG(n); save('chess', 'table', n); };
  const st = status(g.pos), white = g.pos.turn === 'w';
  const side = white ? t('White', 'הלבן') : t('Black', 'השחור'), waiting = white ? t('Black', 'השחור') : t('White', 'הלבן');
  const move = (m: Move) => set({ pos: apply(g.pos, m), from: m.from, to: m.to, moves: [...g.moves, san(g.pos, m)] });
  const again = () => { if (st !== 'play' || g.moves.length < 2 || window.confirm(t('Clear the board and start again?', 'לנקות את הלוח ולהתחיל מחדש?'))) set(fresh()); };
  const banner = st === 'checkmate' ? t(`Checkmate. ${waiting} wins.`, `מט! ${waiting} ניצח.`) : st === 'stalemate' ? t('Stalemate. A draw.', 'פט. תיקו.') : st === 'draw' ? t('A draw.', 'תיקו.')
    : t(`${side} to move${inCheck(g.pos) ? ', in check' : ''}`, `התור של ${side}${inCheck(g.pos) ? '. שח!' : ''}`);
  return (
    <Shell title={meta.title} left={<ExitButton onExit={onExit} />} right={<button className="cx-btn" style={{ padding: '4px 12px' }} onClick={onMenu}>{t('Menu', 'תפריט')}</button>}>
      <div className="w-full max-w-[480px] mx-auto px-2 pb-6">
        <div data-testid="banner" role="status" className="text-center font-semibold my-2 text-[#ffd966]">{banner}</div>
        <Board pos={g.pos} last={[g.from, g.to]} flip={turnBoard && g.pos.turn === 'b'} canMove={st === 'play'} onMove={move} />
        <div className="flex justify-center gap-2 mt-4 flex-wrap">
          <button className="cx-btn" aria-pressed={turnBoard} onClick={() => setTurnBoard(!turnBoard)}>{turnBoard ? t('Keep the board still', 'להשאיר את הלוח במקום') : t('Turn the board each move', 'לסובב את הלוח בכל תור')}</button>
          <button className={`cx-btn ${st === 'play' ? '' : 'cx-main'}`} onClick={again}>{t('New game', 'משחק חדש')}</button>
          {st === 'checkmate' && <SocialPostButton className="cx-btn" />}
        </div>
        <MoveList moves={g.moves} />
      </div>
    </Shell>
  );
}
