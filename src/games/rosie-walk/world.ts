/** The saved fictional map remains playable without reading its coordinates into the new map. */
import * as previous from './world-previous';
import * as jaffa from './world-jaffa';
export type { Building, District, Lane, Prop, PropKind, Pt, Sign } from './world-jaffa';

export const previousWalk = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rw-previous');
const world = previousWalk ? previous : jaffa;
export const { W, H, DX, DY, G, DISTRICTS, HOME, RAILS, ground, solid, props, buildings,
  lanes, signs, idx, blocked, mulberry32, distances, walkCost, route } = world;
