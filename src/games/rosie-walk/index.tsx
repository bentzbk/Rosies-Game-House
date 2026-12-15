import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameProps } from '../../shared/types';
import { ExitButton } from '../../shared/ExitButton';
import { getHighScore, load, save, submitScore } from '../../shared/storage';
import { Engine, readRunSave, type Hud, type RunSave } from './engine';
import { readLocalRun, watchLocalRun, writeLocalRun } from '../../shared/localRun';
import { DOGS, type DogDef } from './dogs';
import { drawBone, drawDog } from './art';
import { newPlay } from './bones';
import { GARDENS } from './gardens';
import { DISTRICTS, previousWalk } from './world';
import { Movable, Stick, type Spot } from './Stick';
import { WALKS, starsFor, walkDef, type MKind, type StopKind } from './walk';
import { meta } from './meta';

const WALK_SAVE = previousWalk ? meta.id : 'rosie-walk-jaffa';
const switchWalk = (previous: boolean) => {
  const url = new URL(window.location.href);
  if (previous) url.searchParams.set('rw-previous', ''); else url.searchParams.delete('rw-previous');
  window.location.assign(url);
};

type Screen = 'start' | 'pick' | 'album' | 'brief' | 'play' | 'coach' | 'meet' | 'played' | 'place' | 'clear' | 'over';

const CSS = `
.g-rosie-walk { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; font-family: "Rubik", system-ui, sans-serif; color: #1f2f46; }
.g-rosie-walk .rw-h { font-family: "Secular One", "Rubik", sans-serif; }
.g-rosie-walk .rw-card { background: #fbf3df; border: 3px solid #1f2f46; border-radius: 10px; box-shadow: 0 0 0 5px #fbf3df, 0 0 0 8px #d2684a, 0 16px 40px rgba(31,47,70,.45); }
.g-rosie-walk .rw-btn { font-family: "Secular One", sans-serif; border: 3px solid #1f2f46; border-radius: 10px; box-shadow: 0 4px 0 #1f2f46; }
.g-rosie-walk .rw-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 #1f2f46; }
.g-rosie-walk .rw-chip { background: #fbf3df; border: 2px solid #1f2f46; border-radius: 999px; padding: 2px 9px; font-weight: 600; font-size: 13px; line-height: 18px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.g-rosie-walk .rw-out { -webkit-text-stroke: 5px #fbf3df; paint-order: stroke fill; }
@keyframes rw-pop { 0% { transform: scale(.8); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
.g-rosie-walk .rw-pop { animation: rw-pop .18s ease-out both; }
@keyframes rw-task { 0%, 100% { transform: scale(1) } 30% { transform: scale(1.08) } }
.g-rosie-walk .rw-task { animation: rw-task .6s ease-out; }
@media (prefers-reduced-motion: reduce) { .g-rosie-walk .rw-pop, .g-rosie-walk .rw-task { animation: none; } }
`;
const NO_HUD: Hud = { mode: 'walk', score: 0, clock: 0, paws: 3, leg: 0, stops: [], task: '', moment: '', me: 0, them: 0, need: 1, a: '', charge: 1 };

/** Where the joystick and A sit until the player moves them: the middle of each, 0..1 of the screen. */
const SPOTS: { stick: Spot; a: Spot } = { stick: { x: 0.81, y: 0.89 }, a: { x: 0.53, y: 0.91 } };

export default function Game({ onExit }: GameProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const [resume, setResume] = useState(() => readRunSave(readLocalRun(WALK_SAVE)));
  const oldRun = !previousWalk && readRunSave(readLocalRun(meta.id))?.mode === 'play';
  const [screen, setScreen] = useState<Screen>('start');
  const screenRef = useRef<Screen>('start');
  const [hud, setHud] = useState<Hud>(NO_HUD);
  const [lv, setLv] = useState(0);
  const [dog, setDog] = useState(0);
  const [won, setWon] = useState(false);
  const [coach, setCoach] = useState<MKind>('trash');
  const [best, setBest] = useState(() => getHighScore(meta.id));
  const [newBest, setNewBest] = useState(false);
  const [unlocked, setUnlocked] = useState(() => load<number>(meta.id, 'unlocked', 0));
  const [stars, setStars] = useState<number[]>(() => load<number[]>(meta.id, 'stars', []));
  const [pals, setPals] = useState<number[]>(() => load<number[]>(meta.id, 'pals', []));
  const [got, setGot] = useState([false, false, false]);
  const [muted, setMuted] = useState(() => load<boolean>(meta.id, 'muted', false));
  const [paused, setPaused] = useState(false);
  const [say, setSay] = useState<{ who: string; what: string } | null>(null);
  const sayT = useRef(0);
  const [spots, setSpots] = useState<{ stick: Spot; a: Spot }>(() => ({ ...SPOTS, ...load<Partial<typeof SPOTS>>(meta.id, 'spots', {}) }));
  const move = (k: 'stick' | 'a', p: Spot) => setSpots((o) => ({ ...o, [k]: p }));

  const go = (s: Screen) => {
    screenRef.current = s;
    setScreen(s);
  };

  useEffect(() => {
    if (document.getElementById('rw-fonts')) return;
    const l = document.createElement('link');
    l.id = 'rw-fonts';
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700&family=Secular+One&display=swap';
    document.head.appendChild(l);
  }, []);

  useLayoutEffect(() => {
    const eng = new Engine(canvasRef.current!, {
      onHud: setHud,
      onMoment: (k) => {
        const seen = load<string[]>(meta.id, 'seen2', []);
        if (seen.includes(k)) return false;
        save(meta.id, 'seen2', [...seen, k]);
        setCoach(k);
        go('coach');
        return true;
      },
      onMeet: (id) => { setDog(id); go('meet'); },
      onPlayOver: (ok, id) => {
        setDog(id);
        setWon(ok);
        if (ok) {
          const all = load<number[]>(meta.id, 'pals', []);
          if (!all.includes(id)) save(meta.id, 'pals', [...all, id]);
          setPals(load<number[]>(meta.id, 'pals', []));
        }
        go('played');
      },
      onEnd: (ok) => {
        const w = eng.walk, i = w.def.i;
        setNewBest(submitScore(meta.id, w.score));
        setBest(getHighScore(meta.id));
        if (ok) {
          const all = load<number[]>(meta.id, 'stars', []);
          all[i] = Math.max(all[i] ?? 0, starsFor(w));
          save(meta.id, 'stars', all);
          setStars([...all]);
          setGot([true, w.paws >= 3, w.biscuits >= w.allBiscuits * 0.8]);
          const un = Math.max(load<number>(meta.id, 'unlocked', 0), i + 1);
          save(meta.id, 'unlocked', un);
          setUnlocked(un);
        }
        const next = { mode: 'checkpoint', level: ok ? i + 1 : i } satisfies RunSave;
        writeLocalRun(WALK_SAVE, next);
        setResume(next);
        go(ok ? 'clear' : 'over');
      },
      onSay: (who, what) => {
        setSay({ who, what });
        window.clearTimeout(sayT.current);
        sayT.current = window.setTimeout(() => setSay(null), 3000);
      },
    });
    eng.sfx.muted = muted;
    engRef.current = eng;
    if (window.location.search.includes('rwdebug')) (window as unknown as { __rw: Engine }).__rw = eng;
    const fit = () => eng.layout(wrapRef.current!.clientWidth, wrapRef.current!.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrapRef.current!);
    eng.idle();
    const saveRun = watchLocalRun(() => {
      const screen = screenRef.current;
      if (screen === 'play' || screen === 'coach' || screen === 'meet' || screen === 'played' || screen === 'place') {
        writeLocalRun(WALK_SAVE, eng.snapshot(screen === 'place' ? 'play' : screen));
      }
    });
    return () => {
      saveRun();
      ro.disconnect();
      eng.stop();
      eng.sfx.suspend();
      window.clearTimeout(sayT.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (!document.hidden) {
        if (screenRef.current !== 'play' && screenRef.current !== 'place') engRef.current?.start();
        return;
      }
      engRef.current?.pause();
      if (screenRef.current === 'play') setPaused(true);
    };
    const key = (e: KeyboardEvent) => {
      if (!engRef.current || screenRef.current !== 'play' || e.repeat) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      engRef.current.key(e.code, e.type === 'keydown');
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, []);

  const brief = (i: number) => { setLv(i); go('brief'); };
  const begin = useCallback((i: number) => {
    const eng = engRef.current!;
    eng.sfx.unlock();
    setLv(i);
    setNewBest(false);
    setPaused(false);
    setSay(null);
    eng.startWalk(i);
    go('play');
    writeLocalRun(WALK_SAVE, eng.snapshot('play'));
  }, []);
  const continueRun = () => {
    const s = readRunSave(readLocalRun(WALK_SAVE)) ?? resume;
    if (!s) { brief(unlocked); return; }
    if (s.mode === 'checkpoint') { brief(s.level); return; }
    const eng = engRef.current!;
    eng.sfx.unlock();
    setLv(s.level);
    setPaused(false);
    setNewBest(false);
    setSay(null);
    eng.restore(s);
    setDog(eng.play?.id ?? eng.walk.meet?.id ?? 0);
    setWon(eng.play?.won ?? false);
    if (eng.walk.moment) setCoach(eng.walk.moment.kind);
    go(s.scene);
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    save(meta.id, 'muted', m);
    if (engRef.current) engRef.current.sfx.muted = m;
  };
  const home = () => { engRef.current?.idle(); go('start'); };
  const unpause = () => { engRef.current!.resume(); setPaused(false); };

  const def = walkDef(lv);
  const inGame = ['play', 'coach', 'meet', 'played', 'place'].includes(screen);
  const playing = hud.mode === 'play';

  return (
    <div className="g-rosie-walk fixed inset-0 flex justify-center overflow-hidden bg-[#1f2f46]" style={{ touchAction: 'none' }} onContextMenu={(e) => e.preventDefault()}>
      <style>{CSS}</style>
      <div className="relative flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-[#1f2f46]">
      <div ref={wrapRef} className="relative min-h-0 w-full flex-1 overflow-hidden bg-[#a9bf73]">
        <canvas ref={canvasRef} className="absolute inset-0 block" style={{ touchAction: 'none' }} />

        {inGame && (
          <div className="pointer-events-none absolute inset-x-0 top-0 px-2 pt-2">
            <div className="flex items-center justify-between gap-2">
              <div className="pointer-events-auto flex gap-1.5">
                <ExitButton onExit={onExit} className="!rounded-lg !border-[#1f2f46] !bg-[#fbf3df] !text-[#1f2f46]" />
                <button onClick={toggleMute} aria-label={muted ? 'Sound on' : 'Mute'} className="h-[30px] w-[34px] rounded-lg border-2 border-[#1f2f46] bg-[#fbf3df] text-[14px]">{muted ? '🔇' : '🔊'}</button>
                <button onClick={() => { if (screenRef.current !== 'play') return; engRef.current!.pause(); go('place'); }} aria-label="Move the joystick" className="flex h-[30px] w-[34px] items-center justify-center rounded-lg border-2 border-[#1f2f46] bg-[#fbf3df]">
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="#1f2f46"><path d="M10 0l3 4h-2v5h5V7l4 3-4 3v-2h-5v5h2l-3 4-3-4h2v-5H4v2L0 10l4-3v2h5V4H7z" /></svg>
                </button>
              </div>
              {!playing && (
                <div className={`rw-h rw-out text-[26px] leading-none tabular-nums ${hud.clock < 12 ? 'text-[#c2402a]' : ''}`} aria-label="Time left">
                  {Math.floor(hud.clock / 60)}:{String(Math.floor(hud.clock % 60)).padStart(2, '0')}
                </div>
              )}
              <div className="rw-chip !px-2" aria-label={`${hud.paws} paws left`}>{[0, 1, 2].map((i) => <Paw key={i} on={i < hud.paws} />)}</div>
            </div>
            {!playing && !hud.moment && (
              <div className="mr-[104px] mt-2">
                <div key={hud.leg} className="rw-task origin-left rounded-xl border-[3px] border-[#1f2f46] bg-[#fbf3df] px-3 py-1.5">
                  <div className="flex gap-1">{hud.stops.map((k, i) => <StopPip key={i} kind={k} state={i < hud.leg ? 2 : i === hud.leg ? 1 : 0} />)}</div>
                  <div className="rw-h mt-0.5 text-[17px] leading-tight">{hud.task}</div>
                </div>
              </div>
            )}
            {playing && screen === 'play' && <BoneHud h={hud} name={DOGS[dog].name} />}
          </div>
        )}

        {say && screen === 'play' && !playing && !hud.moment && (
          <div className="rw-pop pointer-events-none absolute inset-x-6 bottom-[142px] rounded-xl border-[3px] border-[#1f2f46] bg-[#fbf3df] px-3 py-2 text-[16px]">
            <b>{say.who}:</b> {say.what}
          </div>
        )}

        {inGame && (
          <div className="pointer-events-none absolute inset-0">
            {screen === 'place' && (
              <div className="pointer-events-auto absolute inset-0 bg-[#1f2f46]/55">
                <div className="rw-card mx-auto mt-[140px] w-[270px] px-5 py-4 text-center">
                  <div className="rw-h text-[21px] leading-tight">Drag the joystick and A</div>
                  <p className="mt-1 text-[15px]">Put them where your thumb likes them.</p>
                  <Big onClick={() => { save(meta.id, 'spots', spots); engRef.current!.resume(); go('play'); }}>DONE</Big>
                  <Small wide onClick={() => setSpots(SPOTS)}>PUT THEM BACK</Small>
                </div>
              </div>
            )}
            <Movable at={spots.stick} moving={screen === 'place'} onMove={(p) => move('stick', p)}>
              <Stick dim={!!hud.moment} onDir={(d, side) => { if (d) engRef.current?.sfx.unlock(); engRef.current?.setDir(d, side); }} />
            </Movable>
            <Movable at={spots.a} moving={screen === 'place'} onMove={(p) => move('a', p)}>
              <AButton h={hud} onDown={() => { if (screenRef.current === 'play' && !paused) { engRef.current!.sfx.unlock(); engRef.current!.press(); } }} onUp={() => engRef.current?.release()} />
            </Movable>
          </div>
        )}
      </div>

        {paused && screen === 'play' && (
          <button className="absolute inset-0 flex items-center justify-center bg-[#1f2f46]/50" onClick={unpause}>
            <span className="rw-card px-8 py-6"><span className="rw-h block text-[28px]">Paused</span>Tap to keep walking</span>
          </button>
        )}

        {screen === 'start' && (
          <Overlay low>
            <div className="text-[13px] font-semibold text-[#c2553a]">Out of the yard, into Yafo</div>
            <h1 className="rw-h mt-0.5 text-[36px] leading-[1]">Rosie's Big Walk</h1>
            <p className="mt-2 text-[16px] leading-snug">Walk with the joystick and follow the biscuits from stop to stop. Find treasure, see friends, race dogs for bones. Keep Rosie off garbage and kids!</p>
            <div className="mt-2 text-[14px]">Best score <b>{best}</b></div>
            <div className="text-[11px] opacity-60">Streets after © OpenStreetMap contributors</div>
            <Big onClick={continueRun}>{resume || unlocked ? `CONTINUE: WALK ${(resume?.level ?? unlocked) + 1}` : 'GO FOR A WALK'}</Big>
            {oldRun && <Small wide onClick={() => switchWalk(true)}>CONTINUE PREVIOUS MAP</Small>}
            {previousWalk && <Small wide onClick={() => switchWalk(false)}>RETURN TO YAFO MAP</Small>}
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <Small onClick={() => go('pick')}>WALKS</Small>
              <Small onClick={() => go('album')}>DOGS {pals.length}/{DOGS.length}</Small>
              <Small onClick={onExit}>MAP</Small>
            </div>
          </Overlay>
        )}

        {screen === 'pick' && (
          <Overlay>
            <h2 className="rw-h text-[26px] leading-none">Choose a walk</h2>
            <div className="mt-3 space-y-2 overflow-y-auto" style={{ maxHeight: '58dvh', touchAction: 'pan-y' }}>
              {DISTRICTS.map((d, k) => (
                <div key={d.name} className="flex items-center gap-2 text-left">
                  <div className="flex-1 text-[15px] font-semibold">{d.name}</div>
                  {[0, 1, 2].map((j) => {
                    const i = k * 3 + j;
                    return (
                      <button key={i} disabled={i > unlocked} onClick={() => brief(i)} aria-label={`Walk ${i + 1}, ${stars[i] ?? 0} stars`}
                        className="h-[46px] w-[56px] rounded-lg border-2 border-[#1f2f46] text-[15px] font-bold disabled:opacity-30"
                        style={{ background: ['#f9dd9c', '#f2b48c', '#9db4d6'][j] }}>
                        {i + 1}
                        <span className="block text-[10px] leading-none tracking-wider">{'★'.repeat(stars[i] ?? 0) || ' '}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {unlocked >= WALKS && <Small wide onClick={() => brief(unlocked)}>ENDLESS WALK {unlocked + 1}</Small>}
            <Small wide onClick={home}>BACK</Small>
          </Overlay>
        )}

        {screen === 'album' && (
          <Overlay>
            <h2 className="rw-h text-[26px] leading-none">Rosie's friends</h2>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {DOGS.map((d, i) => (
                <div key={d.name} className="rounded-lg border-2 border-[#1f2f46] bg-[#f3e2b5] pb-1">
                  <DogPic dog={d} hidden={!pals.includes(i)} h={46} />
                  <div className="text-[12px] font-semibold leading-tight">{pals.includes(i) ? d.name : '?'}</div>
                </div>
              ))}
            </div>
            <Small wide onClick={home}>BACK</Small>
          </Overlay>
        )}

        {screen === 'brief' && (
          <Overlay>
            <div className="text-[14px] font-semibold text-[#c2553a]">Walk {lv + 1}</div>
            <h2 className="rw-h text-[27px] leading-[1.05]">{def.name}</h2>
            <ol className="mt-3 space-y-2 text-left text-[16px]">
              {def.stops.map((k, i) => (
                <li key={i} className="flex items-center gap-2.5"><StopPip kind={k} state={1} /><span>{stopName(k, k === 'dog' ? def.dogs[def.stops.slice(0, i).filter((q) => q === 'dog').length] : 0)}</span></li>
              ))}
            </ol>
            <p className="mt-3 text-left text-[15px] leading-snug">Follow the <b>biscuits</b> and the <b>arrow</b>. Walk around the <b className="text-[#c2402a]">red circles</b>: inside one, Rosie goes for it.</p>
            <Big onClick={() => begin(lv)}>LET'S GO</Big>
            <Small wide onClick={home}>BACK</Small>
          </Overlay>
        )}

        {screen === 'coach' && (
          <Overlay high>
            <h2 className="rw-h text-[27px] leading-[1.05]">{coach === 'trash' ? 'Rosie smells garbage!' : 'Rosie sees a kid!'}</h2>
            <p className="mt-2 text-[17px] leading-snug">
              {coach === 'trash' ? <>A marker slides along the bar. Press <b>A</b> when it is on the <b className="text-[#2f8a4c]">green</b> to pull her back.</>
                : <><b>Hold A</b> to calm her. <b>Let go</b> when the bar reaches the <b className="text-[#2f8a4c]">green</b>.</>}
            </p>
            <p className="mt-2 text-[15px] opacity-80">{coach === 'trash' ? 'If she gets there first she eats it, and you lose a paw.' : 'If she gets too excited she barks, and you lose a paw.'}</p>
            <Big onClick={() => { engRef.current!.thaw(); go('play'); }}>GOT IT</Big>
          </Overlay>
        )}

        {screen === 'meet' && (
          <Overlay>
            <DogPic dog={DOGS[dog]} h={100} />
            <h2 className="rw-h text-[29px] leading-none">{DOGS[dog].name} wants to play!</h2>
            <p className="mt-2 text-[16px]">{DOGS[dog].line}</p>
            <ul className="mt-3 space-y-2 text-left text-[16px] leading-snug">
              <Rule icon={<BonePic />}>Grab bones. <b>First to {newPlay(dog, 1).need} wins.</b> Gold counts as 2.</Rule>
              <Rule icon={<b className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#c0386a] text-[#faf6e6]">A</b>}><b>Bark</b> when they are in your circle: they drop a bone.</Rule>
              {GARDENS[dog].join("").includes("o") && <Rule icon={<span className="block h-[20px] w-[30px] rounded-[50%] border-[4px] border-[#8f6238] bg-[#2a1b12]" />}><b>Burrow:</b> jump in, come out the other side.</Rule>}
              {GARDENS[dog].join("").includes("~") && <Rule icon={<span className="block h-[20px] w-[30px] rounded-[50%] bg-[#8a6238]" />}><b>Mud</b> slows you down.</Rule>}
              {DOGS[dog].loud > 0 && <Rule icon={<span className="block h-[28px] w-[28px] rounded-full border-[3px] border-[#c83c28] bg-[#c83c28]/25" />}><b className="text-[#c2402a]">Red circle:</b> {DOGS[dog].name} will bark. Get out of it!</Rule>}
            </ul>
            <Big onClick={() => { engRef.current!.startPlay(); engRef.current!.ready(); go('play'); }}>PLAY!</Big>
            <Small wide onClick={() => { engRef.current!.resumeWalk('skip'); go('play'); }}>NOT NOW</Small>
          </Overlay>
        )}

        {screen === 'played' && (
          <Overlay>
            <DogPic dog={DOGS[dog]} h={130} />
            <h2 className="rw-h text-[29px] leading-none">{won ? `${DOGS[dog].name} is a friend!` : `${DOGS[dog].name} got there first`}</h2>
            <p className="rw-h mt-2 text-[22px]">Rosie {hud.me} : {hud.them} {DOGS[dog].name}</p>
            <p className="mt-1 text-[16px]">{won ? '+250 points' : 'That costs a paw.'}</p>
            {won || hud.paws < 2 ? <Big onClick={() => { go('play'); engRef.current!.resumeWalk(won ? 'won' : 'lost'); }}>KEEP WALKING</Big>
              : <><Big onClick={() => { engRef.current!.again(); go('play'); }}>PLAY AGAIN</Big><Small wide onClick={() => { go('play'); engRef.current!.resumeWalk('lost'); }}>KEEP WALKING</Small></>}
          </Overlay>
        )}

        {(screen === 'clear' || screen === 'over') && (
          <Overlay>
            <div className="text-[14px] font-semibold text-[#c2553a]">Walk {lv + 1}: {def.name}</div>
            <h2 className="rw-h text-[30px] leading-none">{screen === 'clear' ? 'What a good girl!' : engRef.current!.walk.why}</h2>
            {screen === 'clear' ? (
              <ul className="mx-auto mt-3 w-fit space-y-0.5 text-left text-[17px]">
                {['Finished the walk', 'Kept all 3 paws', 'Got the biscuits'].map((s, i) => (
                  <li key={s} className="flex items-center gap-2"><span className="text-[28px] leading-none" style={{ color: got[i] ? '#e3a83c' : '#dccfae', WebkitTextStroke: '1.2px #1f2f46' }}>★</span><span className={got[i] ? '' : 'opacity-50'}>{s}</span></li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[16px]">Stops done: {hud.leg} of {def.stops.length}</p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="Score" n={hud.score} />
              <Stat label={newBest ? 'New best!' : 'Best'} n={best} />
            </div>
            {screen === 'clear' ? <Big onClick={() => brief(lv + 1)}>NEXT WALK</Big> : <Big onClick={() => begin(lv)}>RETRY</Big>}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Small onClick={home}>MENU</Small>
              <Small onClick={onExit}>MAP</Small>
            </div>
          </Overlay>
        )}
      </div>
    </div>
  );
}

const stopName = (k: StopKind, dog: number) => (k === 'treasure' ? 'Dig up a treasure' : k === 'friend' ? 'Say hi to a friend' : k === 'dog' ? `Play with ${DOGS[dog].name}` : previousWalk ? 'Back home' : 'Back to start');
/** Two rows of bones filling up: whoever fills theirs first wins. */
function BoneHud({ h, name }: { h: Hud; name: string }) {
  const row = (n: string, k: number, col: string) => (
    <div className="flex items-center gap-2">
      <span className="w-[78px] truncate text-[15px] font-bold" style={{ color: col }}>{n}</span>
      <span className="h-[14px] flex-1 overflow-hidden rounded-full border-2 border-[#1f2f46] bg-white"><span className="block h-full transition-[width] duration-150" style={{ width: `${Math.min(1, k / h.need) * 100}%`, background: col }} /></span>
      <span className="rw-h w-[46px] text-right text-[17px] leading-none tabular-nums">{k}/{h.need}</span>
    </div>
  );
  return (
    <div className="mx-auto mt-2 max-w-[360px] space-y-1 rounded-xl border-[3px] border-[#1f2f46] bg-[#fbf3df] px-3 py-1.5">
      {row('Rosie', h.me, '#1f7f78')}
      {row(name, h.them, '#c2553a')}
    </div>
  );
}
const Rule = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (
  <li className="flex items-center gap-3"><span className="flex w-[34px] shrink-0 justify-center">{icon}</span><span>{children}</span></li>
);
const BonePic = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.setTransform(88, 0, 0, 88, 0, 0);
    c.clearRect(0, 0, 2, 2);
    drawBone(c, 0.4, 0.4, 1, false);
  }, []);
  return <canvas ref={ref} width={70} height={70} className="h-[34px] w-[34px]" aria-hidden />;
};
/** The big A button: shows what it does right now, and fills up as a bark recharges. */
function AButton({ h, onDown, onUp }: { h: Hud; onDown: () => void; onUp: () => void }) {
  const ready = h.charge >= 1;
  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1" style={{ opacity: h.a ? 1 : 0.6 }}>
      <button
        aria-label={h.a ? `A: ${h.a.toLowerCase()}` : 'A'}
        className="relative h-[58px] w-[58px] touch-none overflow-hidden rounded-full border-[3px] border-[#1c1a30] bg-[#8a3357] shadow-[0_4px_0_#2e2462] active:translate-y-[3px] active:shadow-none"
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); onDown(); }}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <span className="absolute inset-x-0 bottom-0 bg-[#c0386a]" style={{ height: `${h.charge * 100}%` }} />
        <span className="relative font-arcade text-[18px] text-[#faf6e6]">A</span>
      </button>
      <span className="rw-h rw-out h-[16px] text-[15px] leading-none" style={{ opacity: ready ? 1 : 0.5 }}>{h.a}</span>
    </div>
  );
}
/** A stop on the walk: 0 later, 1 now, 2 done. */
function StopPip({ kind, state }: { kind: StopKind; state: number; key?: React.Key }) {
  const icon = { treasure: '✦', friend: '☺', dog: '♥', home: '⌂' }[kind];
  return (
    <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#1f2f46] text-[14px] font-bold leading-none"
      style={{ background: state === 2 ? '#2f8f86' : state === 1 ? '#f0bd4f' : '#efe3c4', color: state === 2 ? '#fff' : '#1f2f46', opacity: state === 0 ? 0.6 : 1 }} aria-hidden>
      {state === 2 ? '✓' : icon}
    </span>
  );
}

function Overlay({ children, low, high }: { children: React.ReactNode; low?: boolean; high?: boolean }) {
  return (
    <div className={`absolute inset-0 flex justify-center px-6 ${high ? 'items-start pt-[70px]' : low ? 'items-end bg-[#1f2f46]/25 pb-8' : 'items-center bg-[#1f2f46]/40'}`}>
      <div className="rw-card rw-pop max-h-[94%] w-full max-w-[340px] overflow-y-auto px-5 py-5 text-center">{children}</div>
    </div>
  );
}
const Big = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
  <button className="rw-btn mt-4 w-full bg-[#e3a83c] py-3 text-[20px]" onClick={onClick}>{children}</button>
);
const Small = ({ children, onClick, wide }: { children: React.ReactNode; onClick: () => void; wide?: boolean }) => (
  <button className={`rw-btn bg-[#fbf3df] px-1 py-2 text-[14px] ${wide ? 'mt-3 w-full' : ''}`} onClick={onClick}>{children}</button>
);
const Stat = ({ label, n }: { label: string; n: number }) => (
  <div className="rounded-lg bg-[#f0dfbd] py-2">
    <div className="text-[13px] font-semibold opacity-80">{label}</div>
    <div className="rw-h text-[26px] leading-tight tabular-nums">{n}</div>
  </div>
);
const Paw = ({ on }: { on: boolean; key?: React.Key }) => (
  <svg width="19" height="19" viewBox="0 0 20 20" className="inline-block" aria-hidden>
    <g fill={on ? '#d2684a' : '#dccfae'}><ellipse cx="10" cy="13" rx="5" ry="4" /><circle cx="4" cy="8.5" r="2.1" /><circle cx="8" cy="5" r="2.1" /><circle cx="12" cy="5" r="2.1" /><circle cx="16" cy="8.5" r="2.1" /></g>
  </svg>
);

function DogPic({ dog, h, hidden }: { dog: DogDef; h: number; hidden?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!, px = h * 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, px * 1.5, px);
    c.scale(px / 1.5, px / 1.5);
    drawDog(c, 1.05, 1.38, dog.look, 1, 'pant', false, 0.4, 0.5);
    if (hidden) {
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = '#b9a884';
      c.fillRect(0, 0, 4, 4);
      c.globalCompositeOperation = 'source-over';
    }
  }, [dog, h, hidden]);
  return <canvas ref={ref} width={h * 3} height={h * 2} style={{ width: h * 1.5, height: h }} className="mx-auto block max-w-full" aria-hidden />;
}
