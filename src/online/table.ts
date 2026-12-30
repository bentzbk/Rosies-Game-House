/** One live connection to a game, with everything a phone does to it: sleep, lose signal, come back. */
import { useEffect, useRef, useState } from 'react';
import { lang } from '../shared/kidsMode';
import { SERVER, session } from './api';
import type { SeatNo, SlugsStart, TableView, ToClient, ToServer, TurnRecord } from './protocol';

export type Link = 'connecting' | 'on' | 'gone';
export interface TableHandle {
  link: Link; table: TableView | null; seat: SeatNo; slugs: SlugsStart | null;
  /** performance.now() when `table` arrived, for the clocks. */
  at: number;
  /** The server's last refusal, in words for the player. */
  note: string;
  send(m: ToServer): void;
  /** Slugs only: the other player's moves as they come. */
  onAct(f: (acts: unknown[]) => void): () => void;
  onTurn(f: (t: TurnRecord, turn: number) => void): () => void;
  /** A move or turn of mine is on its way to the server. */
  sending(): boolean;
}

/** What Slugs gets. Slugs decides what an act and a state are; the server only stores and passes them on. */
export interface OnlineTable<S = unknown, A = unknown> {
  seat: SeatNo;
  names: [string, string];
  live: boolean;
  seed: number;
  options: { map: string };
  start: { turn: number; state: S | null; last: (TurnRecord<S, A> & { before: S | null }) | null };
  stream(acts: A[]): void;
  endTurn(t: { acts: A[]; state: S; over?: { winner: SeatNo | -1 } }): void;
  listen(h: { acts(a: A[]): void; turn(t: TurnRecord<S, A>): void }): () => void;
}

/** A move or turn that the server hasn't confirmed yet: sent again after a dropped connection. */
const holds = (m: ToServer): m is Extract<ToServer, { t: 'move' | 'turn' }> => m.t === 'move' || m.t === 'turn';

export function useTable(id: string): TableHandle {
  const [s, set] = useState<{ link: Link; table: TableView | null; seat: SeatNo; slugs: SlugsStart | null; at: number; note: string }>({ link: 'connecting', table: null, seat: 0, slugs: null, at: 0, note: '' });
  const ws = useRef<WebSocket | null>(null);
  const held = useRef<Extract<ToServer, { t: 'move' | 'turn' }> | null>(null);
  const acts = useRef(new Set<(a: unknown[]) => void>()), turns = useRef(new Set<(t: TurnRecord, turn: number) => void>());

  useEffect(() => {
    let dead = false, tries = 0, again = 0, beat = 0, lastHeard = 0, left = document.hidden ? Date.now() : 0;
    const hello = (w: WebSocket) => w.send(JSON.stringify({ t: 'hi', token: session()?.token ?? '', lang: lang() } satisfies ToServer));
    const open = () => {
      window.clearTimeout(again);
      if (dead) return;
      const w = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/api/tables/${id}/ws`);
      ws.current = w;
      lastHeard = Date.now();
      let first = true;
      w.onopen = () => hello(w);
      w.onmessage = (e) => {
        lastHeard = Date.now();
        if (w !== ws.current || e.data === 'pong') return;
        const m = JSON.parse(e.data) as ToClient;
        if (m.t === 'gone') { dead = true; set((o) => ({ ...o, link: 'gone' })); return; }
        if (m.t === 'no') { held.current = null; set((o) => ({ ...o, note: m.why })); return; }
        if (m.t === 'act') { acts.current.forEach((f) => f(m.acts)); return; }
        tries = 0;
        const h = held.current;
        if (h && m.table.turn !== h.n) held.current = null; else if (h && first) w.send(JSON.stringify(h));
        first = false;
        set((o) => ({ link: 'on', table: m.table, seat: m.t === 'table' ? m.seat : o.seat, slugs: m.t === 'table' && m.slugs ? m.slugs : o.slugs, at: performance.now(), note: o.table?.turn === m.table.turn ? o.note : '' }));
        if (m.t === 'turn') turns.current.forEach((f) => f(m.turn, m.table.turn));
      };
      w.onclose = () => { if (dead || w !== ws.current) return; set((o) => ({ ...o, link: 'connecting' })); again = window.setTimeout(open, Math.min(8000, 400 * 2 ** tries++)); };
    };
    const redo = () => { const w = ws.current; ws.current = null; w?.close(); tries = 0; open(); };
    // phones drop connections silently, so ask now and then, and always after waking up
    const check = () => {
      if (dead || document.hidden) return;
      const w = ws.current;
      if (!w || w.readyState > 1) { redo(); return; }
      if (w.readyState === 1) w.send('ping');
      const asked = Date.now();
      window.setTimeout(() => { if (!dead && w === ws.current && lastHeard < asked && !document.hidden) redo(); }, 5000);
    };
    // "here" means looking at the game: a phone that shows something else for a few seconds counts as away
    let hide = 0;
    const seen = () => {
      window.clearTimeout(hide);
      const w = ws.current, since = left;
      left = document.hidden ? Date.now() : 0;
      // a phone that locks may stop this page at once, so say it now and hang up in a moment
      if (document.hidden && w?.readyState === 1) w.send(JSON.stringify({ t: 'away' } satisfies ToServer));
      if (document.hidden) hide = window.setTimeout(() => { if (!document.hidden || dead) return; const w = ws.current; ws.current = null; window.clearTimeout(again); w?.close(); set((o) => ({ ...o, link: 'connecting' })); }, 3000);
      else if (!since) check();
      else if (Date.now() - since < 3000 && w?.readyState === 1) hello(w);
      else redo();
    };
    if (!document.hidden) open();
    beat = window.setInterval(check, 20_000);
    document.addEventListener('visibilitychange', seen); window.addEventListener('online', check);
    return () => { dead = true; window.clearTimeout(again); window.clearInterval(beat); window.clearTimeout(hide); document.removeEventListener('visibilitychange', seen); window.removeEventListener('online', check); ws.current?.close(); ws.current = null; };
  }, [id]);

  const [fns] = useState(() => ({
    send: (m: ToServer) => { if (holds(m)) held.current = m; if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(m)); },
    onAct: (f: (a: unknown[]) => void) => { acts.current.add(f); return () => { acts.current.delete(f); }; },
    onTurn: (f: (t: TurnRecord, turn: number) => void) => { turns.current.add(f); return () => { turns.current.delete(f); }; },
    sending: () => held.current !== null,
  }));
  return { ...s, ...fns };
}
