# Deployment readiness

**PARTIAL.** The Node release builds from both lockfiles and the portable entry ran against local PostgreSQL. This audit changed no deployed service, repository settings, saved environment, database schema or live data. The only requested Git destination is `github/ui-navbar`. The [hosting guide](../vercel-free.md) assigns production to `vercel-free`. GitHub's default branch is `phase-3`. The competition workflow runs checks on push and pull requests. It contains no production publishing step. A read-only Vercel project check confirmed both the production branch and current production ref as `vercel-free`. Vercel classified the preceding `ui-navbar` deployment as a preview. The announced preview alias is [ui-navbar](https://krikbuzz-live-git-ui-navbar-lokeshsattineni018-cmds-projects.vercel.app). Confirm the Git SHA, access policy and health separately after each push.

## Two execution paths

| Check | Long-running Node 24 | Vercel adapter |
|---|---|---|
| Install and packaging | `npm ci`, `npm ci --prefix cloud --ignore-scripts`, `npm run build`, then `npm ci` and `npm start` in the Node release. Production startup and exact `/api/health` checked on loopback. | `vercel.json` invokes `node scripts/install-cloud.mjs` with static output in `public` and no separate platform build. Two portable installs and `tests/cloud-entry.check.mjs` passed in clean release output. Do not install the desktop model tree into the portable package. |
| Static routes | All six URLs opened directly. Same-origin API and WS URLs derive from the page. No separate client endpoint variable required. | Rewrites forward `/api/*` and `/ws` to `api/server.js`. Verify the actual host routes and WSS upgrade on the candidate. |
| Storage | `DB_PATH` selects persistent local SQLite in WAL mode. Sequences and pick uniqueness use database keys. Indexes support innings history, chat, account limit windows and Gemini use. Redis is optional via `REDIS_URL`. Two hubs passed with one local file. | `cloud/postgres.mjs` serializes writes on the single `kb_demo_v1` primary-key row with a revision and JSON snapshot. PostgreSQL tests covered rollback, persistence, concurrent writes and retuning. No MongoDB integration exists. The single snapshot is a contention and growth risk. |
| Runtime and AI | Set `NODE_ENV`, `HOST`, `PORT`, `APP_ORIGIN`, `BALL_MS`, `AI_MODE` and provider settings privately as appropriate. Node defaults to AI off in production. Qwen needs local model assets. Default Node cadence without an override is 2,500 ms. | Check [environment variable requirements](../vercel-free.md) including a dedicated preview database, runtime, clock interval and provider configuration. The adapter projects elapsed time and can precompute a batch. It does not run a permanent Qwen worker. |
| Network and logging | Terminate HTTPS at an upgrade-capable proxy, preserve Host, constrain browser origins and configure `TRUSTED_PROXY_IP` only for a trusted peer. Browser write and socket origin checks and originless native clients tested. Local HTTP cannot establish hosted HSTS or TLS. Startup logs reported port and provider state. Shutdown closed the local listeners. | Require HTTPS and WSS. Origin, preview access protection, certificate, proxy behavior, provider logs and region latency remain to be checked on a real preview. Do not log bodies, cookies, bearer values or connection strings. |
| Offline and push | Root `/sw.js` caches the v25 shell and ignores API reads and writes. Offline reload and return to live passed. Set a valid `VAPID_SUBJECT` for push. | Wicket delivery depends on active function processing. There is no permanent background push worker. Verify subscription and delivery on a real device. |

## Hosting risk

Vercel supports WebSockets within the lifetime of a function. Connections end at the function deadline. The published Hobby maximum is 300 seconds, matching the repository configuration. [Vercel WebSockets](https://vercel.com/docs/functions/websockets) and [duration limits](https://vercel.com/docs/functions/configuring-functions/duration).

`cloud/server.mjs` requests staggered renewal after 270–288 seconds. `server/hub.mjs` closes with code 1012 at the live head and the client reconnects by sequence. Active instances check revisions every 350 ms. A renewal, backpressure close, platform eviction or network outage can delay a particular fan even when replay is complete. The time projection in `cloud/match.mjs` can reconstruct an elapsed match on demand. That does not establish continuous delivery while idle.

Neon Free can suspend inactive compute after five minutes. A cold wake adds uncertainty to the first request. [Neon scale to zero](https://neon.com/docs/introduction/scale-to-zero). For a strict always-awake evaluation, use an authorized long-running origin with durable storage or measure and explicitly accept the renewal and cold-start behavior of the existing adapter.

## Release gates

1. Confirm the candidate SHA, preview routing, isolated backing store and CI result. Never reuse the production database for evaluation writes.
2. With authorization, validate HTTPS, WSS, health, all page refreshes, a real cloud answer and moderation under a small budget, then perform a single 50-client test through multiple renewals. Require every ball within one second, including the maximum. Use synchronized clocks and inspect replay separately.
3. Verify device speech, push and screen-reader output. Inspect retention and slow-client recovery in a longer staging run.
4. The local Docker engine was unavailable. Context checks passed. Run the image job in CI or on a machine with Docker Engine and inspect the actual result. No paid resources or production deployment are part of this audit.
