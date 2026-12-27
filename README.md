# Krikbuzz Live

A real-time T20 cricket match centre (`India v Australia`, `demo` match on a continuous `2.0 s` clock) with ordered WebSocket replay, deterministic live scorecard, first-over prediction locking, moderated fan chat, offline PWA scorecard, wicket Web Push alerts, Voice Ask, and grounded AI commentary/Q&A.

- **Final Public Evaluator URL:** https://krikbuzz-eval-6f4d8f9.vercel.app (`ui-navbar`, Node 24, `BALL_MS=2000`, isolated Neon PostgreSQL `krikbuzz-eval-db`, zero paid billing)
- **System Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md) (Mermaid system & sequence diagrams, schema, lock-free Gemini pipeline, 100k scaling)
- **Original Production (Preserved Untouched):** https://krikbuzz-live-ten-sandy.vercel.app (`vercel-free` @ `9325682`)
- **Authoritative Spec & Submission Docs:** [docs/problem.md](docs/problem.md) · [SUBMISSION.md](SUBMISSION.md) · [docs/requirements.md](docs/requirements.md) · [docs/walkthrough.md](docs/walkthrough.md) · [docs/qa/recruiter-walkthrough.md](docs/qa/recruiter-walkthrough.md)

## Quick Evaluation Guide & Feature Status

### 1. Live URL & 3-Minute Incognito Walkthrough
Open **https://krikbuzz-eval-6f4d8f9.vercel.app** directly in an incognito browser (no Vercel platform login required):
1. **Live Feed & Realtime (`/live`, `/scorecard`):** Watch deliveries arrive every ~`2.0 s` with fixed left/right batter slots, persistent over strip, animated schematic delivery replay (`"Animated replay, not tracking data"`), legal-ball overs (`CRR`/`RRR`/`need X off Y`), and Cricsheet-tested innings math. Refresh `/scorecard` offline to verify the `krikbuzz-layout-v27` PWA shell + saved public score.
2. **Auth & Predictions (`/predict`, `/leaderboard`):** Click **Sign in → Create a fan account** (email + 8+ char password; signup always assigns `role: "fan"`). Pick `0-5`, `6-10`, or `11+` for the next open over; verify first-ball lock (even on wides), `409` duplicate rejection, automatic `10/3/0` settlement after the 6th legal ball, and live rank on `/leaderboard`.
3. **Moderated Chat (`/chat`):** Open a second tab, send harmless cricket banter (delivers in real time), test `422` abuse rejection (never stored or broadcast), and exceed `5` messages in `10 s` to verify `429`.
4. **Grounded Ask (`/ask`):** Ask `"Who is the top scorer?"` (matches `/scorecard` at the returned `seq`), try `"What is the weather?"` (closed refusal), or tap the mic button to use Voice Ask.

### 2. Test Accounts & Access
- **Evaluator public signup:** Use **Sign in → Create a fan account** or `POST /api/auth/signup` (`{email, password, name}`) on `https://krikbuzz-eval-6f4d8f9.vercel.app` to create a disposable `fan` immediately. No shared password is committed to Git.
- **Admin endpoint protection:** `POST /api/matches/demo/simulate` and `GET /api/admin/ai` enforce server-side `role === "admin"` (`401` anonymous, `403` fan, `200` admin only).
- **Separate original production demo:** `https://krikbuzz-live-ten-sandy.vercel.app` (`vercel-free`) remains preserved separately with `judge@gmail.com` (password only in the private submission form).

### 3. Implemented Feature Matrix

| Requirement | Status | Implementation Highlights |
| --- | --- | --- |
| **M1 Auth & roles** | Complete | Scrypt salted password hashes, SHA-256 sessions, `HttpOnly` cookie + Bearer tokens, server-enforced `fan`/`admin` roles |
| **M2 Live feed & model** | Complete | Monotonic `seq`, continuous `2.0 s` clock segments (`BALL_MS=2000`), legal overs, extras, CRR/RRR/chase, 245-ball loop, 251-ball Cricsheet replay check |
| **M3 Realtime WS** | Complete | `/ws?matchId=demo&since=<seq>` 128-row ordered backlog replay + live broadcast; staggered `1012` reconnect ahead of Vercel `300 s` cap |
| **M4 Predictions & board** | Complete | Unique `(cycle, innings, over_no, user)` transactional constraint, first-ball lock, 10/3/0 scoring, void incomplete overs |
| **M5 Fan chat** | Complete | Realtime broadcast, `5 / 10 s` sliding rate cap (`429`), normalized English/Hinglish/Devanagari filter + Gemini (`422`), zero leak of blocked text |
| **M6 Grounded AI** | Complete | Non-blocking Gemini outside PG `FOR UPDATE` locks, `14`-outcome commentary batching, strict enum schema validation, closed refusals, Qwen/scorebook fallback |
| **M7 Engineering & UX** | Complete | Responsive 320–1280px UI, borderless accessible contrast, `:focus-visible`, `forced-colors`, reduced motion, 128 unit + 18 contract + 4 Playwright checks |
| **Bonus (PWA / Voice / Push)** | Complete* | Offline `/scorecard` (`krikbuzz-layout-v27` + `kb-score-v1`), Web Speech Voice Ask, VAPID wicket push (`404`/`410` pruning). *Live notification/mic delivery depends on physical phone OS/carrier. |

### 4. Hosting, AI Usage Log & Known Limitations

- **Hosting Platform:** Vercel Hobby (`iad1`, Node `24.x`, Fluid Compute) + Neon PostgreSQL (`krikbuzz-eval-db`, pooled TLS normalized to `verify-full`). Zero paid billing enabled.
- **AI Usage Log & Grounding Scope:**
  - **Free-tier caps:** Configured per-DB limits `GEMINI_RPM=3`, `GEMINI_RPD=15`, `GEMINI_INPUT_TPM=12000`, `GEMINI_TIMEOUT_MS=4500` on `gemini-3.5-flash-lite` with `reserve=1` for interactive `/ask`/`/chat`.
  - **Three distinct text sources (never fabricated):** (1) *Live Gemini inference* (`provider: 'gemini'`) cached 30 days in `gemini_cache` and coalesced via `gemini_leases`; (2) *Outcome-batched Gemini commentary / innings summaries* (`provider: 'gemini'`, `commentaryPath: 'precomputed'`) seeded once via `scripts/cloud-admin.mjs`; (3) *Deterministic fallback* (`provider: 'scorebook'` or self-hosted `'qwen'` via `Qwen3 0.6B`) on HTTP `429`/timeout/unseeded cloud state.
  - **Historical production baseline (`vercel-free`):** Logged `14/15` daily requests on `krikbuzz-live` during Dec 27 verification (`245` commentary lines `100/100` `gemini`). Evaluator DB (`krikbuzz-eval-db`) keeps usage strictly capped (`<= 8` requests for final verification).
- **Known Limitations:**
  - Vercel Hobby limits individual WebSocket lifetimes to `300 s`; sockets cleanly close with `1012` at `270–288 s` and require `?since=LAST` reconnect (browser client handles this automatically; self-hosted [deploy/compose.yaml](deploy/compose.yaml) removes the cap).
  - Under `15 RPD` exhaustion, uncached novel Ask phrasing falls back to deterministic `scorebook` answers and uncached ambiguous chat relies on the local English/Hinglish/targeted-abuse filter.

## Local Clean Node 24 Quick Start

### Option B — Local clean Node 24 run
With Node 24 installed, run one command per line against an isolated SQLite database:

```sh
git clone --branch ui-navbar --single-branch https://github.com/lokeshsattineni018-cmd/krikbuzz-live.git
cd krikbuzz-live
npm ci
npm ci --prefix cloud --ignore-scripts
AI_MODE=off BALL_MS=2000 DB_PATH=data/judge.sqlite npm start
```

Open http://localhost:3000. Sign up with a new email and an 8+ character password (always creates a `fan`; `/simulate` returns `403`). [Seed a private administrator](#seed-a-private-administrator) against the same `DB_PATH` to demonstrate admin simulation. Restart with `AI_MODE=local` for local Qwen3 0.6B inference (`~1.13 GiB` RAM), or configure `GEMINI_API_KEY` for cloud inference.

## Run on a Mac or Linux

Use **Node.js 24** and npm. If you already use nvm, run `nvm install 24` and `nvm use 24` first. Open Terminal in the extracted **krikbuzz** directory.

```sh
node -v
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The same process serves the client, API and WebSocket. Stop it with Control-C. Run `npm run dev` again to resume. SQLite is built into Node. In development auto mode without a Gemini key, Qwen runs locally.

- The first install needs an internet connection. Allow a few GB of free space for native packages, npm's cache and the 397 MB local model. Install scripts are disabled by the checked-in npm configuration. Keep optional dependencies enabled for the native runtime.
- The first launch assembles the model in `models/` and checks the pinned SHA-256 digest. Apple Silicon first tries Metal. If context creation fails, the worker retries once with CPU inference. Set `GGML_METAL_DEVICES=0` to request CPU execution directly on this Mac. Linux uses the prebuilt CPU runtime. Model loading and inference happen in a child process.
- A new database opens at 156/4 after 17.3 overs and advances every 2.5 seconds. The score in the screenshots is a moment in the chase. The simulator runs only while the server process runs.
- `npm run dev` adds eight demo accounts, simulated predictions and clearly marked chat reactions. `npm start` runs without new demo activity. For a clean room, start with a separate database, e.g. `DB_PATH=data/clean.sqlite npm start`.
- The optional settings are documented in `.env.example`. Copy it to `.env` if needed. No passwords, keys or user database are included.

## Set up Gemini and Qwen

Use a [Google AI Studio API key](https://aistudio.google.com/apikey) from a **free-tier project**. Keep a separate project for this demo if you can. Its [actual model quotas](https://aistudio.google.com/rate-limit) can vary. Leave billing disabled if you need to guarantee zero spend. The app cannot look up your Google billing plan.

From the extracted project root, create the local settings file once. On macOS, Command-Shift-Period toggles hidden files in Finder.

```sh
cp -n .env.example .env
```

Open **.env next to package.json** in your editor. If you have the old config, change AI_MODE from local to auto. Set these entries, replacing the example value with your key.

```dotenv
AI_MODE=auto
GEMINI_API_KEY=replace_with_your_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Restart with `npm run dev`. The server loads .env on startup. A pre-existing environment variable takes precedence. For a hosted server, set the same values with its private environment settings. Docker Compose forwards the selected variables to both hubs. Never put the key in public/, the client bundle, .env.example, Git or a screenshot. The server sends it in a request header and excludes it from the local Qwen child process.

### Check that it works

1. On a new database, look for the Gemini primary startup message and wait a few seconds. This banner confirms configuration only.
2. In another terminal at the project root, run `npm run ai:status`. The command reads local request counts, validated cached replies and any active cooldown without spending quota. For Docker Compose, run `docker compose exec hub1 npm run ai:status` instead.
3. Open Ask the match. You can inspect the answer's provider field in the network response. A successful Gemini reply or cache hit says `gemini`. A local reply says `qwen`. The scorebook supplies a last-resort answer. Unrecognized questions may go to Gemini to choose a supported calculation.
4. On a fresh database, a positive cache count means a Gemini response passed validation. On a reused database, a cache hit can come from earlier runs, even if the key has since changed. A 403 can indicate a key or access problem. After correcting configuration, restart and allow any recorded cooldown to expire.

With no key, auto mode uses local Qwen. To force local processing set `AI_MODE=local`. For deterministic tests without an LLM use `AI_MODE=off`. Qwen stays available for chat moderation in both auto and local modes. With Gemini enabled, unfamiliar questions may go to Google for classification and chat text may go to Google for moderation after local filtering. The model does not need account credentials. Avoid personal details.

### Cloud budget and caching

| Setting | Default | Behavior |
| --- | --- | --- |
| GEMINI_RPM | 3 | Maximum attempts in any rolling 60 seconds |
| GEMINI_RPD | 15 | Maximum attempts in any rolling 24 hours |
| GEMINI_INPUT_TPM | 12000 | Estimated input budget per minute, using the UTF-8 bytes of the request plus 256 units of headroom per call |
| GEMINI_TIMEOUT_MS | 4500 | Request timeout before local fallback |

On Node, commentary and summary jobs leave the final request in each minute and day window for interactive use. Input units remain shared. These are app limits. Check your project quota and lower them if necessary. Zero disables cloud processing. Input estimates can differ from Google's token meter. Other apps or databases using the same Google project can consume its quota independently. Keep the SQLite file persistent and shared by both hubs. A fresh file starts a fresh counter.

- A new demo typically uses one request for the 14 independent delivery types and one for the completed first innings. The commentary batch uses the outcome, extras, dismissal type and recorded shot. The scorer supplies player names locally. Each delivery starts with a cached or scorebook line, and late AI text updates it asynchronously.
- Ask computes the record at the requested sequence first. Equivalent questions with identical answer facts share a reply. A change to a relevant figure creates a new cache key. The current seq and overs are attached to each response separately.
- Only validated responses are saved. The cache includes the model, prompt, schema and relevant data in its key and expires after 30 days. The app uses a local SQLite cache with no paid context caching. Qwen has a separate delivery cache so fallback text cannot overwrite a valid Gemini result.
- Concurrent requests share one in-flight operation. A database transaction coordinates claims and counts attempts across hubs and restarts. Failures count toward limits. There are no immediate retries. HTTP 429 respects Retry-After and provider delay hints. An identified daily exhaustion pauses calls for at least a day. Timeouts and invalid output pause new requests for a minute. Already validated cache hits remain available.

## Try the six screens

| Screen | Route | Try it |
| --- | --- | --- |
| Live | `/` | Follow the score, this over and commentary. Select any delivery for a schematic replay. |
| Scorecard | `/scorecard` | Switch between the completed and active innings during a chase. Check strike rates, extras, bowling figures and falls of wickets. |
| Predict | `/predict` | Sign in, choose a range and lock it before the next over starts. Watch it settle after six legal balls. |
| Leaderboard | `/leaderboard` | Follow scored picks, exact hits, adjacent hits and your standing for this game. |
| Fan chat | `/chat` | Post from one account and watch it arrive in a second window. Try a quick reaction, a like and the fan poll. |
| Ask the match | `/ask` | Ask “Who is the top scorer?”, “How many runs this over?” or “How much did that six change the chase?” Each reply identifies its scorecard snapshot. |

Choose **Sign in → Create a fan account** to register. Every public signup creates a fan. To promote an existing account, run the following in a second terminal from the same directory, using the same DB_PATH.

```sh
npm run admin -- your-registered-email@example.com
```

Refresh and open the profile menu to simulate a delivery. The server rechecks the role on each request. There is no default admin password.

The mobile bottom bar links to all six pages. The desktop header includes the Ask button. The helmets use animated pre-rendered assets with subtle pointer motion. A six triggers a 1.06 second SVG trail. The scoreboard changes independently of animations. Reduced motion follows the system setting.

## Credits and attribution

- **Player jersey vector artwork**: Rendered inline by `public/jersey.js` (`stripJersey` and `<PlayerJersey>`) using first-party vector silhouettes authored in-repo with team colours, deterministic hash squad numbers for demo players, and initials only for real Cricsheet replay players. Unused third-party SVG Repo copies in `assets/third-party/jerseys/` are excluded from production builds (`NOTES.md` stays `UNVERIFIED`). See [docs/credits.md](docs/credits.md) for all runtime packages and fonts.
- **2024 T20 World Cup replay verification fixture (`tests/fixtures/1415755.json`)**: Contains information from [Cricsheet](https://cricsheet.org/), made available under the [Open Data Commons Attribution License 1.0 (ODC-By 1.0)](https://opendatacommons.org/licenses/by/1-0/). Used strictly in automated regression tests (`tests/real-match.test.mjs`, separate from the fictional live `demo` match). See [docs/credits.md](docs/credits.md).

## Release verification

See the [Phase 13 report](docs/qa/final-report.md), [requirement matrix](docs/qa/requirements-matrix.md) and [five-minute walkthrough](docs/qa/recruiter-walkthrough.md). The measurements are local. The public site at the top of this guide runs on a separate branch.

To repeat the [synchronized WebSocket measurements](docs/qa/websocket-performance.md), run these commands one at a time after installing dependencies. Each starts isolated local services. The final command requires redis-server on PATH.

```sh
node tests/phase13-realtime.mjs fanout
node tests/phase13-realtime.mjs recovery
node tests/phase13-realtime.mjs redis
```

## Test and package

```sh
npm test
npm run test:contract
npm run test:ai
npm run build
```

The default suite uses temporary databases. Redis integration is skipped unless TEST_REDIS is provided. The Gemini tests use a simulated HTTP transport. The model check deliberately simulates a Gemini 429, then starts real local inference and fails if Qwen cannot initialise. The logged pauses in the test output are expected. These tests do not use real Google credentials. To include the two-hub integration test, start a disposable local Redis and run the suite with the model enabled for the latency test.

```sh
TEST_REDIS=redis://127.0.0.1:6379 TEST_AI=local npm test
```

The CI workflow runs the Node suite with Redis and Qwen, a separate contract command, the model check, build and disposable container checks. Local paired-stream tests exclude TCP, TLS and Redis. See the linked results for their scope.

Additional checks for Node 24 are available.

| Command | What it checks |
| --- | --- |
| `npm run test:load -- http://localhost:3000` | Runs against an already running origin. Verifies 50 clients for five minutes against HTTP history, latency percentiles, cadence and ten reconnects. Accepts ws and wss URLs too. Use a synchronized clock when testing another machine. |
| `npm run test:docker` | Builds a disposable two-hub project with no Gemini credentials, random loopback ports and separate volumes. Runs the Redis integration checks, five-minute fan-out and persistence after recreation. Removes only the disposable project and its volumes. Requires Docker Engine and Compose on macOS or Linux. |
| `npm run test:docker -- --cached` | Uses the host npm cache after a successful npm ci for an AI-off Docker check. Avoids the in-container dependency download. Requires the Node and Redis images or access to pull them. See [Docker recovery](docs/deployment.md#docker-build-recovery). |
| `npm run test:memory` | Optional restricted-runner suite using paired streams for HTTP and WebSocket framing. Leave TEST_REDIS unset. This cannot measure network latency or test Redis. The ordinary test command still uses TCP. |
| `npm run backup` | Creates a new private SQLite snapshot in the backups directory next to the live database. Checks integrity and prints its final sequence. Secure these files like the live database. |

The build checks JavaScript syntax and manifest icons, then copies a complete Node release into `dist/`. Run `npm ci` and `npm start` in a fresh copy of that directory. The source root is also directly runnable. Keep the server files and database out of any static web root. Only `public/` is served.

## HTTP and WebSocket contract

All POST bodies use JSON. Supply the token from signup or login as `Authorization: Bearer <token>`. The browser uses a seven-day HttpOnly, SameSite=Lax cookie. Secure cookies are used in production or behind an HTTPS proxy. Passwords use per-account salts and scrypt. Sessions store a digest of a random token. Sign out revokes the token.

| Method and path | Authentication | Request or result |
| --- | --- | --- |
| GET /api/health | Public | `{"status":"ok"}` |
| POST /api/auth/signup | Public | `{email,password,name}` returns `{token,user}`. Passwords need eight characters. |
| POST /api/auth/login | Public | `{email,password}` returns `{token,user}`. |
| GET /api/auth/me | Public | `{user}` or a null user. |
| POST /api/auth/logout | Session | Ends that session. |
| GET /api/admin/ai | Admin | Provider configuration, Qwen state, local Gemini budgets/cooldown (without keys), delivery commentary provenance counts, and last 25 sanitized AI telemetry events. |
| GET /api/matches | Public | `{matches:[...]}` with the latest seq, innings, over and score. |
| GET /api/matches/demo | Public | Current cycle snapshot, including scorebook, chat, picks, votes, summaries, model state and public push key. |
| GET /api/matches/demo/balls?since=230 | Public | `{balls:[...]}` with every stored seq greater than 230 in ascending order, across restarts and cycles. |
| POST /api/matches/demo/predictions | Fan or admin | `{"innings":2,"over":19,"bucket":"6-10"}`. Ranges are `0-5`, `6-10`, `11+`. |
| GET /api/matches/demo/predictions | Fan or admin | Personal pending, scored and void picks. |
| GET /api/matches/demo/leaderboard | Public | `{leaderboard:[...],cycle,myRank}` ranked by points, exact hits, then user ID. |
| GET or POST /api/matches/demo/chat | Public read, authenticated write | Read the latest 80 messages or post `{text}` up to 240 characters. |
| POST /api/matches/demo/like | Fan or admin | `{id}` toggles a like. |
| POST /api/matches/demo/poll | Fan or admin | `{team}` with 0 for Australia or 1 for India. |
| POST /api/matches/demo/ask | Public | `{question}` returns an answer, source, seq, overs and an optional comparison. |
| GET /api/matches/demo/summaries | Public | One sentence and three highlights for each completed innings. |
| POST /api/matches/demo/push | Fan or admin | Browser subscription with an optional remove flag. |
| POST /api/matches/demo/simulate | Admin | Advances one delivery and returns the committed ball. |

An optional `cycle` on writes prevents stale submissions after rollover. The client includes it. A question can include a current-cycle `seq` to pin the answer to what was visible. When provided, the Ask sequence must be a positive safe integer within this cycle. Invalid types return 400 and stale or future sequences return 409. Invalid requests use 400, absent authentication 401, wrong roles 403, locked or duplicate picks 409, blocked chat 422, and rate limiting 429. The chat quota is five attempts per user in a sliding ten-second window.

Open `ws://localhost:3000/ws?matchId=demo&since=230` after reading the current sequence. Use `wss` over HTTPS. A missing WS cursor joins at the latest event. On HTTP /balls it starts at zero. Invalid or repeated cursors return 400. A future cursor yields an empty HTTP list or a rejected WS upgrade. Plain clients may omit Origin. APP_ORIGIN accepts a comma-separated list of exact browser origins. A zero cursor requests the complete log. The stream is read-only. Advance the cursor **only** for messages with `type` equal to `ball`. Other messages include `commentary`, `summary`, `leaderboard`, `chat`, `like` and `poll`.

## Walkthrough

### How a fan catches up

1. Each SQLite transaction assigns the next integer sequence and persists the delivery before broadcast. A cycle identifies a replay of the two innings. Sequence numbers never reset.
2. The client remembers the last applied delivery and reconnects with that cursor. While a socket is replaying, live broadcasts skip it. The server reads pages of 128 stored balls in order until it reaches the end. The final read and switch to live mode run in one synchronous turn.
3. The client ignores duplicates and reconnects on any sequence gap. A heartbeat clears dead connections. Slow clients with excessive buffered data reconnect using their cursor. The HTTP history endpoint exposes the same log.
4. Redis sends committed changes between instances. The hub also checks SQLite every 350 ms for missed deliveries. Chat and ranking snapshots refresh on reconnect. A Redis outage can delay non-ball updates until refresh.

### How the score and predictions are settled

The delivery log is the source for the score, batter and bowler tables, extras, CRR, RRR and falls of wickets. Wides and no-balls add runs without using a legal ball. An over with 17.3 displayed means 105 legal deliveries, so India need 26 from 15 at 156/4 against 181. The required rate is 26 × 6 ÷ 15 = 10.40.

Innings and over inputs are one-based. A prediction is accepted only for the next over. The first delivery locks that over, even a wide. A write transaction and a unique key on cycle, innings, over and user prevent duplicates. The sixth legal ball settles open picks in the same transaction. Incomplete or unplayed overs become void at innings end and never affect the leaderboard. Exact, adjacent and other buckets earn 10, 3 and 0 points. During the final over of the chase the UI displays results. A new cycle starts with the first delivery of Australia's innings.

### How the model stays grounded

The scorer computes facts from stored balls at the requested cursor. Supported questions cover scores, run rates, targets, top scorers, batter runs, counts, partnership, strike, last delivery, wickets and the effect of a six. For new wording the model chooses an allowed calculation or unsupported. The cached choice is re-evaluated at the requested cursor. Incorrect classification is possible. Explicit team and player names are matched in English. Use AI_MODE=local to keep questions local. No arbitrary model-generated number is accepted.

Gemini uses structured replies constrained to approved factual wordings, and the server checks each response against its allowed values. Qwen3 0.6B uses grammar-constrained inference through node-llama-cpp. Both models select wording for facts computed by the scorer. An innings summary includes three computed highlights. Moderation combines normalized abuse checks with a two-label classifier when a provider is available. A small classifier can miss abuse or reject benign text.

The score stream never waits for either model. If both fail, the scorer still supplies deterministic text and the local abuse filter remains active. Run the separate model check before presenting the project.

### What would break first at 100,000 fans

At the deployed `BALL_MS=2000` cadence (`2.0 s`), a `500`-byte ball to `100,000` fans is `50 MB` per delivery (`25 MB/s` = `200 Mbit/s` average, `400 Mbit/s`+ inside a `1 s` burst before TLS/WS overhead), plus `~3.05 GiB` RAM at `32 KiB`/socket and `12.8 M` reads during a 128-ball reconnect storm. On the deployed Vercel + Neon architecture, the single-room `kb_demo_v1` JSONB `FOR UPDATE` write lock (`POST /chat`, `POST /predictions`) and serverless socket concurrency / `270–288 s` renewal handshakes saturate before egress bandwidth; on a single Node/SQLite host, outbound bandwidth, socket fan-out, and the single SQLite writer lock contend first.

For a national-scale deployment, shard WebSocket gateways by match, cache replay windows and immutable score snapshots, use partitioned transactional tables + Redis/Kafka event fan-out, send top ranks plus each viewer's own position, bound slow clients, and isolate AI and Web Push workers.

## Running two instances and deployment

On vercel-free, deploy this repository root following the [GitHub and Neon instructions](docs/vercel-free.md). Skip prepare:vercel. The [older release guide](docs/deployment.md) is for a separate Docker origin. The SQLite and Qwen sections above still describe npm start locally. After deployment run `npm run test:live -- https://YOUR-DOMAIN` on an origin you own. It creates a fan, chat message and prediction before the load test. Run `npm run measure:ai -- https://YOUR-DOMAIN 100` for recent commentary coverage.

- With Docker Compose installed, `docker compose up --build` starts local hubs on ports 3000 and 3001 with a Redis instance and persistent shared volumes. Open both ports to compare updates. Stop with `docker compose down` to retain data.
- Alternatively, run two terminals from the same project with `PORT=3000 REDIS_URL=redis://127.0.0.1:6379 npm run dev` and `PORT=3001 REDIS_URL=redis://127.0.0.1:6379 npm run dev`. Both processes need the same SQLite file and Redis channel. An atomic check of the shared clock prevents duplicate ticks.
- For one public instance use a long-running Node 24 or Docker service with a persistent writable volume at `/app/data`, an HTTPS reverse proxy supporting WebSocket upgrades, and a stable APP_ORIGIN. Preserve the Host header. Configure NODE_ENV=production and VAPID_SUBJECT. Use a trusted proxy rate limiter for external traffic. Guest limits use the immediate peer address by default. For a single trusted proxy that replaces X-Real-IP on every request, set TRUSTED_PROXY_IP to its exact socket address. Keep direct access to Node private. APP_ORIGIN, when supplied, restricts browser writes and WebSockets to that scheme and host.
- SQLite WAL requires a local filesystem. Multi-host deployments need shared transactional storage. Avoid putting this SQLite file on a network share. The simulation retains historical balls, so plan disk monitoring and backups.
- Wicket notifications use Web Push. The bell asks signed-in fans to opt in. A supported browser, a secure origin, permission and access to its push service are required. Voice input and spoken answers use browser APIs. Speech recognition may use a browser vendor's voice service.
- After a successful online load, the service worker caches the application shell and the last scorecard is kept in local storage. Offline mode labels the saved score. Authentication, messaging and predictions require connectivity. Live updates resume on reconnect.
- This verification used local Qwen and simulated Gemini responses. Check cloud inference separately if enabled. The cached AI-off Docker check delivered all 5,950 messages in five minutes, recovered all ten interrupted clients and resumed the saved stream after container recreation. The slowest live message took 31 ms over local TCP. The full model image, public traffic, responsive layouts, physical notification delivery and microphone recognition remain release checks.

## Project map

| Path | Responsibility |
| --- | --- |
| public/ | Six views, shared scorer, client state, accessibility, styles, animations, local art, fonts, manifest and service worker |
| server/index.mjs | HTTP routes, input validation, cookie and bearer handling |
| server/store.mjs | SQLite schema, transactions, rate limits, passwords and sessions |
| server/engine.mjs | Simulator clock, persistence, picking, scoring, summaries and push |
| server/hub.mjs | WebSocket replay, fan-out, heartbeat and Redis |
| server/ai.mjs and server/model.mjs | Provider selection, fact extraction, moderation and local inference |
| server/gemini.mjs | Gemini requests, validation, cache, quotas and cooldowns |
| src/match.json and scripts/fixture.mjs | Fictional T20 scorebook and its reproducible generator |
| tests/ | Contract, scoring, replay, concurrency, rendering and load tests |

The artwork is bundled with the client. Self-hosted Inter includes its OFL notice (`public/fonts/Inter-OFL.txt`) in the fonts directory; all UI artwork and `<PlayerJersey>` vector silhouettes are first-party assets authored in-repo (see [docs/credits.md](docs/credits.md)). The Qwen3 0.6B Q4_K_M weights by Qwen and Unsloth are installed through the locked tripilot-model-qwen npm data packages. The package includes Apache-2.0 licensing, a notice and provenance. No model weights or native binaries are embedded in the source archive.

## Runtime configuration

| Variables | Purpose |
|---|---|
| HOST, PORT, DB_PATH, BALL_MS | Bind address, port 3000, SQLite file and delivery interval (`2500` ms default, `2000` ms on evaluator/production) |
| DATABASE_URL | Optional pooled TLS PostgreSQL URL for Vercel / serverless cloud mode (`cloud/postgres.mjs`) |
| NODE_ENV, APP_ORIGIN, TRUSTED_PROXY_IP | Production cookies, exact browser origins and optional immediate trusted peer |
| DEMO_FANS, REDIS_URL, REDIS_CHANNEL | Optional samples outside production, shared pub/sub and match channel |
| AI_MODE, LLM_THREADS, MODEL_DIR, GGUF_FILE | Production defaults to off if unset. Development defaults to auto. Local uses Qwen. Compose defaults to off. |
| GEMINI_API_KEY, GEMINI_MODEL, GEMINI_RPM, GEMINI_RPD, GEMINI_INPUT_TPM, GEMINI_TIMEOUT_MS | Optional cloud settings and limits described above |
| VAPID_SUBJECT | Monitored mailto contact for push. Generated keys persist with SQLite. |
| ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME | One-time seed process only |

### Seed a private administrator

Run once in the same working directory as the app. The example uses the quick-start database. Substitute your actual DB_PATH for other installations. Use a new email. In zsh or bash, enter these commands one line at a time.

```sh
export DB_PATH=data/judge.sqlite
printf 'Admin email ' && read -r ADMIN_EMAIL
printf 'Admin password ' && read -rs ADMIN_PASSWORD && printf '\n'
export ADMIN_EMAIL ADMIN_PASSWORD
npm run seed:admin
unset ADMIN_EMAIL ADMIN_PASSWORD
```

Use at least 12 characters. ADMIN_NAME is optional. The script reads process variables only, refuses existing fans and leaves an existing admin unchanged. Sign in normally. A fan receives 403 on simulation. Production disables sample activity and hides past samples. In development, labelled samples follow real fans. Your rank appears after the first complete predicted over.
