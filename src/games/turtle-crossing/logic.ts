/**
 * Rules of Pool Crossing (the old fox, chicken and grain puzzle, in the yard). Plain TS with no DOM, so
 * scripts/check-turtle-crossing.ts can prove every level.
 *
 * Bentzi paddles a float between the two sides of the turtle pool. Nobody eats anything where he is.
 * In a place he has left: Rosie goes for the rabbits (unless her bone is there to chew), and rabbits go for the plants.
 */
export type Kind = 'rosie' | 'rabbit' | 'plant' | 'pot' | 'bone';
/** near: where everyone starts. far: where they want to be. stone: the turtles' stone in the middle (some levels). */
export type Place = 'near' | 'stone' | 'far';
export const KINDS: readonly Kind[] = ['rosie', 'rabbit', 'plant', 'pot', 'bone'];
/** Places taken on the float and on the stone. */
export const SIZE: Record<Kind, number> = { rosie: 1, rabbit: 1, plant: 1, pot: 2, bone: 1 };

export interface Rules {
  /** Who has to cross, in the order they stand. */
  cast: readonly Kind[];
  /** Places on the float besides the paddler's. */
  seats: number;
  /** Room on the turtles' stone, 0 when it can't be used. */
  stone: number;
}

export interface State {
  /** Where each member of the cast is. Whoever sits on the float counts as being where the float is. */
  at: readonly Place[];
  float: Place;
}

/** One paddle: who comes along (indexes into the cast) and where to. */
export interface Move { load: number[]; to: Place }

export interface Trouble { place: Place; eater: Kind; food: Kind; who: number[] }

export const placesOf = (r: Rules): Place[] => (r.stone > 0 ? ['near', 'stone', 'far'] : ['near', 'far']);
export const start = (r: Rules): State => ({ at: r.cast.map(() => 'near' as Place), float: 'near' });
export const solved = (s: State) => s.float === 'far' && s.at.every((p) => p === 'far');
export const sizeOf = (r: Rules, ids: readonly number[]) => ids.reduce((n, i) => n + SIZE[r.cast[i]], 0);

/** Everything that would be eaten among these if Bentzi weren't there: who goes for whom, at most one pair of each sort. */
export function dangers(r: Rules, ids: readonly number[], place: Place): Trouble[] {
  const of = (k: Kind) => ids.filter((i) => r.cast[i] === k);
  const rosie = of('rosie'), rabbits = of('rabbit'), plants = [...of('plant'), ...of('pot')], out: Trouble[] = [];
  if (rosie.length && rabbits.length && !of('bone').length) out.push({ place, eater: 'rosie', food: 'rabbit', who: [rosie[0], rabbits[0]] });
  if (rabbits.length && plants.length) out.push({ place, eater: 'rabbit', food: r.cast[plants[0]], who: [rabbits[rabbits.length - 1], plants[0]] });
  return out;
}
export const troubleAmong = (r: Rules, ids: readonly number[], place: Place): Trouble | null => dangers(r, ids, place)[0] ?? null;

export const idsAt = (s: State, place: Place) => s.at.flatMap((p, i) => (p === place ? [i] : []));

/** Why this paddle can't set off, or null when it can. A paddle that ends in trouble is allowed: that is how you lose. */
export function refuse(r: Rules, s: State, m: Move): 'same' | 'nowhere' | 'full' | 'away' | 'stone' | null {
  if (m.to === s.float) return 'same';
  if (!placesOf(r).includes(m.to)) return 'nowhere';
  if (m.load.some((i) => s.at[i] !== s.float)) return 'away';
  if (sizeOf(r, m.load) > r.seats) return 'full';
  if (m.to === 'stone' && sizeOf(r, idsAt(s, 'stone')) + sizeOf(r, m.load) > r.stone) return 'stone';
  return null;
}

/** The state after the paddle, and what went wrong in the place he left, if anything did. */
export function paddle(r: Rules, s: State, m: Move): { state: State; trouble: Trouble | null } {
  const left = idsAt(s, s.float).filter((i) => !m.load.includes(i));
  return {
    state: { at: s.at.map((p, i) => (m.load.includes(i) ? m.to : p)), float: m.to },
    trouble: troubleAmong(r, left, s.float),
  };
}

// ---------------------------------------------------------------- solver

/** Two rabbits are the same to the puzzle, so states are compared by how many of each kind are where. */
export function keyOf(r: Rules, s: State): string {
  const n = new Map<string, number>();
  s.at.forEach((p, i) => n.set(r.cast[i] + p, (n.get(r.cast[i] + p) ?? 0) + 1));
  return s.float + KINDS.map((k) => `${n.get(k + 'near') ?? 0}${n.get(k + 'stone') ?? 0}${n.get(k + 'far') ?? 0}`).join('');
}

/** Every different paddle from here that can set off, safe or not. */
export function moves(r: Rules, s: State): Move[] {
  const here = idsAt(s, s.float), loads: number[][] = [], seen = new Set<string>();
  const add = (from: number, load: number[]) => {
    const key = load.map((i) => r.cast[i]).sort().join();
    if (!seen.has(key)) { seen.add(key); loads.push(load); }
    for (let k = from; k < here.length; k++) {
      const next = [...load, here[k]];
      if (sizeOf(r, next) <= r.seats) add(k + 1, next);
    }
  };
  add(0, []);
  return placesOf(r).flatMap((to) => loads.map((load) => ({ load, to })).filter((m) => !refuse(r, s, m)));
}

/** The fewest paddles from here to everyone across, or null when it can't be done. */
export function solve(r: Rules, from: State): Move[] | null {
  if (solved(from)) return [];
  const seen = new Set([keyOf(r, from)]);
  let edge: { s: State; path: Move[] }[] = [{ s: from, path: [] }];
  while (edge.length) {
    const next: typeof edge = [];
    for (const { s, path } of edge)
      for (const m of moves(r, s)) {
        const { state, trouble } = paddle(r, s, m);
        const key = keyOf(r, state);
        if (trouble || seen.has(key)) continue;
        if (solved(state)) return [...path, m];
        seen.add(key);
        next.push({ s: state, path: [...path, m] });
      }
    edge = next;
  }
  return null;
}
