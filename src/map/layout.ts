/** Fictional game-house layout for this portable copy. */
import type { RoomId, SpotId } from '../shared/types';

export const TILE = 16;
const OX = 4; // street strip left of the yard
export const COLS = 52 + OX;
export const ROWS = 36;

export type Floor = 'grass' | 'walk' | 'rail' | 'dirt' | 'wood' | 'carpet' | 'ktile' | 'btile';
export type Kind = Floor | 'wall' | 'door' | 'window' | 'windowAC' | 'streetdoor';

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

/** Furniture and props, drawn by art.ts. `solid` blocks walking on every tile of the box. */
export type PropKind =
  | 'tree' | 'spool' | 'pallets' | 'gardenbed' | 'pool' | 'herbs' | 'can' | 'reel'
  | 'shelf' | 'sofaV' | 'sofaH' | 'coffee' | 'rug' | 'roomba' | 'plant' | 'lamp'
  | 'bed' | 'nightstand' | 'wardrobe' | 'bedrug'
  | 'fridge' | 'counterTop' | 'stove' | 'sink' | 'counterLow' | 'urn' | 'plata'
  | 'shower' | 'toilet' | 'basin' | 'puddle' | 'mat' | 'streettree';
export interface Prop extends Box { kind: PropKind; solid: boolean }

const R = (hx: number, hy: number, w: number, h: number): Box => ({ x: hx + OX, y: hy, w, h });
const P = (hx: number, hy: number): Pt => ({ x: hx + OX, y: hy });

/** Room interiors (floor boxes); a room may have several. */
export const ROOM_BOXES: Record<RoomId, Box[]> = {
  yard:[R(1,15,9,15)], 'living-room':[R(11,15,14,15)], bedroom:[R(26,15,14,15)],
  kitchen:[R(11,2,14,12)], bathroom:[R(26,2,14,12)],
};
const ROOM_FLOOR: Record<RoomId, Floor> = {yard:'dirt','living-room':'wood',bedroom:'carpet',kitchen:'ktile',bathroom:'btile'};
const WALL_BOXES = [R(0,14,11,17),R(10,14,16,17),R(25,14,16,17),R(10,1,16,14),R(25,1,16,14)];
export const DOORS=[P(10,20),P(25,20),P(18,14),P(32,14)];
export const STREET_DOOR=[P(0,20)];
export const WINDOWS:{at:Pt;ac?:boolean}[]=[{at:P(14,30),ac:true},{at:P(30,30)},{at:P(20,1)}];
export const PROPS:Prop[]=[
  {kind:'gardenbed',...R(2,16,1,4),solid:true},{kind:'pool',...R(4,24,3,3),solid:true},
  {kind:'reel',...R(8,21,1,1),solid:false},{kind:'tree',...R(2,23,1,1),solid:false},
  {kind:'roomba',...R(15,22,1,1),solid:true},{kind:'coffee',...R(20,19,2,2),solid:true},
  {kind:'bed',...R(32,19,2,3),solid:true},{kind:'wardrobe',...R(37,19,1,3),solid:true},
  {kind:'counterTop',...R(16,4,5,1),solid:true},{kind:'counterLow',...R(15,9,6,1),solid:true},
  {kind:'shower',...R(36,4,3,3),solid:true},{kind:'puddle',...R(30,9,1,1),solid:false},
];
export interface Spot { trigger: Pt; objects: Pt[]; face: Dir; label: string }
export type Dir='up'|'down'|'left'|'right';
const tiles=(b:Box):Pt[]=>Array.from({length:b.w*b.h},(_,i)=>({x:b.x+i%b.w,y:b.y+Math.floor(i/b.w)}));
const spot=(x:number,y:number,dx:number,dy:number,face:Dir,label:string):Spot=>({trigger:P(x,y),objects:[P(x+dx,y+dy)],face,label});
export const SPOTS:Record<SpotId,Spot>={
  'street-door':spot(1,20,-1,0,'left','Street door'), 'bunny-wall':spot(3,18,-1,0,'left','Garden'),
  'fps-wall':spot(7,29,0,1,'down','Back wall'), bed:spot(32,22,0,-1,'up','Bed'),
  'bedroom-wardrobe':spot(36,20,1,0,'right','Wardrobe'), 'living-floor':spot(14,22,1,0,'right','Roomba'),
  'living-coffee':spot(20,21,0,-1,'up','Chess'), 'living-windows':spot(14,29,0,1,'down','Windows'),
  'kitchen-cabinets':spot(18,5,0,-1,'up','Cabinets'), 'kitchen-counter':spot(17,8,0,1,'down','Counter'),
  'bathroom-floor':spot(30,8,0,1,'down','Floor'), 'turtle-pool':spot(7,25,-1,0,'left','Turtle pool'),
};
export const START:Pt&{dir:Dir}={...P(17,21),dir:'down'};

// ---------------------------------------------------------------- grid

export const GRID: Kind[][] = [];
export const ROOM_AT: (RoomId | null)[][] = [];
const SOLID: boolean[][] = [];

(function build() {
  for (let y = 0; y < ROWS; y++) {
    GRID.push(new Array<Kind>(COLS).fill('grass'));
    ROOM_AT.push(new Array<RoomId | null>(COLS).fill(null));
  }
  // the boulevard behind the street door: sidewalk, tram rails, sidewalk
  for (let y = 0; y < ROWS; y++) {
    GRID[y][0] = 'walk';
    GRID[y][1] = 'rail';
    GRID[y][2] = 'rail';
    GRID[y][3] = 'walk';
  }
  for (const b of WALL_BOXES)
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++)
        if (y === b.y || y === b.y + b.h - 1 || x === b.x || x === b.x + b.w - 1) GRID[y][x] = 'wall';
  for (const id of Object.keys(ROOM_BOXES) as RoomId[])
    for (const b of ROOM_BOXES[id])
      for (const t of tiles(b)) {
        GRID[t.y][t.x] = ROOM_FLOOR[id];
        ROOM_AT[t.y][t.x] = id;
      }
  for (const d of DOORS) GRID[d.y][d.x] = 'door';
  for (const d of STREET_DOOR) GRID[d.y][d.x] = 'streetdoor';
  for (const w of WINDOWS) GRID[w.at.y][w.at.x] = w.ac ? 'windowAC' : 'window';
  // doors belong to the room below / to the right of them for the room banner
  for (const d of DOORS) ROOM_AT[d.y][d.x] = ROOM_AT[d.y + 1]?.[d.x] ?? ROOM_AT[d.y][d.x + 1] ?? null;

  for (let y = 0; y < ROWS; y++) {
    SOLID.push([]);
    for (let x = 0; x < COLS; x++) {
      const k = GRID[y][x];
      // only the house and yard are walkable; the street outside is scenery
      SOLID[y][x] = !(ROOM_AT[y][x] && (k === 'door' || ROOM_FLOOR[ROOM_AT[y][x]!] === k));
    }
  }
  for (const p of PROPS) if (p.solid) for (const t of tiles(p)) SOLID[t.y][t.x] = true;
})();

export const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const walkable = (x: number, y: number) => inBounds(x, y) && !SOLID[y][x];
export const isWall = (x: number, y: number) => {
  if (!inBounds(x, y)) return false;
  const k = GRID[y][x];
  return k === 'wall' || k === 'window' || k === 'windowAC' || k === 'streetdoor';
};

/** The spot whose trigger is this tile, or whose object occupies it. */
export function spotAt(x: number, y: number, which: 'trigger' | 'object'): SpotId | null {
  for (const id of Object.keys(SPOTS) as SpotId[]) {
    const s = SPOTS[id];
    if (which === 'trigger' ? s.trigger.x === x && s.trigger.y === y : s.objects.some((o) => o.x === x && o.y === y)) return id;
  }
  return null;
}

export const DIRS: Record<Dir, Pt> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

/** Breadth-first path from `from` to `to` (both walkable). Returns the steps after `from`, or null. */
export function findPath(from: Pt, to: Pt): Pt[] | null {
  if (!walkable(to.x, to.y)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  const start = from.y * COLS + from.x;
  prev[start] = start;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cx = cur % COLS, cy = (cur / COLS) | 0;
    if (cx === to.x && cy === to.y) {
      const path: Pt[] = [];
      for (let c = cur; c !== start; c = prev[c]) path.push({ x: c % COLS, y: (c / COLS) | 0 });
      return path.reverse();
    }
    for (const d of Object.values(DIRS)) {
      const nx = cx + d.x, ny = cy + d.y;
      if (!walkable(nx, ny)) continue;
      const n = ny * COLS + nx;
      if (prev[n] !== -1) continue;
      prev[n] = cur;
      queue.push(n);
    }
  }
  return null;
}

/** Where a tap on tile (x, y) should walk to: the tile itself, a spot's trigger, or the nearest reachable neighbour. */
export function tapTarget(from: Pt, x: number, y: number): Pt | null {
  if (!inBounds(x, y)) return null;
  const spot = spotAt(x, y, 'object');
  if (spot) return SPOTS[spot].trigger;
  if (walkable(x, y)) return { x, y };
  let best: Pt | null = null, bestLen = Infinity;
  for (const d of Object.values(DIRS)) {
    const n = { x: x + d.x, y: y + d.y };
    const p = walkable(n.x, n.y) ? findPath(from, n) : null;
    if (p && p.length < bestLen) { best = n; bestLen = p.length; }
  }
  return best;
}