// One-time setup for the Soundslinger Tasks push sender.
//   cd push-worker
//   node setup.mjs
// 1. Deploys the Worker to your Cloudflare account (signs you in to Cloudflare if needed).
// 2. Creates the push keys and a shared secret, and stores them as Worker secrets.
// 3. Prints the three values to paste into Apps Script > Project Settings > Script Properties.
// The private push key is never printed or saved anywhere except Cloudflare.
// Re-running creates NEW keys, which turns off notifications on every phone until each person
// taps "Turn on notifications" again, so run it once.
import { spawnSync } from 'node:child_process';
import { webcrypto as crypto } from 'node:crypto';

const WRANGLER = ['--yes', 'wrangler@4'];
const run = (args, input) => {
  const r = spawnSync('npx', [...WRANGLER, ...args], { input, encoding: 'utf8', stdio: input === undefined ? ['inherit', 'pipe', 'inherit'] : ['pipe', 'pipe', 'inherit'], shell: process.platform === 'win32' });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.status !== 0) { console.error('\nStopped: wrangler ' + args[0] + ' failed. Fix the message above and run node setup.mjs again.'); process.exit(1); }
  return r.stdout || '';
};
const b64url = (b) => Buffer.from(b).toString('base64url');

console.log('Step 1 of 3: deploying the Worker...');
const out = run(['deploy']);
const url = (out.match(/https:\/\/[^\s]+\.workers\.dev/) || [])[0] || '';

console.log('\nStep 2 of 3: creating push keys and saving them in Cloudflare...');
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
const privateKey = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d;
const secret = b64url(crypto.getRandomValues(new Uint8Array(32)));
run(['secret', 'put', 'VAPID_PUBLIC_KEY'], publicKey);
run(['secret', 'put', 'VAPID_PRIVATE_KEY'], privateKey);
run(['secret', 'put', 'PUSH_SECRET'], secret);

console.log('\nStep 3 of 3: add these in Apps Script > Project Settings > Script Properties');
console.log('(Property on the left, value on the right; copy each value exactly)\n');
console.log('PUSH_WORKER_URL   ' + (url || '<the https://ssg-tasks-push....workers.dev address shown above>'));
console.log('PUSH_SECRET       ' + secret);
console.log('VAPID_PUBLIC_KEY  ' + publicKey);
console.log('\nDone. Keep PUSH_SECRET private.');
