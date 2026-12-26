/** Makes a fresh pair of alert keys. For a test run: `node test/keys.mjs --vars`. For the published server: see README.md. */
import { webcrypto as crypto } from 'node:crypto';
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const pub = Buffer.from(await crypto.subtle.exportKey('raw', k.publicKey)).toString('base64url'), { d } = await crypto.subtle.exportKey('jwk', k.privateKey);
console.log(process.argv.includes('--vars') ? `--var VAPID_PUBLIC:${pub} --var VAPID_PRIVATE:${d}` : JSON.stringify({ VAPID_PUBLIC: pub, VAPID_PRIVATE: d }));
