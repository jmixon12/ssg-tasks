// Soundslinger Tasks - push sender (Cloudflare Worker)
//
// Apps Script can't create the signature web push requires, so Code.gs hands each batch of
// notifications to this Worker, which encrypts and delivers them. Same method as ChoreTrek
// and On the Hour (RFC 8291 aes128gcm payload encryption + RFC 8292 VAPID), WebCrypto only.
//
// POST /send   Authorization: Bearer <PUSH_SECRET>
//   { "messages": [ { "subscription": { "endpoint", "p256dh", "auth" }, "payload": {...}, "urgency": "normal"|"high" } ] }
// -> { "results": [ { "endpoint", "status", "gone" } ] }   gone = the phone turned notifications off; forget it
//
// Secrets (set by setup.mjs): PUSH_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY. Var: VAPID_SUBJECT.

const enc = new TextEncoder();
const MAX_MESSAGES = 500;

export function b64urlEncode(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(s) {
  const pad = String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

// Only real browser push services (Apple, Google, Mozilla, Microsoft), so a bad subscription can't
// make the Worker call other sites
export const ALLOWED_PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

// Encrypts a payload for one subscription (single record, aes128gcm)
export async function encryptPayload(sub, payload, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const uaPublic = b64urlDecode(sub.p256dh);
  const authSecret = b64urlDecode(sub.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error('Invalid subscription keys');

  const asKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asKeys.privateKey, 256));

  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const padded = concat(payload, new Uint8Array([2]));  // 0x02 = last record
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded));

  const rs = new Uint8Array([0, 0, 0x10, 0]);  // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}

// VAPID Authorization header for the endpoint's push service
export async function vapidAuthorization(endpoint, vapid, ttlSeconds = 12 * 3600) {
  const pub = b64urlDecode(vapid.publicKey);
  if (pub.length !== 65) throw new Error('Invalid VAPID public key');
  const jwk = { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + ttlSeconds, sub: vapid.subject })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(header + '.' + claims)));
  return 'vapid t=' + header + '.' + claims + '.' + b64urlEncode(sig) + ', k=' + vapid.publicKey;
}

// Sends one push. gone = subscription expired or was turned off and should be deleted.
export async function sendWebPush(sub, payload, vapid, urgency = 'normal', fetcher = fetch) {
  if (!sub || !ALLOWED_PUSH_HOSTS.test(String(sub.endpoint || ''))) return { endpoint: sub && sub.endpoint, status: 0, gone: true };
  const body = await encryptPayload(sub, enc.encode(JSON.stringify(payload)));
  const res = await fetcher(sub.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuthorization(sub.endpoint, vapid),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: '86400',
      urgency: urgency === 'high' ? 'high' : 'normal'
    },
    body
  });
  return { endpoint: sub.endpoint, status: res.status, gone: res.status === 404 || res.status === 410 };
}

// Constant-time string compare, so the secret can't be guessed one character at a time
function sameSecret(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return new Response('Soundslinger Tasks push sender is running.', { status: 200 });
    if (req.method !== 'POST' || url.pathname !== '/send') return new Response('Not found', { status: 404 });
    if (!env.PUSH_SECRET || !sameSecret(req.headers.get('authorization') || '', 'Bearer ' + env.PUSH_SECRET)) {
      return new Response('Unauthorized', { status: 401 });
    }
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return new Response('VAPID keys are not set', { status: 500 });
    let body;
    try { body = await req.json(); } catch (e) { return new Response('Bad JSON', { status: 400 }); }
    const messages = Array.isArray(body && body.messages) ? body.messages.slice(0, MAX_MESSAGES) : [];
    const vapid = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || 'mailto:jd@soundslinger.com' };
    const results = await Promise.all(messages.map(async (m) => {
      try {
        return await sendWebPush(m.subscription, m.payload || {}, vapid, m.urgency);
      } catch (e) {
        return { endpoint: m && m.subscription && m.subscription.endpoint, status: 0, gone: false, error: String(e && e.message || e) };
      }
    }));
    return Response.json({ results });
  }
};
