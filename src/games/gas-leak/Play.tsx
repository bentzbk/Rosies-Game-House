import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExitButton } from '../../shared/ExitButton';
import { SocialPostButton } from '../../shared/socialPost';
import { extra } from '../../shared/extras';
import { isHebrew, t } from '../../shared/kidsMode';
import { LEVELS } from './levels';
import { meta } from './meta';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import {
  COLS,
  COUNTDOWN_S,
  DC,
  DR,
  PRESSURE_LIMIT,
  ROWS,
  acCell,
  canPlace,
  dangerCells,
  flameAt,
  flames,
  type Flame,
  parSeconds,
  solidGrid,
  startLive,
  stepLive,
  tickMs,
  windField,
  type Cell,
  type Dir,
  type Fan,
  type LiveState,
  type Strength,
} from './sim';
import { Bentzi, Boom, CELL, CeilingFan, Defs, DirIcon, ExitWhoosh, FanSprite, FurniturePiece, GasPuff, Room, Shai, SofaSet, VB_H, VB_W, WindArrow, X0, Y0, cx, cy } from './art';
import { sfx, startHiss, stopHiss } from './sound';

type Phase = 'countdown' | 'flowing' | 'pooling' | 'won' | 'boom';
type Attempt = {
  mode: 'play'; levelIdx: number; phase: 'countdown' | 'flowing';
  fans: Fan[]; sel: number | null; live: LiveState;
  clock: { cd: number; acc: number; elapsed: number };
};
type Save = Attempt | { mode: 'checkpoint'; levelIdx: number };

export function savedRun(): Save | null {
  const s = readLocalRun(meta.id) as Save | null;
  if (!s || !Number.isInteger(s.levelIdx) || !LEVELS[s.levelIdx]) return null;
  if (s.mode === 'checkpoint') return s;
  if (s.mode !== 'play' || !['countdown', 'flowing'].includes(s.phase) || !s.clock ||
      ![s.clock.cd, s.clock.acc, s.clock.elapsed].every(Number.isFinite) || !s.live?.head ||
      !Array.isArray(s.live.trail) || s.live.outcome !== 'flowing' || !Array.isArray(s.fans) ||
      (s.sel !== null && (!Number.isInteger(s.sel) || !s.fans[s.sel]))) return null;
  const cell = (c: Cell) => c && Number.isInteger(c.r) && Number.isInteger(c.c) && c.r >= 0 && c.r < ROWS && c.c >= 0 && c.c < COLS;
  if (!cell(s.live.head) || !s.live.trail.every(cell) ||
      !s.fans.every(f => cell(f) && [0, 1, 2, 3].includes(f.dir) && [1, 2, 3].includes(f.s))) return null;
  return s;
}
export function saveCheckpoint(levelIdx: number) {
  writeLocalRun(meta.id, { mode: 'checkpoint', levelIdx } satisfies Save);
}

const POOL_MS = 85;
/** How many recent trail cells stay visible as lingering gas. */
const TRAIL_SHOWN = 40;

/** 3 stars at par (+1.5 s), 2 stars within +5 s, otherwise 1. */
export function starsFor(seconds: number, par: number): number {
  if (seconds <= par + 1.5) return 3;
  if (seconds <= par + 5) return 2;
  return 1;
}

export interface PlayProps {
  levelIdx: number;
  resume: Attempt | null;
  best: number;
  bestTime: number | null;
  muted: boolean;
  toggleMute: () => void;
  onExit: () => void;
  onCleared: (levelId: number, seconds: number, stars: number) => void;
  onNext: () => void;
  onMenu: () => void;
}

export function Play({ levelIdx, resume, best, bestTime, muted, toggleMute, onExit, onCleared, onNext, onMenu }: PlayProps) {
  const level = LEVELS[levelIdx];
  const solid = useMemo(() => solidGrid(level), [level]);
  const danger = useMemo(() => dangerCells(level, solid), [level, solid]);
  const par = useMemo(() => parSeconds(level), [level]);
  const [fans, setFans] = useState<Fan[]>(resume?.fans ?? []);
  const [sel, setSel] = useState<number | null>(resume?.sel ?? null);
  const [phase, setPhase] = useState<Phase>(resume?.phase ?? 'countdown');
  const [live, setLive] = useState<LiveState>(() => resume?.live ?? startLive(level));
  const [count, setCount] = useState(resume ? Math.max(0, Math.ceil(resume.clock.cd / 1000)) : COUNTDOWN_S);
  const [elapsed, setElapsed] = useState((resume?.clock.elapsed ?? 0) / 1000);
  const [pool, setPool] = useState<Cell[][]>([]);
  const [poolStep, setPoolStep] = useState(0);
  const [result, setResult] = useState<{ seconds: number; stars: number; newBest: boolean } | null>(null);
  const [run, setRun] = useState(0); // bumps on retry
  const [hit, setHit] = useState<Flame | null>(null);
  const [blocked, setBlocked] = useState<{ r: number; c: number; n: number; why: string } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const cb = useRef({ onCleared, bestTime });
  cb.current = { onCleared, bestTime };

  // The game loop reads these refs so fan edits affect the very next tick.
  const fansRef = useRef(fans);
  fansRef.current = fans;
  const liveRef = useRef(live);
  const clock = useRef({ last: 0, cd: COUNTDOWN_S * 1000, acc: 0, elapsed: 0, ...resume?.clock, pool: 0, shown: -1 });
  const active = useRef(true);
  const flush = useRef(() => {});
  flush.current = () => {
    if (!active.current || (phase !== 'countdown' && phase !== 'flowing') || liveRef.current.outcome !== 'flowing') return;
    const { cd, acc, elapsed } = clock.current;
    writeLocalRun(meta.id, { mode: 'play', levelIdx, phase, fans: fansRef.current, sel, live: liveRef.current, clock: { cd, acc, elapsed } } satisfies Save);
  };
  useEffect(() => watchLocalRun(() => flush.current()), []);

  const wind = useMemo(() => windField(level, fans, solid), [level, fans, solid]);
  const spots = useMemo(() => {
    const out: Cell[] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (canPlace(level, r, c, solid) && !fans.some((f) => f.r === r && f.c === c)) out.push({ r, c });
    return out;
  }, [level, solid, fans]);
  useEffect(() => {
    if (!blocked) return;
    const id = window.setTimeout(() => setBlocked(null), 1600);
    return () => window.clearTimeout(id);
  }, [blocked]);

  useEffect(() => {
    if (resume?.phase === 'flowing' && !document.hidden) startHiss();
    return () => stopHiss();
  }, []);
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) stopHiss();
      else if (phase === 'flowing') startHiss();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'flowing' && phase !== 'pooling') return;
    let raf = 0;
    const loop = (now: number) => {
      const k = clock.current;
      const dt = k.last ? Math.min(100, now - k.last) : 0;
      k.last = now;
      if (!document.hidden && dt > 0) {
        if (phase === 'countdown') {
          k.cd -= dt;
          const n = Math.max(0, Math.ceil(k.cd / 1000));
          setCount(n);
          if (k.cd <= 0) {
            setPhase('flowing');
            startHiss();
            sfx.leak();
            return;
          }
        } else if (phase === 'flowing') {
          k.elapsed += dt;
          k.acc += dt;
          const tenth = Math.floor(k.elapsed / 100);
          if (tenth !== k.shown) {
            k.shown = tenth;
            setElapsed(k.elapsed / 1000);
          }
          const need = tickMs(level, liveRef.current.ticks);
          if (k.acc >= need) {
            k.acc -= need;
            const ns = stepLive(level, fansRef.current, liveRef.current, solid);
            liveRef.current = ns;
            setLive(ns);
            if (ns.pressure > 0 && ns.outcome === 'flowing') sfx.pressure(ns.pressure);
            if (ns.outcome === 'win') {
              stopHiss();
              sfx.win();
              const seconds = Math.round(k.elapsed / 100) / 10;
              setElapsed(seconds);
              const stars = starsFor(seconds, par);
              const prev = cb.current.bestTime;
              setResult({ seconds, stars, newBest: prev === null || seconds < prev });
              active.current = false;
              saveCheckpoint(Math.min(levelIdx + 1, LEVELS.length - 1));
              cb.current.onCleared(level.id, seconds, stars);
              setPhase('won');
              return;
            }
            if (ns.outcome === 'boom') {
              active.current = false;
              saveCheckpoint(levelIdx);
              setHit(ns.hit ?? null);
              stopHiss();
              sfx.boom();
              buzz();
              setPhase('boom');
              return;
            }
            if (ns.outcome === 'burst') {
              active.current = false;
              saveCheckpoint(levelIdx);
              const rings = poolRings(ns.trail, solid, danger);
              const last = rings[rings.length - 1] ?? [];
              setHit(last.map((p) => flameAt(level, p.r, p.c, solid)).find((f) => f) ?? flames(level)[0]?.who ?? null);
              setPool(rings);
              setPoolStep(0);
              setPhase('pooling');
              return;
            }
          }
        } else {
          k.pool += dt;
          if (k.pool >= POOL_MS) {
            k.pool -= POOL_MS;
            setPoolStep((s) => s + 1);
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clock.current.last = 0;
    };
    // run: restart the loop after a retry
  }, [phase, run, level, levelIdx, solid, danger, par]);

  useEffect(() => {
    if (phase === 'pooling' && poolStep >= pool.length) {
      stopHiss();
      sfx.boom();
      buzz();
      setPhase('boom');
    }
  }, [phase, poolStep, pool.length]);

  const canEdit = phase === 'countdown' || phase === 'flowing';
  const fansLeft = level.fans - fans.length;

  const onBoardTap = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canEdit) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VB_W;
    const y = ((e.clientY - rect.top) / rect.height) * VB_H;
    const c = Math.floor((x - X0) / CELL);
    const r = Math.floor((y - Y0) / CELL);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) {
      setSel(null);
      return;
    }
    const idx = fans.findIndex((f) => f.r === r && f.c === c);
    if (idx >= 0) {
      if (sel === idx) rotate(idx);
      else {
        setSel(idx);
        sfx.turn();
      }
      return;
    }
    if (!canPlace(level, r, c, solid) || fansLeft <= 0) {
      sfx.nope();
      setSel(null);
      const piece = level.furniture.find((f) => r >= f.r && r < f.r + f.h && c >= f.c && c < f.c + f.w);
      const why =
        fansLeft <= 0
          ? t('No fans left. Tap a fan to re-aim it.', 'נגמרו המאווררים. נוגעים במאוורר כדי לכוון אותו מחדש.')
          : piece
            ? t(`Can't put a fan on the ${FURNITURE_NAME[piece.kind]}. Fans go on free floor (blue dots).`, `אי אפשר לשים מאוורר על ${FURNITURE_NAME[piece.kind]}. מאווררים עומדים רק על רצפה פנויה (נקודות כחולות).`)
            : level.ceilingFans.some((f) => f.r === r && f.c === c)
              ? t("Can't put a fan under the ceiling fan.", 'אי אפשר לשים מאוורר מתחת למאוורר התקרה.')
              : t("Can't block the kitchen doorway.", 'אי אפשר לחסום את הכניסה למטבח.');
      setBlocked((b) => ({ r, c, n: (b?.n ?? 0) + 1, why }));
      return;
    }
    setBlocked(null);
    // New fans point up by default, unless that faces a wall.
    const dir: Dir = r > 0 && !solid[r - 1][c] ? 0 : 3;
    setFans((fs) => [...fs, { r, c, dir, s: 1 }]);
    setSel(fans.length);
    sfx.place();
  };

  const rotate = (idx: number) => {
    setFans((fs) => fs.map((f, i) => (i === idx ? { ...f, dir: ((f.dir + 1) % 4) as Dir } : f)));
    sfx.turn();
  };
  const setDir = (dir: Dir) => {
    if (sel === null) return;
    setFans((fs) => fs.map((f, i) => (i === sel ? { ...f, dir } : f)));
    sfx.turn();
  };
  const setStrength = (s: Strength) => {
    if (sel === null) return;
    setFans((fs) => fs.map((f, i) => (i === sel ? { ...f, s } : f)));
    sfx.power(s);
  };
  const removeSel = () => {
    if (sel === null) return;
    setFans((fs) => fs.filter((_, i) => i !== sel));
    setSel(null);
    sfx.remove();
  };

  const retry = () => {
    stopHiss();
    active.current = true;
    saveCheckpoint(levelIdx);
    const st = startLive(level);
    liveRef.current = st;
    clock.current = { last: 0, cd: COUNTDOWN_S * 1000, acc: 0, elapsed: 0, pool: 0, shown: -1 };
    setLive(st);
    setFans([]);
    setSel(null);
    setCount(COUNTDOWN_S);
    setElapsed(0);
    setPool([]);
    setPoolStep(0);
    setResult(null);
    setHit(null);
    setPhase('countdown');
    setRun((n) => n + 1);
  };

  const selFan = canEdit && sel !== null ? fans[sel] : null;
  const head = live.head;
  const pressure = live.outcome === 'flowing' ? live.pressure : 0;
  // Lingering gas: the most recent trail cells, each drawn once.
  const trail = useMemo(() => {
    const seen = new Set<number>();
    const out: { p: Cell; i: number }[] = [];
    for (let i = live.trail.length - 2; i >= 0 && out.length < TRAIL_SHOWN; i--) {
      const p = live.trail[i];
      const key = p.r * COLS + p.c;
      if (seen.has(key) || (p.r === head.r && p.c === head.c)) continue;
      seen.add(key);
      out.push({ p, i });
    }
    return out.reverse();
  }, [live.trail, head.r, head.c]);
  const poolShown = pool.slice(0, poolStep).flat();
  const near = (p: Cell | null | undefined) => !!p && Math.abs(head.r - p.r) + Math.abs(head.c - p.c) <= 3;
  const tense = phase === 'pooling' || (phase === 'flowing' && pressure >= 3);
  const mood = phase === 'boom' ? 'boom' : phase === 'won' ? 'relieved' : tense || (phase === 'flowing' && near(level.bentzi)) ? 'worried' : 'chill';
  const shaiMood = phase === 'boom' ? 'boom' : tense || (phase === 'flowing' && near(level.shai?.candle)) ? 'worried' : 'calm';
  // Shai stands in the middle of his yoga mat.
  const shaiSpot = useMemo(() => {
    if (!level.shai) return { x: 0, y: 0 };
    const at = level.shai.at;
    const mat = level.furniture.find((f) => f.kind === 'mat' && at.r >= f.r && at.r < f.r + f.h && at.c >= f.c && at.c < f.c + f.w);
    return mat ? { x: X0 + (mat.c + mat.w / 2) * CELL, y: Y0 + (mat.r + mat.h / 2) * CELL } : { x: cx(at.c), y: cy(at.r) };
  }, [level]);
  const boomAt = hit === 'shai' && level.shai ? level.shai.candle : level.bentzi ?? level.shai?.candle ?? null;
  const leaking = phase !== 'countdown';
  const headMs = Math.min(900, tickMs(level, live.ticks));
  const seeping = leaking && live.ticks < 3 && live.trail.length === 1;

  // Rosie naps on the sofa cell furthest from Bentzi.
  const rosie = useMemo(() => {
    let bestCell: Cell | null = null;
    let bestD = 0;
    for (const f of level.furniture)
      if (f.kind === 'sofa')
        for (let r = f.r; r < f.r + f.h; r++)
          for (let c = f.c; c < f.c + f.w; c++) {
            const b = level.bentzi ?? { r: -9, c: -9 };
            const d = Math.abs(r - b.r) + Math.abs(c - b.c);
            if (d > bestD) {
              bestD = d;
              bestCell = { r, c };
            }
          }
    return bestCell;
  }, [level]);

  return (
    <div className={`gl-screen ${phase === 'boom' ? 'gl-shake' : ''}`}>
      <div className="gl-top">
        <ExitButton onExit={onExit} className="gl-exit" />
        <div className="gl-top-title">
          <span className="gl-lvl">{t('LEVEL', 'שלב')} {level.id}</span> {extra(`gas-${level.id}-name`, level.name)}
        </div>
        <button className="gl-mute" onClick={toggleMute} aria-label={muted ? t('Sound on', 'להפעיל צליל') : t('Mute', 'להשתיק')}>
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
      <div className="gl-board-wrap">
        <svg direction="ltr" ref={svgRef} viewBox={`0 0 ${VB_W} ${VB_H}`} className="gl-board" style={{ aspectRatio: `${VB_W} / ${VB_H}` }} onPointerDown={onBoardTap}>
          <Defs />
          <Room open={level.open} source={level.source} acOn={!!level.ac} />
          {danger.map((d) => (
            <circle key={`${d.r},${d.c}`} cx={cx(d.c)} cy={cy(d.r)} r={CELL * 0.62} fill="url(#gl-danger)" />
          ))}
          {canEdit &&
            wind.map((row, r) =>
              row.map((w, c) =>
                solid[r][c] ? null : (
                  <g key={`${r},${c}`} opacity={phase === 'flowing' ? 0.6 : 1}>
                    <WindArrow r={r} c={c} x={w.x} y={w.y} />
                  </g>
                ),
              ),
            )}
          {canEdit && fansLeft > 0 && (
            <g className="gl-spots" opacity={phase === 'countdown' ? 0.9 : 0.45}>
              {spots.map((p) => (
                <circle key={`${p.r},${p.c}`} cx={cx(p.c)} cy={cy(p.r)} r="2.6" fill="#2f8f9d" />
              ))}
            </g>
          )}
          <SofaSet pieces={level.furniture.filter((f) => f.kind === 'sofa')} rosie={rosie} />
          {level.furniture.map((f, i) =>
            f.kind === 'sofa' ? null : (
              <g key={i}>
                <FurniturePiece f={f} />
              </g>
            ),
          )}
          {blocked && (
            <g key={blocked.n} className="gl-nope" transform={`translate(${cx(blocked.c)} ${cy(blocked.r)})`}>
              <circle r="15" fill="#fff" opacity="0.85" />
              <path d="M-8 -8 L8 8 M8 -8 L-8 8" stroke="#c0392b" strokeWidth="4.5" strokeLinecap="round" />
            </g>
          )}
          {level.bentzi && <Bentzi r={level.bentzi.r} c={level.bentzi.c} mood={mood} />}
          {level.shai && <Shai x={shaiSpot.x} y={shaiSpot.y} mood={shaiMood} />}
          {level.ac && <FanSprite r={acCell().r} c={acCell().c} dir={level.ac.dir} s={level.ac.s} fixed spinning />}
          {trail.map(({ p, i }, n) => (
            <g key={`t${p.r},${p.c}`} opacity={0.45 + (0.5 * (n + 1)) / trail.length}>
              <GasPuff r={p.r} c={p.c} k={i} />
            </g>
          ))}
          {poolShown.map((p, i) => (
            <g key={`p${i}`}>
              <GasPuff r={p.r} c={p.c} k={i} />
            </g>
          ))}
          {fans.map((f, i) => (
            <g key={i}>
              <FanSprite {...f} selected={i === sel && canEdit} spinning />
            </g>
          ))}
          {leaking && phase !== 'won' && (
            <g className="gl-head" style={{ transform: `translate(${cx(head.c) - cx(0)}px, ${cy(head.r) - cy(0)}px)`, transition: `transform ${headMs}ms linear` }}>
              <g className={pressure > 0 ? 'gl-pressure' : ''} style={{ transformOrigin: `${cx(0)}px ${cy(0)}px`, transform: seeping ? `scale(${0.5 + live.ticks * 0.25})` : undefined }}>
                <GasPuff r={0} c={0} k={0} big />
              </g>
            </g>
          )}
          {phase === 'won' && live.exit && <ExitWhoosh r={head.r} />}
          {level.ceilingFans.map((f, i) => (
            <g key={i}>
              <CeilingFan r={f.r} c={f.c} />
            </g>
          ))}
          {phase === 'boom' && boomAt && <Boom r={boomAt.r} c={boomAt.c} />}
        </svg>
        {phase === 'countdown' && (
          <div className="gl-countdown" key={count}>
            <div className="gl-count">{count > 0 ? count : t('GAS!', 'גז!')}</div>
            <div className="gl-count-tip">{extra(`gas-${level.id}-tip`, level.tip)}</div>
          </div>
        )}
        {phase === 'won' && result && (
          <div className="gl-card gl-card-low gl-card-win">
            <div className="gl-card-title gl-good">{t('AIRED OUT!', 'האוויר נקי!')}</div>
            <div className="gl-stars" aria-label={t(`${result.stars} stars`, `כוכבים: ${result.stars}`)}>
              {[1, 2, 3].map((n) => (
                <span key={n} className={n <= result.stars ? 'on' : ''}>
                  ★
                </span>
              ))}
            </div>
            <div className="gl-text">
              {t('Time', 'זמן:')} <b>{secs(result.seconds)}</b> {result.newBest ? t('· new best!', '· שיא חדש!') : bestTime !== null ? `· ${t('best', 'שיא:')} ${secs(bestTime)}` : ''}
            </div>
            <div className="gl-text gl-small">
              {t('Levels cleared:', 'שלבים שעברתם:')} <b>{Math.max(best, level.id)}</b> · {t('3★ under ', '3★ מתחת ל־') + secs(par + 1.5)}
            </div>
            <div className="gl-row">
              <button className="gl-btn gl-btn-go" onClick={onNext}>
                {levelIdx + 1 < LEVELS.length ? t('NEXT ▶', 'הלאה ◀') : t('FINISH', 'סיום')}
              </button>
              <button className="gl-btn" onClick={retry}>
                {t('RETRY', 'שוב')}
              </button>
              <button className="gl-btn" onClick={onExit}>
                {t('MAP', 'מפה')}
              </button>
              <SocialPostButton className="gl-btn" />
            </div>
          </div>
        )}
        {phase === 'boom' && (
          <div className="gl-card gl-card-low">
            <div className="gl-text">
              {live.outcome === 'boom'
                ? hit === 'shai'
                  ? t("The gas reached Shai's candle. Namaste… BOOM.", 'הגז הגיע לנר של שי. נמסטה… בום.')
                  : extra('gas-boom', t('The gas reached Bentzi and his birthday candle.', 'הגז הגיע לבנצי ולנר יום ההולדת שלו.'))
                : hit === 'shai'
                  ? t("The gas got stuck, filled the room and found Shai's candle.", 'הגז נתקע, מילא את החדר ומצא את הנר של שי.')
                  : extra('gas-stuck', t("The gas got stuck, filled the room and found Bentzi's birthday candle.", 'הגז נתקע, מילא את החדר ומצא את נר יום ההולדת של בנצי.'))}
            </div>
            <div className="gl-text gl-small">
              {isHebrew() ? <>שלב {level.id} · שלבים שעברתם: <b>{best}</b></> : <>Level {level.id} · Best: <b>{best}</b> {best === 1 ? 'level' : 'levels'} cleared</>}
            </div>
            <div className="gl-row">
              <button className="gl-btn gl-btn-go" onClick={retry}>
                {t('RETRY', 'שוב')}
              </button>
              <button className="gl-btn" onClick={onMenu}>
                {t('LEVELS', 'שלבים')}
              </button>
              <button className="gl-btn" onClick={onExit}>
                {t('MAP', 'מפה')}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="gl-panel">
        {selFan ? (
          <div className="gl-controls">
            <div className="gl-group">
              <span className="gl-label">{t('AIM', 'כיוון')}</span>
              <div className="gl-keys" dir="ltr">
              {([0, 1, 2, 3] as Dir[]).map((d) => (
                <button key={d} className={`gl-ctl ${selFan.dir === d ? 'on' : ''}`} onClick={() => setDir(d)} aria-label={[t('Up', 'למעלה'), t('Right', 'ימינה'), t('Down', 'למטה'), t('Left', 'שמאלה')][d]}>
                  <DirIcon dir={d} />
                </button>
              ))}
              </div>
            </div>
            <div className="gl-group">
              <span className="gl-label">{t('POWER', 'עוצמה')}</span>
              <div className="gl-keys" dir="ltr">
              {([1, 2, 3] as Strength[]).map((s) => (
                <button key={s} className={`gl-ctl gl-pow ${selFan.s === s ? 'on' : ''}`} onClick={() => setStrength(s)} aria-label={t(`Power ${s}`, `עוצמה ${s}`)}>
                  {s}
                </button>
              ))}
              <button className="gl-ctl gl-del" onClick={removeSel} aria-label={t('Remove fan', 'להוריד את המאוורר')}>
                ✕
              </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={`gl-hint ${pressure > 0 || blocked ? 'gl-warn' : ''}`}>
            {blocked && canEdit
              ? blocked.why
              : phase === 'countdown'
              ? t('Get ready! Fans can go down already.', 'להתכונן! כבר אפשר להניח מאווררים.')
              : phase === 'flowing'
                ? pressure > 0
                  ? `${t('Gas is building up! Redirect it!', 'הגז מצטבר! מהר, לכוון אותו אחרת!')} ${'●'.repeat(pressure)}${'○'.repeat(PRESSURE_LIMIT - pressure)}`
                  : fansLeft > 0
                    ? t('Tap the floor to place a fan. Tap a fan to aim it.', 'נוגעים ברצפה כדי להניח מאוורר, ובמאוורר כדי לכוון אותו.')
                    : t('No fans left. Tap a fan to re-aim it.', 'נגמרו המאווררים. נוגעים במאוורר כדי לכוון אותו מחדש.')
                : phase === 'pooling'
                  ? t('Uh oh…', 'אוי לא…')
                  : ''}
          </div>
        )}
        <div className="gl-bottom">
          <div className="gl-supply" aria-label={t(`${fansLeft} fans left`, `מאווררים שנשארו: ${fansLeft}`)}>
            {Array.from({ length: level.fans }, (_, i) => (
              <span key={i} className={`gl-fan-dot ${i < fansLeft ? '' : 'used'}`}>
                <svg viewBox="-14 -14 28 28" width="22" height="22">
                  <circle r="12" fill="#f7fbfc" stroke="#1f6f7a" strokeWidth="2.5" />
                  {[0, 120, 240].map((a) => (
                    <ellipse key={a} rx="3.4" ry="7" cy="-4.5" fill="#7fc8d6" transform={`rotate(${a})`} />
                  ))}
                  <circle r="2.4" fill="#1f6f7a" />
                </svg>
              </span>
            ))}
          </div>
          <div className="gl-timer" aria-label={t('Time', 'זמן')}>
            ⏱ {secs(elapsed)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Seconds with their unit: 3.2s, or 3.2 שנ׳. */
const secs = (s: number) => t(`${s.toFixed(1)}s`, `${s.toFixed(1)} שנ׳`);

const FURNITURE_NAME: Record<string, string> = {
  sofa: t('sofa', 'הספה'),
  table: t('coffee table', 'שולחן הסלון'),
  plant: t('plant', 'העציץ'),
  armchair: t('armchair', 'הכורסה'),
  tv: t('TV stand', 'שידת הטלוויזיה'),
  dogbed: t("Rosie's bed", 'המיטה של רוזי'),
  cabinet: t('bookcase', 'ארון הספרים'),
  dining: t('dining table', 'שולחן האוכל'),
  counter: t('kitchen counter', 'השיש של המטבח'),
  lamp: t('floor lamp', 'המנורה'),
  chair: t('chair', 'הכיסא'),
  mat: t('yoga mat', 'מזרן היוגה'),
  candle: t("Shai's candle", 'הנר של שי'),
};

/** Short rumble on phones that support it. */
function buzz() {
  try {
    navigator.vibrate?.([80, 40, 160]);
  } catch {}
}

/** Rings of cells the pooled gas spreads over (breadth-first from its trail) until it reaches Bentzi. */
function poolRings(trail: Cell[], solid: boolean[][], danger: Cell[]): Cell[][] {
  const seen = new Set(trail.map((p) => p.r * COLS + p.c));
  let frontier = [trail[trail.length - 1]];
  const rings: Cell[][] = [];
  const isDanger = (p: Cell) => danger.some((d) => d.r === p.r && d.c === p.c);
  if (danger.length === 0) return rings;
  for (let guard = 0; guard < 40 && frontier.length; guard++) {
    const next: Cell[] = [];
    for (const p of frontier)
      for (let d = 0; d < 4; d++) {
        const r = p.r + DR[d];
        const c = p.c + DC[d];
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS || solid[r][c] || seen.has(r * COLS + c)) continue;
        seen.add(r * COLS + c);
        next.push({ r, c });
      }
    if (!next.length) break;
    rings.push(next);
    if (next.some(isDanger)) break;
    frontier = next;
  }
  return rings;
}
