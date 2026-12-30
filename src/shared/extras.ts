/**
 * The house's own version. Everybody plays the clean one, and that is all this repository and the site's files hold.
 * Ben and Shay's extra jokes live on the game server, which gives them only to those two (server/src/extras.ts). They stay in
 * memory and are never written to the device, so signed out, offline, a failed sign-in or anything unexpected means clean.
 */
import type { TriviaQuestion } from './trivia';

type Both = { en: string; he: string };
export interface ExtrasPack {
  /** Lines that replace a clean one, by name. */
  text: Record<string, Both>;
  /** Pictures as SVG, by name. */
  art: Record<string, string>;
  trivia: { id: string; q: Both; answers: [Both, Both, Both] }[];
}

let pack: ExtrasPack | null = null;
let hebrew = false;
const pictures: Record<string, HTMLImageElement> = {};

export const isClean = () => pack === null;
export function setExtras(p: ExtrasPack | null, he: boolean) {
  pack = p; hebrew = he;
  for (const k of Object.keys(pictures)) delete pictures[k];
  if (p) for (const [k, svg] of Object.entries(p.art)) { const i = new Image(); i.src = `data:image/svg+xml,${encodeURIComponent(svg)}`; pictures[k] = i; }
}
const say = (b: Both) => (hebrew ? b.he : b.en);
/** The household's line, or `clean` for everyone else. */
export const extra = (name: string, clean: string): string => { const b = pack?.text[name]; return b ? say(b) : clean; };
export const extraTrivia = (): TriviaQuestion[] | null => (pack?.trivia.length ? pack.trivia.map((q) => ({ id: q.id, q: say(q.q), answers: q.answers.map(say) as [string, string, string] })) : null);
/** A picture for a canvas, once it is ready; null for everyone else. */
export const extraPicture = (name: string): HTMLImageElement | null => { const i = pictures[name]; return i?.complete && i.naturalWidth ? i : null; };
/** The same for a page. */
export const extraImage = (name: string): string | null => pictures[name]?.src ?? null;
