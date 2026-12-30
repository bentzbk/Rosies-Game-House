import { DurableObject } from 'cloudflare:workers';
import { apply, legalMoves, san, startPos, status, type Pos } from '../../src/games/chess/rules';
import {
  AWAY_MS, MINUTES, SLUG_MAPS, other,
  type How, type Invite, type Kind, type Me, type NewTable, type Phase, type Result, type SeatNo, type SlugsStart, type TableView, type ToClient, type ToServer, type TurnRecord,
} from '../../src/online/protocol';
import { Refuse, answer, newId, open, players, table, type Env } from './env';
import { both, readLang, say, type Both, type Lang } from './words';

const DAY = 86_400_000;
const KEEP_INVITE = 30 * DAY, KEEP_OVER = 60 * DAY, KEEP_IDLE = 365 * DAY;
const MAX_STATE = 400_000;
/** A phone that is showing the game asks after the line every 20 s. One that has been silent for longer than this isn't there. */
const SILENT = 45_000;
/** A glance at another app doesn't count as leaving. */
const GLANCE = 3_500;
/** "They're waiting for you" goes out this often at most. */
const CALL_AGAIN = 3 * 60_000;

interface Saved {
  id: string; kind: Kind; live: boolean; phase: Phase;
  /** Who made the invite, and so whose name it carries. */
  host: SeatNo;
  seats: [Me | null, Me | null];
  turn: number; toMove: SeatNo; result: Result | null;
  options: { minutes?: number; map?: string }; seed: number;
  chess?: { pos: Pos; from: number; to: number; moves: string[] };
  /** ms left for each side; `since` is when the clock of the side to move started. */
  clock?: { left: [number, number]; since: number };
  draw: SeatNo | null; rematch: string | null;
  gone: [number, number]; // when each player's last connection closed, 0 while here
  /**
   * Live games. `came`: who has opened the game at least once; it starts when both have, not only when they look at the
   * same moment. `met`: they have been here together since, so clocks may run and an absence counts. Games from before
   * these existed have neither, and count as both.
   */
  came?: [boolean, boolean]; met?: boolean;
  /** When each player was last told that the other one is waiting. */
  called?: [number, number];
  at: number;
}
/** `away`: when this phone's screen went off or to another app, 0 while it shows the game. */
interface Pin { seat: SeatNo; at?: number; away?: number; lang?: Lang }

/**
 * One two-player game. The same object serves both ways of playing: everything is stored after each turn, so
 * "live" only adds the clock and a start that waits for both, and a dropped connection never loses a game.
 * Chess moves are checked against the rules here. Slugs turns come from the player whose turn it is.
 */
export class Table extends DurableObject<Env> {
  private g: Saved | null = null;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => { this.g = (await ctx.storage.get<Saved>('g')) ?? null; });
  }

  // ---------------------------------------------------------------- making and joining

  create(id: string, me: Me, o: NewTable, friend: Me | null = null, call = true) {
    return answer(async () => {
      if (this.g) throw new Refuse(409, 'That game exists already.');
      if (o.kind !== 'chess' && o.kind !== 'slugs') throw new Refuse(400, 'Pick a game.');
      const live = !!o.live, chess = o.kind === 'chess';
      const host: SeatNo = o.seat === 0 || o.seat === 1 ? o.seat : (crypto.getRandomValues(new Uint8Array(1))[0] & 1) as SeatNo;
      const minutes = chess && live ? (MINUTES.includes(o.minutes!) ? o.minutes! : 10) : undefined;
      const seats: Saved['seats'] = [null, null];
      seats[host] = me; seats[other(host)] = friend;
      const now = Date.now();
      this.g = {
        id, kind: o.kind, live, phase: friend ? (live ? 'wait' : 'play') : 'open', host, seats,
        turn: 0, toMove: 0, result: null, seed: crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000_000,
        options: { ...(minutes ? { minutes } : {}), ...(chess ? {} : { map: SLUG_MAPS.includes(o.map!) ? o.map : SLUG_MAPS[0] }) },
        ...(chess ? { chess: { pos: startPos(), from: -1, to: -1, moves: [] } } : {}),
        ...(minutes ? { clock: { left: [minutes * 60_000, minutes * 60_000], since: 0 } } : {}),
        draw: null, rematch: null, gone: [now, now], at: now,
        ...(live ? { came: (host === 0 ? [true, false] : [false, true]) as [boolean, boolean], met: false } : {}),
      };
      await this.keep();
      if (friend) { if (call) this.nudge(other(host), both(`${me.name} wants a rematch`, `${me.name}: עוד סיבוב?`), live ? both(`They're in the new ${this.gameName().en} game, waiting for you.`, `המשחק החדש ב${this.gameName().he} כבר נפתח, ומחכים לך שם.`) : this.first(other(host))); this.g.called = host === 0 ? [0, now] : [now, 0]; }
      return id;
    });
  }
  invite(uid: string | null): Invite | null {
    const g = this.g;
    if (!g) return null;
    return { id: g.id, kind: g.kind, live: g.live, minutes: g.options.minutes, phase: g.phase, from: g.seats[g.host]!.name, fromHere: this.here(g.host), mySeat: this.seatOf(uid) };
  }
  join(me: Me) {
    return answer(async () => {
      const g = this.game();
      if (this.seatOf(me.id) !== null) return true;
      if (g.phase !== 'open') throw new Refuse(409, 'Someone else already took this invite. Ask for a new one.');
      g.seats[other(g.host)] = me;
      // whoever made the invite has a place in the game already, so taking it is all that was missing
      g.phase = 'play';
      if (g.live) { g.came = [true, true]; g.met = false; }
      g.at = Date.now();
      g.called = g.host === 0 ? [g.at, 0] : [0, g.at];
      await this.keep();
      this.tell();
      this.nudge(g.host, g.live ? both(`${me.name} is here to play`, `${me.name} כאן, אפשר לשחק`) : both(`${me.name} took your invite`, `ההזמנה שלך התקבלה: ${me.name}`), g.live ? both(`Open your live ${this.gameName().en} game. ${me.name} is in it.`, `פותחים את המשחק החי ב${this.gameName().he}. ${me.name} כבר בפנים.`) : this.first(g.host));
      return true;
    });
  }
  /** Takes back an invite that nobody has used yet. */
  cancel(uid: string) {
    return answer(async () => {
      const g = this.game();
      if (g.phase !== 'open' || this.seatOf(uid) !== g.host) throw new Refuse(409, 'This game has already started.');
      await this.wipe();
      return true;
    });
  }

  /** An admin has taken this player out: their open invite goes, and a game under way goes to the other side. */
  async evict(uid: string) {
    const seat = this.g ? this.seatOf(uid) : null;
    if (!this.g || seat === null) return;
    if (this.g.phase === 'open') { await this.wipe(); return; }
    if (this.g.phase !== 'over') await this.finish(other(seat), 'left');
    this.send(seat, { t: 'gone' });
    for (const p of this.pins()) if (p.pin?.seat === seat) p.ws.close(1000, 'gone');
  }

  private game() { if (!this.g) throw new Refuse(404, "This game isn't here any more."); return this.g; }
  private seatOf(uid: string | null): SeatNo | null { const s = this.g!.seats; return !uid ? null : s[0]?.id === uid ? 0 : s[1]?.id === uid ? 1 : null; }

  // ---------------------------------------------------------------- storage and time

  private async keep(more: Record<string, unknown> = {}) {
    const g = this.g!;
    await this.ctx.storage.put({ g, ...more });
    await this.ctx.storage.setAlarm(this.flagAt() ?? g.at + (g.phase === 'open' ? KEEP_INVITE : g.phase === 'over' ? KEEP_OVER : KEEP_IDLE));
    await players(this.env).record({ id: g.id, kind: g.kind, live: g.live, phase: g.phase, ids: [g.seats[0]?.id ?? null, g.seats[1]?.id ?? null], toMove: g.toMove, winner: g.result ? g.result.winner : null });
  }
  private async wipe() {
    const id = this.g!.id;
    this.send(null, { t: 'gone' });
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'gone');
    this.g = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    await players(this.env).forget(id);
  }
  private first(seat: SeatNo): Both { return this.g!.toMove === seat ? both('You go first.', 'התור הראשון שלך.') : both('They go first.', 'התור הראשון של הצד השני.'); }
  /** An alert for a player who doesn't have the game open. Nobody waits for it. */
  private nudge(seat: SeatNo, title: Both, body: Both) {
    const g = this.g!, them = g.seats[seat];
    if (!them || this.here(seat)) return;
    this.ctx.waitUntil(players(this.env).alert([them.id], { title, body, page: `#/t/${g.id}`, tag: g.id }, g.live ? 'live' : 'turns').catch((e) => console.error(e)));
  }
  private name(seat: SeatNo) { return this.g!.seats[seat]?.name ?? 'Your friend'; }
  private gameName(): Both { return this.g!.kind === 'chess' ? both('chess', 'שחמט') : both('Slugs', 'חשופיות'); }
  /** When the side to move runs out of time. */
  private flagAt() { const g = this.g!; return this.ticking() ? g.clock!.since + g.clock!.left[g.toMove] : null; }
  private ticking() { const g = this.g!; return g.phase === 'play' && !!g.clock && g.met !== false; }
  /** Starts a live game once both have come, and its clock once they are here together. True when something began. */
  private begin(): boolean {
    const g = this.g!, was = `${g.phase}${g.met}`;
    if (!g.live) return false;
    if (g.phase === 'wait' && (!g.came || (g.came[0] && g.came[1]))) { g.phase = 'play'; g.met = false; g.at = Date.now(); }
    if (g.phase === 'play' && g.met === false && this.here(0) && this.here(1)) { g.met = true; g.at = Date.now(); if (g.clock) g.clock.since = g.at; }
    return was !== `${g.phase}${g.met}`;
  }
  /** One of them is in the live game and the other isn't: let the other know, but not over and over. */
  private callOver(from: SeatNo) {
    const g = this.g!, to = other(from), now = Date.now();
    if (!g.live || (g.phase !== 'wait' && g.phase !== 'play') || this.here(to) || now - (g.called?.[to] ?? 0) < CALL_AGAIN) return;
    g.called = g.called ?? [0, 0]; g.called[to] = now;
    this.nudge(to, both(`${this.name(from)} is waiting for you`, `${this.name(from)} מחכה לך במשחק`), both(`Open your live ${this.gameName().en} game to play.`, `פותחים את המשחק החי ב${this.gameName().he} ומשחקים.`));
  }
  private async flagged() {
    const g = this.g!, at = this.flagAt();
    if (at === null || Date.now() < at) return false;
    g.clock!.left[g.toMove] = 0;
    await this.finish(other(g.toMove), 'time');
    return true;
  }
  async alarm() {
    if (!this.g) return;
    if (this.flagAt() !== null) { if (!(await this.flagged())) await this.ctx.storage.setAlarm(this.flagAt()!); return; }
    await this.wipe();
  }
  private async finish(winner: SeatNo | -1, how: How, more: Record<string, unknown> = {}) {
    const g = this.g!;
    g.phase = 'over'; g.result = { winner, how }; g.draw = null; g.at = Date.now();
    await this.keep(more);
    this.tell();
    this.over();
  }
  private over() { for (const seat of [0, 1] as SeatNo[]) this.nudge(seat, both(`Your ${this.gameName().en} game is over`, `המשחק ב${this.gameName().he} נגמר`), both(`See how it ended with ${this.name(other(seat))}.`, `אפשר לראות איך זה נגמר מול ${this.name(other(seat))}.`)); }

  // ---------------------------------------------------------------- connections

  async fetch(): Promise<Response> {
    if (!this.g) return new Response('gone', { status: 404 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }
  private pins() { return this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((ws) => ({ ws, pin: ws.deserializeAttachment() as Pin | null })); }
  /** Looking at the game right now. A phone that locks often leaves its line open, so an open line alone proves nothing. */
  private here(seat: SeatNo, not?: ServerSocket) { return this.pins().some((p) => p.ws !== not && p.pin?.seat === seat && !p.pin.away && Date.now() - this.heard(p.ws, p.pin) < SILENT); }
  private heard(ws: ServerSocket, pin: Pin) { return Math.max(pin.at ?? 0, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0); }
  /** How long a player has been away, whether their phone said so, hung up, or just went silent. */
  private awayFor(seat: SeatNo) {
    if (this.here(seat)) return 0;
    const silent = this.pins().filter((p) => p.pin?.seat === seat).map((p) => p.pin!.away || this.heard(p.ws, p.pin!));
    return Math.max(0, Date.now() - (this.g!.gone[seat] || Math.max(this.g!.at, ...silent)));
  }
  private send(seat: SeatNo | null, m: ToClient, not?: ServerSocket) {
    const s = JSON.stringify(m);
    for (const p of this.pins()) if (p.pin && p.ws !== not && (seat === null || p.pin.seat === seat)) try { p.ws.send(s); } catch { /* it just closed */ }
  }
  private view(): TableView {
    const g = this.g!, now = Date.now(), here: [boolean, boolean] = [this.here(0), this.here(1)];
    const clock = g.clock && { left: [...g.clock.left] as [number, number], running: this.ticking() };
    if (clock?.running) clock.left[g.toMove] = Math.max(0, clock.left[g.toMove] - (now - g.clock!.since));
    return {
      id: g.id, kind: g.kind, live: g.live, phase: g.phase, seats: [g.seats[0]?.name ?? null, g.seats[1]?.name ?? null],
      here, away: [this.awayFor(0), this.awayFor(1)],
      turn: g.turn, toMove: g.toMove, result: g.result, options: g.options, seed: g.seed, chess: g.chess, clock, draw: g.draw, rematch: g.rematch, met: g.met !== false,
    };
  }
  /** Everyone gets the table; a Slugs player also gets the battlefield when they arrive. */
  private tell(not?: ServerSocket) { const table = this.view(); for (const seat of [0, 1] as SeatNo[]) this.send(seat, { t: 'table', seat, table }, not); }

  async webSocketMessage(ws: ServerSocket, raw: string | ArrayBuffer) {
    let m: ToServer;
    try { if (typeof raw !== 'string' || raw.length > MAX_STATE * 2) throw 0; m = JSON.parse(raw); } catch { return; }
    const pin = ws.deserializeAttachment() as Pin | null;
    try {
      if (m.t === 'hi') { await this.hi(ws, m.token, readLang(m.lang) ?? 'en'); return; }
      if (!pin || !this.g) return;
      if (m.t === 'away') { await this.lookedAway(ws, pin); return; }
      await this.play(ws, pin.seat, m);
    } catch (e) {
      if (!(e instanceof Refuse)) console.error(e);
      const why = say(e instanceof Refuse ? e.message : "That didn't go through. Try again.", pin?.lang ?? 'en');
      try { ws.send(JSON.stringify({ t: 'no', why } satisfies ToClient)); } catch { /* closed */ }
      // whatever this device thinks, show it how the game really stands
      if (this.g && pin) ws.send(JSON.stringify(await this.hello(pin.seat)));
    }
  }
  private async hello(seat: SeatNo): Promise<ToClient> {
    const g = this.g!;
    if (g.kind === 'chess') return { t: 'table', seat, table: this.view() };
    const [state, last] = await Promise.all([this.ctx.storage.get<string>('state'), this.ctx.storage.get<string>('last')]);
    const slugs: SlugsStart = { turn: g.turn, state: state ? JSON.parse(state) : null, last: last ? JSON.parse(last) : null };
    return { t: 'table', seat, table: this.view(), slugs };
  }
  private async hi(ws: ServerSocket, token: string, lang: Lang) {
    const me = await players(this.env).who(token);
    const seat = this.g && me ? this.seatOf(me.id) : null;
    if (!this.g || seat === null) { ws.send(JSON.stringify({ t: 'gone' } satisfies ToClient)); ws.close(1000, 'not yours'); return; }
    ws.serializeAttachment({ seat, at: Date.now(), lang } satisfies Pin);
    this.g.gone[seat] = 0;
    if (this.g.came) this.g.came[seat] = true;
    const began = this.begin();
    this.callOver(seat);
    if (began) await this.keep(); else await this.ctx.storage.put({ g: this.g });
    if (!(await this.flagged())) this.tell(ws);
    ws.send(JSON.stringify(await this.hello(seat)));
  }
  /** The screen went off, or to another app. The phone may be put to sleep before it can hang up, so it says this first. */
  private async lookedAway(ws: ServerSocket, pin: Pin) {
    ws.serializeAttachment({ ...pin, away: Date.now() } satisfies Pin);
    if (this.here(pin.seat)) return;
    this.g!.gone[pin.seat] = Date.now();
    await this.ctx.storage.put({ g: this.g });
    setTimeout(() => { if (this.g && !this.here(pin.seat)) this.tell(ws); }, GLANCE);
  }
  async webSocketClose(ws: ServerSocket) { await this.left(ws); }
  async webSocketError(ws: ServerSocket) { await this.left(ws); }
  private async left(ws: ServerSocket) {
    const pin = ws.deserializeAttachment() as Pin | null;
    try { ws.close(1000); } catch { /* already closed */ }
    if (!pin || !this.g || this.here(pin.seat, ws)) return;
    if (!pin.away) this.g.gone[pin.seat] = Date.now();
    await this.ctx.storage.put({ g: this.g });
    this.tell(ws);
  }

  // ---------------------------------------------------------------- playing

  private async play(ws: ServerSocket, seat: SeatNo, m: ToServer) {
    const g = this.g!;
    if (m.t === 'rematch') { await this.again(seat); return; }
    if (g.phase !== 'play') { if (m.t === 'act') return; throw new Refuse(409, g.phase === 'over' ? 'This game is over.' : "The game hasn't started yet."); }
    if (this.begin()) await this.keep();
    if (await this.flagged()) return;
    switch (m.t) {
      case 'move': {
        const c = g.chess;
        if (!c || m.n !== g.turn || seat !== g.toMove) throw new Refuse(409, "It isn't your move.");
        const mv = legalMoves(c.pos).find((x) => x.from === m.from && x.to === m.to && x.promo === m.promo);
        if (!mv) throw new Refuse(400, "That move isn't allowed.");
        const text = san(c.pos, mv), pos = apply(c.pos, mv), st = status(pos), now = Date.now();
        g.chess = { pos, from: mv.from, to: mv.to, moves: [...c.moves, text] };
        if (this.ticking()) { g.clock!.left[seat] -= now - g.clock!.since; g.clock!.since = now; }
        // moving on answers the other side's draw offer with a no
        if (g.draw !== seat) g.draw = null;
        g.turn++; g.toMove = other(seat); g.at = now;
        if (st === 'play') { await this.keep(); this.tell(); this.nudge(g.toMove, both(`Your turn in ${this.gameName().en}`, `התור שלך ב${this.gameName().he}`), both(`${this.name(seat)} played ${text}.`, `המהלך של ${this.name(seat)}: ${text}`)); } else await this.finish(st === 'checkmate' ? seat : -1, st);
        return;
      }
      case 'act': {
        if (g.live && g.kind === 'slugs' && seat === g.toMove && m.n === g.turn && Array.isArray(m.acts)) this.send(other(seat), { t: 'act', acts: m.acts });
        return;
      }
      case 'turn': {
        if (g.kind !== 'slugs' || m.n !== g.turn || seat !== g.toMove) throw new Refuse(409, "It isn't your turn.");
        const state = JSON.stringify(m.state), before = (await this.ctx.storage.get<string>('state')) ?? 'null';
        if (!Array.isArray(m.acts) || !m.state || state.length > MAX_STATE) throw new Refuse(400, "That turn didn't come through.");
        const turn: TurnRecord = { seat, acts: m.acts, state: m.state };
        const last = JSON.stringify({ ...turn, before: JSON.parse(before) });
        g.turn++; g.toMove = other(seat); g.at = Date.now();
        const w = m.over?.winner;
        if (w === 0 || w === 1 || w === -1) { g.phase = 'over'; g.result = { winner: w, how: w === -1 ? 'draw' : 'won' }; }
        await this.keep({ state, last });
        const table = this.view();
        this.send(null, { t: 'turn', turn, table }, ws);
        ws.send(JSON.stringify({ t: 'table', seat, table } satisfies ToClient));
        if (g.phase === 'play') this.nudge(g.toMove, both('Your turn in Slugs', 'התור שלך בחשופיות'), both(`${this.name(seat)} took their shot.`, `התור של ${this.name(seat)} נגמר.`)); else this.over();
        return;
      }
      case 'resign': await this.finish(other(seat), 'resigned'); return;
      case 'draw': {
        if (g.kind !== 'chess') return;
        if (m.yes && g.draw === other(seat)) { await this.finish(-1, 'agreed'); return; }
        if (m.yes) g.draw = seat; else if (g.draw === other(seat)) g.draw = null; else return;
        await this.keep();
        this.tell();
        return;
      }
      case 'claim': {
        const o = other(seat);
        if (!g.live || g.clock || g.met === false || g.toMove !== o || this.here(o) || this.awayFor(o) < AWAY_MS) throw new Refuse(409, 'They still have time to come back.');
        await this.finish(seat, 'left');
        return;
      }
    }
  }
  /** Same two players, same kind of game, sides swapped. The first tap makes it; the second player is shown the way. */
  private async again(seat: SeatNo) {
    const g = this.g!;
    if (g.phase !== 'over' || !g.seats[0] || !g.seats[1]) throw new Refuse(409, "This game isn't over yet.");
    if (!g.rematch) {
      const id = newId(), me = g.seats[seat]!;
      open(await players(this.env).mayStart(me.id, g.seats[other(seat)]!));
      if (g.rematch) { this.tell(); return; }
      g.rematch = id;
      open(await table(this.env, id).create(id, me, { kind: g.kind, live: g.live, minutes: g.options.minutes, map: g.options.map, seat: other(seat) }, g.seats[other(seat)], !this.here(other(seat))));
      await this.ctx.storage.put({ g });
    }
    this.tell();
  }
}
