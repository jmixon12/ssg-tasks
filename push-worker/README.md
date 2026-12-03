# Push sender (Cloudflare Worker)

Sends the app's phone notifications. Apps Script can't create the signature web push requires, so
`Code.gs` hands each batch to this Worker, which encrypts and delivers it. Same method as ChoreTrek and
On the Hour. Free Cloudflare plan is plenty (100,000 requests a day; the app uses a few hundred).

## One-time setup

Needs Node.js 20 or later on your computer.

```bash
git clone https://github.com/jmixon12/ssg-tasks.git
```

```bash
cd ssg-tasks/push-worker
```

```bash
node setup.mjs
```

It deploys the Worker (opening Cloudflare sign-in if needed), creates the push keys, stores them in
Cloudflare, and prints three values for Apps Script > Project Settings > Script Properties:
`PUSH_WORKER_URL`, `PUSH_SECRET`, `VAPID_PUBLIC_KEY`.

Run it once. Running it again makes new keys, and every phone would have to turn notifications on again.

## Later changes to worker.js

```bash
npx --yes wrangler@4 deploy
```
