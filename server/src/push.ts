/** Sends an alert to a phone, by the web's own standard (RFC 8291 and 8292). Only the phone can read it: the company that delivers it can't. */
import { Refuse, type Env } from './env';
import type { Both, Lang } from './words';

/** What a browser hands over when someone turns alerts on. */
export interface Subscription { endpoint: string; p256dh: string; auth: string }
/** `page` is a page of the site, such as `#/t/abc` or `home/`. A later alert with the same `tag` replaces the earlier one. */
/** The pair of keys that alerts are signed with. The server makes them itself, once, and the private one never leaves it (`Players`). */
export interface Keys { pub: string; key: string }
export interface Alert { title: Both; body: Both; page: string; tag: string }
/** What a phone can choose to hear about: a player's games, the home lists, and for admins someone new who asks to come in. */
export type AlertKind = 'turns' | 'live' | 'shopping' | 'hearts' | 'asks';
/** The phone's choice, or null from a page that doesn't offer one yet: then it gets them all. */
export const readKinds = (raw: unknown, may: AlertKind[]): AlertKind[] | null => (Array.isArray(raw) ? may.filter((k) => raw.includes(k)) : null);

const text = (s: string) => new TextEncoder().encode(s);
const to64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

// Browsers' own delivery services, and nowhere else: this server must not be a way to reach other addresses.
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

export function readSubscription(env: Env, raw: unknown): Subscription {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null, no = new Refuse(400, "This browser's alerts can't be used here.");
  if (typeof s?.endpoint !== 'string' || s.endpoint.length > 1000 || typeof s.keys?.p256dh !== 'string' || typeof s.keys.auth !== 'string') throw no;
  let url: URL, key: Uint8Array, auth: Uint8Array;
  try { url = new URL(s.endpoint); key = from64(s.keys.p256dh); auth = from64(s.keys.auth); } catch { throw no; }
  const test = !!env.FAKE_GOOGLE && url.hostname === 'localhost';
  if (!test && (url.protocol !== 'https:' || url.port || !HOSTS.test(url.hostname))) throw no;
  if (key.length !== 65 || key[0] !== 4 || auth.length !== 16) throw no;
  return { endpoint: url.href, p256dh: s.keys.p256dh, auth: s.keys.auth };
}

const hkdf = async (key: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number) =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info } as HkdfParams, await crypto.subtle.importKey('raw', key as BufferSource, 'HKDF', false, ['deriveBits']), length * 8));

async function lock(s: Subscription, message: string): Promise<Uint8Array> {
  const theirs = from64(s.p256dh), pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const ours = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const their = await crypto.subtle.importKey('raw', theirs as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: their } as EcdhKeyDeriveParams, pair.privateKey, 256));
  const secret = await hkdf(shared, from64(s.auth), join(text('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', (await hkdf(secret, salt, text('Content-Encoding: aes128gcm\0'), 16)) as BufferSource, 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(secret, salt, text('Content-Encoding: nonce\0'), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, join(text(message), new Uint8Array([2])) as BufferSource));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}

export async function makeKeys(): Promise<Keys> {
  const k = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { pub: to64((await crypto.subtle.exportKey('raw', k.publicKey)) as ArrayBuffer), key: ((await crypto.subtle.exportKey('jwk', k.privateKey)) as JsonWebKey).d! };
}
/** Proves to the delivery service that the alert comes from this server. */
async function pass(env: Env, keys: Keys, endpoint: string): Promise<string> {
  const pub = from64(keys.pub), jwk = { kty: 'EC', crv: 'P-256', x: to64(pub.slice(1, 33)), y: to64(pub.slice(33)), d: keys.key, ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const body = `${to64(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))}.${to64(text(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.HOME ?? 'https://home-dashboard-bs.web.app/' })))}`;
  return `vapid t=${body}.${to64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(body)))}, k=${keys.pub}`;
}

/** 'gone' when that phone no longer wants alerts, so its address can be forgotten. */
export async function send(env: Env, keys: Keys, s: Subscription, a: Alert, lang: Lang): Promise<'ok' | 'gone' | 'failed'> {
  try {
    const r = await fetch(s.endpoint, {
      method: 'POST', redirect: 'manual', body: (await lock(s, JSON.stringify({ ...a, title: a.title[lang], body: a.body[lang] }))) as BodyInit,
      headers: { Authorization: await pass(env, keys, s.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
    });
    if (r.status === 404 || r.status === 410) return 'gone';
    if (!r.ok) console.error('An alert was turned away:', r.status);
    return r.ok ? 'ok' : 'failed';
  } catch (e) { console.error("An alert couldn't be sent:", e); return 'failed'; }
}
