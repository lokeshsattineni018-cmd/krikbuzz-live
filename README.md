# Krikbuzz Live

A live T20 match centre with a looping India v Australia demo, recorded delivery history, fan accounts, predictions, moderated chat and a local language model. The six screens use the approved blue and yellow helmet artwork. The match and player names are simulated.

## Run on a Mac or Linux

Use **Node.js 24** and npm. If you already use nvm, run `nvm install 24` and `nvm use 24` first. Open Terminal in the extracted **krikbuzz** directory.

```sh
node -v
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The same process serves the client, API and WebSocket. Stop it with Control-C. Run `npm run dev` again to resume. No separate database installation or AI key is needed.

- The first install needs an internet connection. Allow a few GB of free space for native packages, npm's cache and the 397 MB local model. Install scripts are disabled by the checked-in npm configuration. Keep optional dependencies enabled for the native runtime.
- The first launch assembles the model in `models/` and checks the pinned SHA-256 digest. Apple Silicon uses the prebuilt Metal runtime. Linux uses the prebuilt CPU runtime. Model loading and inference happen in a child process.
- A new database opens at 156/4 after 17.3 overs and advances every 2.5 seconds. The score in the screenshots is a moment in the chase. The simulator runs only while the server process runs.
- `npm run dev` adds eight demo accounts, simulated predictions and clearly marked chat reactions. `npm start` runs without new demo activity. For a clean room, start with a separate database, e.g. `DB_PATH=data/clean.sqlite npm start`.
- The optional settings are documented in `.env.example`. Copy it to `.env` if needed. No passwords, keys or user database are included.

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

## Test and package

```sh
npm test
npm run test:ai
npm run build
```

The default suite uses temporary databases. Redis integration is skipped unless TEST_REDIS is provided. The model check starts real local inference and fails if it cannot initialise. To include the two-hub integration test, start a disposable local Redis and run the suite with the model enabled for the latency test.

```sh
TEST_REDIS=redis://127.0.0.1:6379 TEST_AI=local npm test
```

A clean Node 24 Linux run with these options passed all 27 tests. The cadence test opened 50 independent sockets and observed three consecutive deliveries on each, with 150/150 updates and a maximum local delay of 14 ms. The test compares the server's delivery timestamp to the receiving process on the same host. Internet latency, TLS proxies and a 100,000-connection workload require separate deployment tests.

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
| GET /api/matches | Public | `{matches:[...]}` with the latest seq, innings, over and score. |
| GET /api/matches/demo | Public | Current cycle snapshot, including scorebook, chat, picks, votes, summaries, model state and public push key. |
| GET /api/matches/demo/balls?since=230 | Public | `{balls:[...]}` with every stored seq greater than 230 in ascending order, across restarts and cycles. |
| POST /api/matches/demo/predictions | Fan or admin | `{"innings":2,"over":19,"bucket":"6-10"}`. Ranges are `0-5`, `6-10`, `11+`. |
| GET /api/matches/demo/predictions | Fan or admin | Personal pending and scored picks. |
| GET /api/matches/demo/leaderboard | Public | `{leaderboard:[...],cycle}` ranked by points, exact hits, then user ID. |
| GET or POST /api/matches/demo/chat | Public read, authenticated write | Read the latest 80 messages or post `{text}` up to 240 characters. |
| POST /api/matches/demo/like | Fan or admin | `{id}` toggles a like. |
| POST /api/matches/demo/poll | Fan or admin | `{team}` with 0 for Australia or 1 for India. |
| POST /api/matches/demo/ask | Public | `{question}` returns an answer, source, seq, overs and an optional comparison. |
| GET /api/matches/demo/summaries | Public | One sentence and three highlights for each completed innings. |
| POST /api/matches/demo/push | Fan or admin | Browser subscription with an optional remove flag. |
| POST /api/matches/demo/simulate | Admin | Advances one delivery and returns the committed ball. |

An optional `cycle` on writes prevents stale submissions after rollover. The client includes it. A question can include a current-cycle `seq` to pin the answer to what was visible. Invalid requests use 400, absent authentication 401, wrong roles 403, locked or duplicate picks 409, blocked chat 422, and rate limiting 429. The chat quota is five attempts per user in a sliding ten-second window.

Open `ws://localhost:3000/ws?matchId=demo&since=230` after reading the current sequence. Use `wss` over HTTPS. A missing cursor joins at the latest event. A zero cursor requests the complete log. The stream is read-only. Advance the cursor **only** for messages with `type` equal to `ball`. Other messages include `commentary`, `summary`, `leaderboard`, `chat`, `like` and `poll`.

## Walkthrough

### How a fan catches up

1. Each SQLite transaction assigns the next integer sequence and persists the delivery before broadcast. A cycle identifies a replay of the two innings. Sequence numbers never reset.
2. The client remembers the last applied delivery and reconnects with that cursor. While a socket is replaying, live broadcasts skip it. The server reads pages of 128 stored balls in order until it reaches the end. The final read and switch to live mode run in one synchronous turn.
3. The client ignores duplicates and reconnects on any sequence gap. A heartbeat clears dead connections. Slow clients with excessive buffered data reconnect using their cursor. The HTTP history endpoint exposes the same log.
4. Redis sends committed changes between instances. The hub also checks SQLite every 350 ms for missed deliveries. Chat and ranking snapshots refresh on reconnect. A Redis outage can delay non-ball updates until refresh.

### How the score and predictions are settled

The delivery log is the source for the score, batter and bowler tables, extras, CRR, RRR and falls of wickets. Wides and no-balls add runs without using a legal ball. An over with 17.3 displayed means 105 legal deliveries, so India need 26 from 15 at 156/4 against 181. The required rate is 26 × 6 ÷ 15 = 10.40.

Innings and over inputs are one-based. A prediction is accepted only for the next over. The first delivery locks that over, even a wide. A write transaction and a unique key on cycle, innings, over and user prevent duplicates. The sixth legal ball settles open picks in the same transaction. Exact, adjacent and other buckets earn 10, 3 and 0 points. During the final over of the chase the UI displays results. A new cycle starts with the first delivery of Australia's innings.

### How the model stays grounded

The scorer computes facts from stored balls at the requested cursor. Supported questions cover scores, run rates, targets, top scorers, batter runs, counts, partnership, strike, last delivery, wickets and the effect of a six. A question outside the supported patterns receives an explicit refusal. No arbitrary model-generated number is accepted.

Qwen3 0.6B runs through node-llama-cpp with a grammar restricting output to validated phrasings. Live commentary starts with a delivery-derived line and is updated asynchronously when the model finishes. Repeated deliveries reuse model results. An innings summary includes three computed highlights. Moderation combines normalized abuse checks and a two-label classifier. A small local classifier can miss abuse or reject benign text.

The snapshot reports model state as loading, ready or fallback. If inference fails, times out or is disabled with AI_MODE=off, the scorer still supplies deterministic text and the local abuse filter remains active. Check the response source to distinguish model, scorebook and refusal. Run the separate model check before presenting the project.

### What would break first at 100,000 fans

Socket buffers, per-process broadcast work and outbound bandwidth are the immediate limits. A 500-byte event to 100,000 fans is about 50 MB per delivery before protocol overhead. Simultaneous reconnects amplify reads. Full leaderboard broadcasts grow with the player count. The single SQLite writer and local inference queue also limit chat and prediction throughput.

For a national-scale deployment, shard WebSocket gateways by match, cache replay windows and immutable score snapshots, use a durable event log and partitioned database, and send top ranks plus each viewer's own position. Bound slow clients and batch push work in separate workers. Monitor commit-to-client p99, event-loop lag, reconnect gaps, queued bytes and model timeouts. The included two-process demonstration deliberately uses one local disk.

## Running two instances and deployment

- With Docker Compose installed, `docker compose up --build` starts local hubs on ports 3000 and 3001 with a Redis instance and persistent shared volumes. Open both ports to compare updates. Stop with `docker compose down` to retain data.
- Alternatively, run two terminals from the same project with `PORT=3000 REDIS_URL=redis://127.0.0.1:6379 npm run dev` and `PORT=3001 REDIS_URL=redis://127.0.0.1:6379 npm run dev`. Both processes need the same SQLite file and Redis channel. An atomic check of the shared clock prevents duplicate ticks.
- For one public instance use a long-running Node 24 or Docker service with a persistent writable volume at `/app/data`, an HTTPS reverse proxy supporting WebSocket upgrades, and a stable APP_ORIGIN. Preserve the Host header. Configure NODE_ENV=production and VAPID_SUBJECT. Use a trusted proxy rate limiter for external traffic. The demo uses the immediate peer address for guest limits.
- SQLite WAL requires a local filesystem. Multi-host deployments need shared transactional storage. Avoid putting this SQLite file on a network share. The simulation retains historical balls, so plan disk monitoring and backups.
- Wicket notifications use Web Push. The bell asks signed-in fans to opt in. A supported browser, a secure origin, permission and access to its push service are required. Voice input and spoken answers use browser APIs. Speech recognition may use a browser vendor's voice service.
- After a successful online load, the service worker caches the application shell and the last scorecard is kept in local storage. Offline mode labels the saved score. Authentication, messaging and predictions require connectivity. Live updates resume on reconnect.
- The responsive layouts and API were checked locally. Cloud hosting, the Docker image, delivery to a physical push endpoint and microphone recognition need verification on their target devices.

## Project map

| Path | Responsibility |
| --- | --- |
| public/ | Six views, shared scorer, client state, accessibility, styles, animations, local art, fonts, manifest and service worker |
| server/index.mjs | HTTP routes, input validation, cookie and bearer handling |
| server/store.mjs | SQLite schema, transactions, rate limits, passwords and sessions |
| server/engine.mjs | Simulator clock, persistence, picking, scoring, summaries and push |
| server/hub.mjs | WebSocket replay, fan-out, heartbeat and Redis |
| server/ai.mjs and server/model.mjs | Fact extraction, moderation, queue, model loading and constrained inference |
| src/match.json and scripts/fixture.mjs | Fictional T20 scorebook and its reproducible generator |
| tests/ | Contract, scoring, replay, concurrency, rendering and load tests |

The artwork is bundled with the client. Inter and DM Sans include their OFL notices in the fonts directory. The Qwen3 0.6B Q4_K_M weights by Qwen and Unsloth are installed through the locked tripilot-model-qwen npm data packages. The package includes Apache-2.0 licensing, a notice and provenance. No model weights or native binaries are embedded in the source archive.

## Source archive

The downloadable ZIP includes a portable Git bundle in the history directory. To work with the original commits, run `git clone history/krikbuzz.bundle ../krikbuzz-git` from the extracted root and then install dependencies in the clone. The unzipped root works on its own. The verification directory contains the clean Linux test output.
