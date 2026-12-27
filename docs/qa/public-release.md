# Evaluator access and release gates

[Public application](https://krikbuzz-live-ten-sandy.vercel.app) · [Reviewed source](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/tree/ui-navbar) · [Installation](../../README.md#option-b--local-clean-node-24-run) · [Five-minute demo](recruiter-walkthrough.md)

## Which build is accessible?

The public deployment is `vercel-free` at `9325682`. The reviewed candidate includes the compact strip at `df24e9f`. GitHub's default branch is `phase-3`, so use the explicit source link. The [assignment](../problem.md) permits any stack, specifies a looping demo, and imposes no five-over limit. The recorded T20 and existing storage choices meet those scope constraints.

| Signed-out check | Existing public site | ui-navbar preview |
|---|---|---|
| HTTPS home, health, matches | 200, health reported ok, demo listed | 302 to vercel.com for all three |
| WSS upgrade at /ws | Connected over TLS | 302 before upgrade |
| Live delivery | Sequences 41144–41148, receipt gaps 2100, 1751, 2103 and 2108 ms | Blocked |
| Reconnect with since=41148 | After a 5.2 s pause, two missed records then the next sequence, 41149–41151 in order matching HTTP history | Blocked |

One read-only spectator at a time. Receipt spacing measures cadence, not creation-to-receipt latency. No hosted load test, account writes, database restart or provider calls were attempted. Full API contracts passed locally in [Phase 13](final-report.md). The public check covers only the reads above. A previous [CI run](https://github.com/lokeshsattineni018-cmd/krikbuzz-live/actions/runs/52065611403) passed Docker and the isolated PostgreSQL entry check.

## Two independent preview blockers

1. Vercel Authentication has `all_except_custom_domains` enabled. This is [Standard Protection](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication), covering preview URLs before application code executes. A Krikbuzz fan account cannot satisfy this gate. A browser share session alone is insufficient for anonymous HTTP and native WebSocket clients. Keep project protection in place.
2. The project has a Production database binding and a Preview binding restricted to `vercel-free-preview`. Neither supplies `ui-navbar`. The function entry calls `connect()` before serving requests and requires `DATABASE_URL`. With approval, provision an empty PostgreSQL database and separate role, without a production data copy. In Vercel set a new [branch-specific variable](https://vercel.com/docs/environment-variables) for Preview → ui-navbar only, using its pooled TLS connection string via private input. Preserve the other two bindings. The first initialization creates the demo table in this empty database. Obtain approval for that initialization and redeploy only the preview. This repairs the database path while preserving authentication.

## Hosting and submission decision

The web client uses same-origin HTTPS and WSS. Vercel routes the API and /ws to api/server.js. Fluid compute is enabled. The cloud adapter persists a PostgreSQL snapshot, serializes writes and reconstructs sequenced deliveries from the recorded book and clock segments. It can catch up after inactivity. It has no continuously running simulator process. [Vercel WebSockets](https://vercel.com/docs/functions/websockets) end at the [function duration limit](https://vercel.com/docs/functions/configuring-functions/duration). This project sets 300 seconds and schedules renewal at 270–288 seconds. Clients must reconnect with the last sequence. This can interrupt a raw evaluator socket.

**Preferred independent evaluator release** — with owner approval, run the reviewed branch on an existing always-on Node 24 host with [Compose](../../deploy/compose.yaml), a fresh persistent volume and a separate public hostname. Caddy handles TLS and upgrades. Node continuously ticks, stores deliveries in SQLite WAL and replays in order. This avoids changes to the existing Vercel project and needs no preview database secret. Confirm host capacity, DNS and approval for the new database before startup. Do not create paid services without approval.

| Setting | Purpose |
|---|---|
| MATCH_HOST | Dedicated DNS hostname for Compose and TLS |
| APP_ORIGIN | Exact public HTTPS origin for Node. Compose derives it from the hostname. Leave unset for same-host Vercel preview checks. |
| DB_PATH | Persistent local SQLite file for Node. Compose mounts /app/data. |
| DATABASE_URL | Vercel only, isolated pooled PostgreSQL connection with TLS |
| BALL_MS | Set 2000 for a two-second target. Default 2500 ms. |
| AI_MODE | Node local uses provisioned Qwen weights. Off gives deterministic fallback only. Verify actual model-backed features before submission. |
| GEMINI_API_KEY | Optional server-only cloud provider credential. Use a separately authorized budget. Existing project binding is production-only. |
| REDIS_URL, VAPID_SUBJECT | Optional shared Node hub bus and push contact respectively |

If time only permits a Vercel release, use a separate evaluator project with its own public domain, empty database and explicit approval for the deployment. Function lifetime still applies. The fastest zero-change fallback is the existing public link with its older revision clearly disclosed.

Before handing over a new URL, verify its commit, anonymous HTTP and WSS access, cadence, replay, isolated writes and model availability. Seek separate approval for the 50-client hosted check. Keep credentials out of Git, logs and submission links.
