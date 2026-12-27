/**
 * The house's lights, vacuum and so on. Google lets only an app on a phone see them, so a phone at home is the link:
 * it keeps a line open to this server, says which devices there are and how they are, and does what the household's pages ask.
 * Nothing here knows any device by name. A new one shows up because the link says so. How it works: server/README.md, "Lights and vacuum".
 */
import { Refuse, newId } from './env';

/** What a page may ask for. Anything else a device can do is left out on purpose. */
const ACTS = ['on', 'off', 'start', 'pause', 'dock'] as const;
export type Act = (typeof ACTS)[number];
/** Things that must never be a tap away on a web page (locks, doors, alarms, ovens) have no kind here, so they are dropped even if a link sends them. */
const KINDS = ['light', 'plug', 'switch', 'fan', 'vacuum', 'other'] as const;
const DOING = ['docked', 'cleaning', 'paused', 'returning', 'stuck'] as const;
export interface Device { id: string; name: string; room: string; kind: (typeof KINDS)[number]; online: boolean; on: boolean | null; doing: (typeof DOING)[number] | null; acts: Act[] }
export interface House { linked: boolean; there: boolean; devices: Device[] }

const MOST = 200;
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
function clean(v: unknown): Device | null {
  const d = (v ?? {}) as Record<string, unknown>, id = text(d.id, 200), kind = KINDS.find((k) => k === d.kind), name = text(d.name, 60);
  const acts = ACTS.filter((a) => Array.isArray(d.acts) && d.acts.includes(a));
  if (!id || !kind || !name || !acts.length) return null;
  return { id, name, kind, acts, room: text(d.room, 60), online: d.online !== false, on: typeof d.on === 'boolean' ? d.on : null, doing: DOING.find((x) => x === d.doing) ?? null };
}
/** How a device is once it has done what was asked, until the link says better. */
const after = (d: Device, act: Act): Device =>
  act === 'on' || act === 'off' ? { ...d, on: act === 'on' } : { ...d, doing: act === 'start' ? 'cleaning' : act === 'pause' ? 'paused' : 'returning' };

type Rows = (q: string, ...a: (string | number | null)[]) => Record<string, any>[];
interface Did { ok: boolean; why?: unknown }

/** Part of Players, which is the one object that is there for everybody. */
export class Devices {
  private waits = new Map<string, (d: Did) => void>();
  constructor(private ctx: DurableObjectState, private rows: Rows, private quiet = 50_000, private wait = 8000) {
    // the phone that is the link, by the fingerprint of the secret it keeps; and what it last said
    rows('CREATE TABLE IF NOT EXISTS homelink (one INTEGER PRIMARY KEY CHECK (one = 1), hash TEXT NOT NULL, email TEXT NOT NULL, at INTEGER NOT NULL)');
    rows('CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, n INTEGER NOT NULL, data TEXT NOT NULL)');
  }
  private lines() { return this.ctx.getWebSockets('link').filter((w) => w.readyState === 1); }
  private hang() { for (const w of this.ctx.getWebSockets('link')) try { w.close(1000, 'gone'); } catch { /* already closed */ } }

  house(): House {
    return { linked: this.rows('SELECT 1 FROM homelink').length > 0, there: this.lines().length > 0, devices: this.rows('SELECT data FROM devices ORDER BY n').map((r) => JSON.parse(r.data) as Device) };
  }
  /** Someone of the household says yes to a phone. There is one link at a time, so a new one takes over. */
  link(email: string, hash: unknown) {
    if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) throw new Refuse(400, 'That link is broken. Start again from the app on the phone at home.');
    if (this.rows('SELECT 1 FROM homelink WHERE hash = ?', hash).length) return;
    this.unlink();
    this.rows('INSERT INTO homelink (one, hash, email, at) VALUES (1, ?, ?, ?)', hash, email, Date.now());
  }
  unlink() { this.rows('DELETE FROM homelink'); this.rows('DELETE FROM devices'); this.hang(); }

  /** The link's line. `hash` is the fingerprint of the secret it came with. */
  attach(hash: string): Response {
    if (!this.rows('SELECT 1 FROM homelink WHERE hash = ?', hash).length) return new Response('Not linked.', { status: 401 });
    this.hang();
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['link']);
    void this.ctx.storage.setAlarm(Date.now() + this.quiet);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }
  /** A word to the link now and then. A phone that sleeps can't keep its line warm itself, and a line that nobody uses is dropped on the way. */
  async warm() {
    const lines = this.lines();
    for (const w of lines) try { w.send('{"t":"hi"}'); } catch { /* it is closing */ }
    if (lines.length) await this.ctx.storage.setAlarm(Date.now() + this.quiet);
  }
  /** What the link says: all devices, one that changed, or how something that was asked for went. */
  heard(ws: ServerSocket, raw: string | ArrayBuffer) {
    let m: Record<string, unknown>;
    try { if (typeof raw !== 'string' || raw.length > 200_000) throw 0; m = JSON.parse(raw); } catch { ws.close(1008, 'garbled'); return; }
    if (this.lines().every((w) => w !== ws)) return;
    if (m?.t === 'all' && Array.isArray(m.devices)) {
      const all = new Map(m.devices.slice(0, MOST).map(clean).flatMap((d) => (d ? [[d.id, d] as const] : [])));
      this.rows('DELETE FROM devices');
      let n = 0;
      for (const d of all.values()) this.rows('INSERT INTO devices (id, n, data) VALUES (?, ?, ?)', d.id, n++, JSON.stringify(d));
    } else if (m?.t === 'one') {
      const d = clean(m.device);
      if (d) this.rows('UPDATE devices SET data = ? WHERE id = ?', JSON.stringify(d), d.id);
    } else if (m?.t === 'did' && typeof m.n === 'string') this.waits.get(m.n)?.({ ok: m.ok === true, why: m.why });
  }
  /**
   * Asks the link to do something and waits for its word. Nothing is kept for later: a light that comes on an hour after the tap is worse than one that doesn't.
   * For the same reason the link is told until when it may still do it.
   */
  async act(id: unknown, act: unknown): Promise<House> {
    const find = () => { const r = typeof id === 'string' && this.rows('SELECT data FROM devices WHERE id = ?', id)[0]; return r ? (JSON.parse(r.data) as Device) : null; };
    const d = find(), what = ACTS.find((a) => a === act), line = this.lines()[0];
    if (!d) throw new Refuse(404, "That one isn't in the house any more.");
    if (!what || !d.acts.includes(what)) throw new Refuse(400, `${d.name} can't do that.`);
    if (!line) throw new Refuse(503, 'The phone at home that does the switching is offline, so nothing was changed.');
    const n = newId();
    let clock: ReturnType<typeof setTimeout> | undefined;
    const did = await new Promise<Did | null>((r) => {
      this.waits.set(n, r); clock = setTimeout(() => r(null), this.wait);
      try { line.send(JSON.stringify({ t: 'do', n, id: d.id, act: what, until: Date.now() + this.wait })); } catch { r(null); }
    });
    clearTimeout(clock); this.waits.delete(n);
    if (!did) throw new Refuse(504, `The phone at home didn't answer. Check whether ${d.name} did it before you try again.`);
    if (!did.ok) throw new Refuse(502, did.why === 'offline' ? `${d.name} is offline. Is it switched off at the wall?` : `${d.name} didn't do it. Try again.`);
    const now = find();
    // the link's own news may already have come, and then it holds
    if (now && JSON.stringify(now) === JSON.stringify(d)) this.rows('UPDATE devices SET data = ? WHERE id = ?', JSON.stringify(after(d, what)), d.id);
    return this.house();
  }
}
