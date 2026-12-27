/** The few Cloudflare Workers types this server uses, so the repository's type check needs no extra package. */
declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
  }
}
interface SqlCursor { toArray(): Record<string, any>[] }
interface DurableObjectStorage {
  sql: { exec(query: string, ...args: (string | number | null)[]): SqlCursor };
  get<T>(key: string): Promise<T | undefined>;
  put(entries: Record<string, unknown>): Promise<void>;
  deleteAll(): Promise<void>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}
interface ServerSocket extends WebSocket { serializeAttachment(v: unknown): void; deserializeAttachment(): any }
interface DurableObjectState {
  storage: DurableObjectStorage;
  blockConcurrencyWhile(f: () => Promise<void>): Promise<void>;
  acceptWebSocket(ws: ServerSocket, tags?: string[]): void;
  getWebSockets(tag?: string): ServerSocket[];
  setWebSocketAutoResponse(p: WebSocketRequestResponsePair): void;
  getWebSocketAutoResponseTimestamp(ws: WebSocket): Date | null;
  waitUntil(p: Promise<unknown>): void;
}
interface DurableObjectNamespace<T> { idFromName(name: string): { name?: string }; get(id: { name?: string }, o?: { locationHint?: string }): T }
declare class WebSocketRequestResponsePair { constructor(request: string, response: string) }
declare const WebSocketPair: { new (): { 0: ServerSocket; 1: ServerSocket } };
