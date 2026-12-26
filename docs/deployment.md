# Vercel with a separate Docker origin

For **vercel-free**, use [the GitHub and Neon guide](vercel-free.md) instead. This page documents the alternative two-host architecture.

**Status** — prepared locally. No Vercel project, server, domain, cloud key or live result is assumed.

## 1. Choose the two origins

Use Vercel for the unchanged static client and a Node WebSocket relay. HTTP rewrites send the API to one always-on Docker host. That host runs the simulator, SQLite, optional Qwen and push sender behind Caddy. Both origins serve the same six routes and contract, including `/ws?matchId=demo&since=0`. No migration is needed.

[Vercel WebSockets](https://vercel.com/docs/functions/websockets) run on Fluid compute and close at the function limit. The [duration table](https://vercel.com/docs/functions/configuring-functions/duration) lists a 300-second Hobby ceiling. A 300-second measurement starts **after** the handshakes. Use a 600-second relay on an eligible plan or use the direct HTTPS match host as the judge URL if the relay cannot sustain the full run. Never mark an interrupted run as passed. Vercel Functions lack the [persistent local disk](https://vercel.com/i/which-platform-should-host-your-docker-app) needed here. Do not put SQLite in temporary function storage.

You need a Vercel account, an always-on Linux machine with Docker Engine and the Compose plugin, SSH access, and an available DNS name. Allow space for the image and growing history. For AI_MODE=local budget at least 2 GiB for the worker plus server and OS headroom. See [measurements](ai-results.md). Verify any hosting costs yourself.

## 2. Verify the source locally

Use Node 24 and the project root. Run the checks on a machine with network and Docker access. Review [the tar dependency review](dependency-audit.md) before release. Use a fresh source checkout without .env. Do not upload your development database, keys, history folder, models or private settings.

```sh
npm ci
npm audit --audit-level=high
npm test
npm run test:contract
npm run test:ai
npm run build
npm run test:docker
```

The separate Redis run needs a disposable local Redis server. Start it in another terminal with `redis-server --bind 127.0.0.1 --port 16593 --save '' --appendonly no`. Run `TEST_REDIS=redis://127.0.0.1:16593 TEST_AI=local npm test`. Stop only that disposable process afterward.

### Docker build recovery

If the full build prints `ECONNRESET` at `npm ci`, the Docker check has not reached startup or load measurement. On the same Mac or Linux machine and user account that ran npm ci, keep Docker Desktop or Docker Engine running. From the project root run the following.

```sh
npm run test:docker -- --cached
```

This test prepares a fresh, temporary runtime from the lockfile with npm in offline mode. It uses 24 JavaScript packages at this revision. It skips the model and native inference packages because both test hubs use AI_MODE=off. The script gives Docker a temporary directory containing app files and those packages. It never mounts the host npm cache into a container. An ENOTCACHED error means the host cache needs a successful npm ci first. Docker still needs node:24-bookworm-slim and redis:7-alpine. Pulls or registry metadata checks may require connectivity.

Both modes create a disposable Compose project, with two hubs and a temporary Redis instance on random loopback ports. Two host-side integration tests use this Redis to exercise cross-hub chat, predictions and reconnects. The 300-second load window starts after all 50 clients connect to hub 2. The script then recreates the services and checks that the cursor survives and continues. Look for the final line `Both hubs resumed the persisted stream after recreation.` Record the metrics and which build mode ran.

The regular Docker build retains the complete Qwen runtime, caches successful package downloads across attempts and retries a failed dependency install up to two more times. Run `npm run test:docker` with reliable connectivity before shipping that image. The cached check covers the AI-off runtime only. Neither local mode proves public WSS performance.

## 3. Start the persistent origin

Replace match.example.org, the SSH login and the expected Vercel production domain. Point the DNS A record at the machine, plus AAAA only if configured. Allow inbound TCP 80 and 443 and protect SSH. Do not expose port 3000. From a normal Git checkout run the following to send only tracked files.

```sh
git archive --format=tar HEAD | ssh user@match.example.org 'mkdir -p ~/krikbuzz && cd ~/krikbuzz && tar -xf -'
ssh user@match.example.org
cd ~/krikbuzz
umask 077
cat > .env.host <<'SETTINGS'
MATCH_HOST=match.example.org
WEB_HOST=your-project.vercel.app
VAPID_SUBJECT=mailto:you@example.org
AI_MODE=local
SETTINGS
docker compose --env-file .env.host -f deploy/compose.yaml config --quiet
docker compose --env-file .env.host -f deploy/compose.yaml up -d --build --wait
docker compose --env-file .env.host -f deploy/compose.yaml ps
curl --fail https://match.example.org/api/health
curl --fail https://match.example.org/api/matches
```

Use hostnames without scheme or trailing slash for MATCH_HOST and WEB_HOST. Use your own monitored contact. Choose AI_MODE=off for low-memory hosting. The template defaults to off and requires no Gemini account. For local Qwen, packaged model parts and the native Linux CPU runtime must install successfully. Check the model with the admin diagnostics endpoint. The template sets production, both APP_ORIGIN values, port 3000, HOST=0.0.0.0, BALL_MS=2500, DEMO_FANS=0, LLM_THREADS=2, DB_PATH=/app/data/krikbuzz.sqlite and MODEL_DIR=/app/models. Redis and provider credentials are unnecessary for this single hub.

Named volumes keep SQLite, the generated VAPID keys, weights and TLS state. Retain the same Compose project name and volumes on upgrades. Do not use down with --volumes on the real project. Back up via `docker compose --env-file .env.host -f deploy/compose.yaml exec match npm run backup` and keep private copies off-host. Confirm the cursor increases within three seconds, restart with `docker compose --env-file .env.host -f deploy/compose.yaml restart match`, and verify the old cursor remains readable and new balls arrive. Watch disk usage and sequence progress as well as the Docker health check.

[Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) terminates TLS and tunnels upgrades. The hub pings every 20 seconds and terminates a missed pong at the next check. The client retries with exponential backoff from 400 ms up to 6.5 seconds plus jitter. Keep additional proxy idle timeouts above 60 seconds. Guest quotas use the immediate peer by default, so proxied guests can share a budget. Only set TRUSTED_PROXY_IP if the immediate peer is fixed and overwrites the client address reliably. Use edge rate limits for public traffic.

## 4. Seed an administrator privately

On that host run these lines in bash. Values are passed to a single seed process. Use a fresh address and at least 12 characters. Do not give the password to judges in a public document.

```sh
printf 'Admin email ' && read -r ADMIN_EMAIL
printf 'Admin password ' && read -rs ADMIN_PASSWORD && printf '\n'
export ADMIN_EMAIL ADMIN_PASSWORD
docker compose --env-file .env.host -f deploy/compose.yaml exec -T -e ADMIN_EMAIL -e ADMIN_PASSWORD match npm run seed:admin
unset ADMIN_EMAIL ADMIN_PASSWORD
exit
```

## 5. Publish the Vercel project yourself

On your computer run the following from the source root. For a plan supporting a longer function, replace 300 with 600. The generation command only writes a local directory. It pins the HTTPS origin in the API [rewrites](https://vercel.com/docs/routing/rewrites) and WSS relay. No Vercel secret variables are needed.

```sh
npm run prepare:vercel -- https://match.example.org 300
cd vercel-site
npx vercel login
npx vercel deploy --prod
cd ..
```

Choose the intended account, create or link the project and use the current directory with the Other preset, Node 24, Fluid compute, no framework build and public as the static output. Deploy **only vercel-site**. The generated function exports an HTTP server for /api/socket. The /ws rewrite preserves the query. Use a region near the match server. Ensure anonymous judges can access the production domain. If Vercel assigned a different hostname, edit WEB_HOST on the Linux host and rerun the Compose up command. Use the stable production hostname, not a random preview. Regenerate the directory after client or backend-URL changes.

## 6. Verify before submitting

Use only an origin you control. The command creates one random fan, one normal chat message and one pick, revokes both sessions and runs the five-minute load test. It checks for a secure cookie, a correct login, public and protected HTTP routes, abuse rejection, replay, scorecard shell, worker script, push key, manifest and the 50-client stream. Synchronize clocks first. No existing password or provider key is needed by the script.

```sh
npm run test:live -- https://your-project.vercel.app
npm run measure:ai -- https://your-project.vercel.app 100
npm run test:live -- https://match.example.org
```

Record actual outputs, URL, commit and time in [load results](load-test-results.md) and the report. If using the direct origin, share the same origin for the app and judge API. A successful shell fetch cannot verify a browser's cache or permission flow. Run these checks on the exact submitted domain.

| Check | Steps | Evidence to record |
|---|---|---|
| Service worker | Open /scorecard online. In browser developer tools open Application → Service workers. Reload and check that /sw.js controls the page. Inspect Cache Storage for the shell and assets. | Domain, browser, active worker, no API response cached |
| Offline scorecard | Note the score and innings. Switch the Network tab to Offline. Reopen /scorecard and reload. Restore the network after several balls. | Saved tables and offline label, then live catch-up with no gaps |
| Wicket push | Sign in as a fan. Use the bell, enable alerts and grant permission. On iOS first install to the Home Screen. Background the app until a wicket. Tap the alert and then opt out. Wait for another wicket. | Delivery, title and score, tap opens match, no alerts after unsubscribe |
| Voice | Allow microphone access, ask for the top scorer, try stop and playback. Repeat with permission denied and type the question. | Transcription, spoken answer and fallback |
| Roles | Sign in with the seeded admin and simulate a ball once outside the timed test. Repeat as a fan through the API. | One new sequence and fan HTTP 403 |
