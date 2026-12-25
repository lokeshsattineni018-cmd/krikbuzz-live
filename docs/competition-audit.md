# Krikbuzz Live technical audit

**25 December 2026 · MacBook Air M4 · Node 24.24.0 · SQLite 3.55.0**

**Decision**  Ready for a local walkthrough after restarting the edited server. Hold the public competition submission until the new build passes the network, Docker, Redis, deployment and device checks below.

## Scope and estimate

The extracted Krikbuzz-Gemini.zip matched the seven commits in the original bundle through `02d0db7`. The working folder had ten differences, including the newer intent parser and tests. The reviewed history preserves those changes in `5e46e53` before the review fixes. The original repo was supplied as a bundle. The local folder had no active Git checkout. The supplied T20 fixture, API paths, helmet art and storage stack stay in place.

My engineering estimate is **80/100 at intake and 87/100 after this pass**. These are judgment calls based on the supplied rubric. No official test suite, competitor results or subweights for the 30 bonus marks were supplied. No ranking is implied.

| Area | Intake | Reviewed | Evidence and remaining gap |
| --- | ---: | ---: | --- |
| M1 Authentication and roles | 9/10 | 9/10 | Salted scrypt, hashed session tokens, cookie and bearer auth, server role checks and logout. Tests cover fan signup, role rejection, admin simulation, revocation and persistence. Production proxy and cookie behavior still need HTTPS checks. |
| M2 Live feed | 11/12 | 11/12 | Stored records balanced against the scorebook. The fixture loops 245 deliveries over two 20-over innings. Wides, no-balls, maidens, strike, falls and results have tests. Cadence needs a long-running deployment check. |
| M3 Realtime | 15/20 | 18/20 | 250/250 local socket observations, replay across a page boundary, a separate cycle-reset test and SQLite recovery. Long-distance TLS, Redis and sustained reconnect load remain open. |
| M4 Predictions | 14/15 | 14/15 | Transactional next-over validation, unique fan pick, lock on first ball including a wide, exact/adjacent/missed scoring and live ranks. Still need concurrency evidence through the deployed proxy. |
| M5 Chat | 8/10 | 8/10 | Realtime messages, five attempts per ten seconds, 429 and 422 paths. Local Qwen moderation ran. Filter-only degradation and multilingual abuse need a larger labeled test set. |
| M6 AI | 12/18 | 15/18 | Fresh Gemini answer, real Qwen inference, validated choices, persistent rolling budgets and fallback. More unsupported-language and ambiguity cases remain. Commentary is constrained wording selected from precomputed factual alternatives. |
| M7 Engineering and product | 11/15 | 12/15 | Six responsive pages, reduced motion, keyboard interaction, clean install, release packaging, snapshot restore and CI configuration. Full accessibility testing, real Docker execution and public uptime remain open. |
| **Total** | **80/100** | **87/100** | **Bonus marks excluded.** |

### Bonus features

| Feature | Evidence | Remaining proof |
| --- | --- | --- |
| Multi-instance Redis | Pub/sub implementation and integration test exist. Two hubs using the same SQLite file recovered five ordered balls with Redis disabled. | Run the Redis-enabled suite and compare both deployed hubs. Secondary events can lag if pub/sub is interrupted. |
| Innings summaries | Real Qwen summary with three highlights. Eleven stored summaries had three highlights each. | Check timing and presentation during a deployed innings change. |
| Wicket notifications | Subscription validation and simulated worker notification and click passed. | Verify real subscription, delivery, tap and unsubscribe on HTTPS. |
| Offline scorecard | Worker test loaded the cached scorecard shell and assets, bypassing API reads and writes. UI saves score data without the session. | Install on a phone, force offline, reload and reconnect. |
| Voice Ask | Recognition control, typed fallback and spoken answers exist. The microphone toggle can now stop recording and exposes its state. | Verify permission denial, actual speech capture, transcription and playback on supported hardware. |

## What was measured

1. A read-only check of 1,414 persisted balls found contiguous sequences, matching scores, overs, wickets and run rates, and nonempty commentary. The fixture generator reproduced the source JSON byte for byte. Four historical gaps were longer than three seconds at sequences 473, 595, 871 and 908. The longest was 122.881 seconds. Server downtime, host sleep and execution stalls cannot be distinguished from these timestamps alone. The simulator resumes its next delivery when the process starts.
2. A browser check on the existing local server opened 50 real WebSockets. Sequences 1260–1264 reached all 50 clients, with 1 ms minimum, 4 ms p99 and 4 ms maximum from the server timestamp to JavaScript receipt. The largest interval was 2,509 ms. After a disconnect, one socket resumed two missed events and another requested a backlog over 128 rows. Both arrived in order through live sequence 1267. This sampled one browser on the server host. It measures receipt, excluding paint and public network conditions.
3. A fresh over-total request timed out at Gemini. The app still returned the correct 11 runs from four legal balls. After cooldown a live Ask request added a new validated Gemini cache entry matching the page exactly, J. Ward with 21 off 18 at 7.1 overs. Recalculation from the fixture agreed. The app's daily attempt counter rose from 9 to 12 during browser testing. No credential was printed. The caps are app policy and do not describe Google's actual allowance.
4. The browser used the already running localhost process. The updated static files were reloaded. Server changes were exercised separately in the clean release. Repeat the socket and provider checks after restarting on the reviewed code.
5. Browser QA covered all routes at 390 and 1440 CSS pixels and a further 320-pixel pass. No horizontal document overflow, blank screen or console error was observed. At 901 and 1280 pixels the seven-chip row stayed on one line after a wide. Replay opened and closed with Escape. A selected 6–10 choice retained focus as the score advanced. Browser testing used the in-app browser because standalone Chromium could not launch in this runner. Device emulation does not establish physical microphone or push support.

| Test | Result |
| --- | --- |
| Unmodified ZIP, 34 tests | 24 passed, nine socket binds denied, one Redis test skipped. The same non-Redis tests passed 33/33 on paired streams. |
| Newer workspace before edits, 36 tests | 26 passed, nine socket binds denied, one Redis test skipped. The same non-Redis tests passed 35/35 on paired streams. |
| Reviewed code, standard npm test | 35 passed, 13 failed at loopback listen with EPERM, one Redis test skipped. These failures occurred before the HTTP assertions. |
| Reviewed code, TEST_AI=local npm run test:memory | 48 passed, zero failed, one Redis test skipped. The test preload substitutes in-process duplex streams for TCP. This exercises Node HTTP, WebSocket framing, API handlers, SQLite and assertions. No latency claim comes from this run. |
| Clean npm ci from cached packages, build and npm run test:ai | Passed. Qwen ran via the automatic CPU retry after Metal context creation failed. The provider outage in this test is simulated. |
| Docker | Compose configuration parsed with both default and disposable settings. Docker Desktop failed to start and the daemon socket was absent. Image build, container execution and restart checks remain unverified. |
| Redis | The runner denied the loopback bind for a disposable Redis. Historical logs are excluded from the current pass count. |
| GitHub Actions | Added a Node 24, Redis, Qwen, build and container workflow. YAML was parsed locally. No hosted run or remote push was made. |

## Review changes and risks

- **Grounding.** A question about an absent batter previously returned the entire team's totals. Unsupported player and team queries now have explicit regression cases. Bowling wickets come from the opposing innings. The opening partnership after the last dismissal is 48 off 24, including when the input is the raw fixture without a computed legal flag. Ask rejects invalid, future and stale cursors. Some unfamiliar phrasings may still be refused or misclassified.
- **Realtime.** The complete HTTP history response retains its JSON shape and fixed upper sequence. Large reads now yield between pages of 128 rows. The server closes timers and workers on a failed listen. Replay and prediction transactions retain their existing contracts.
- **Access controls.** Explicit malformed Authorization headers cannot borrow a browser session. A configured public origin pins scheme and host for browser writes and socket upgrades. Guest IP handling accepts a single valid X-Real-IP only from a configured immediate peer. The proxy must overwrite that header. Subscription writes have a per-user limit. This defensive review did not include penetration testing.
- **Presentation.** The six ball now follows the trail for 0.86 seconds with a 1.06 second fade. Score rendering precedes motion. Bunched updates skip animation. Draft and personal prediction state are cleared on logout. Existing artwork and colors are unchanged.
- **Operations.** Verified an online SQLite backup and restoration using disposable data, including the saved cursor, account session, push key and pending prediction. The copy resumed independently. Backups on the same disk still need private off-host storage. The dependency install reported a deprecation for @tinyhttp/content-disposition through ipull and node-llama-cpp. Recheck upstream before release. A current registry vulnerability scan was not completed.

## Release order

### 1. Run the new server on the Mac

Stop the earlier dev process with Control-C in its terminal. Do not run two simulators against the same file without intending to share state. Use Homebrew Node 24 on this Mac. These commands assume the existing project directory. If working from the new ZIP, substitute its extracted folder in each cd command.

```sh
cd ~/Downloads/krikbuzz
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
node -v
npm run build
npm run test:ai
npm run ai:status
npm run dev
```

Open http://localhost:3000. In a second terminal run the following commands.

```sh
cd ~/Downloads/krikbuzz
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
npm run test:load -- http://localhost:3000
npm run backup
```

Keep the new snapshot private. If you need to recover, stop both writers, place a verified copy in a fresh empty directory, set DB_PATH to that new file and restart one instance. Verify its sequence and sign-in before directing traffic to it. Keep the old database and WAL together until recovery has been checked.

### 2. Verify Redis and Docker

Use a separate terminal for this dedicated local Redis process. If the port is already in use, choose another free port for both commands.

```sh
redis-server --bind 127.0.0.1 --port 16593 --save '' --appendonly no
```

In a new terminal run the following commands. Start Docker Desktop and wait until docker info succeeds before running the last command.

```sh
cd ~/Downloads/krikbuzz
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
TEST_REDIS=redis://127.0.0.1:16593 TEST_AI=local npm test
docker compose config --quiet
docker info
npm run test:docker
```

Expect all 49 tests with no skips. Stop the disposable Redis with Control-C afterwards. The Docker test creates a unique project, builds and starts both gateways with cloud AI disabled, runs the 50-client test, recreates containers, verifies sequence continuity and removes its own test volumes. The normal Compose stack has different volumes.

### 3. Publish only after staging passes

Use one always-on host with a local persistent disk. Both hubs must share the same physical SQLite file. Keep Redis private and terminate HTTPS at the proxy. Supply secrets via private environment settings. Set NODE_ENV to production, APP_ORIGIN to the exact HTTPS origin and VAPID_SUBJECT to a monitored contact. Set DEMO_FANS to 0 for real traffic. Keep DB_PATH inside the persistent mount. Compose mounts /app/data and /app/models and binds its public-facing ports only to loopback.

Preserve Host, replace X-Real-IP and X-Forwarded-Proto at the trusted proxy, and forward WebSocket Upgrade and Connection headers. Leave TRUSTED_PROXY_IP empty until the proxy's actual immediate socket address is known. Configure external rate limits, disk alerts, an alert for a stalled sequence, and periodic private backup copies. A successful health endpoint alone cannot prove live cadence. See [SQLite WAL](https://sqlite.org/wal.html) and [NGINX WebSocket proxying](https://nginx.org/en/docs/http/websocket.html).

Run the following against the actual staging origin you control with synchronized server and client clocks.

```sh
npm run test:load -- https://your-staging-host.example
```

Repeat across multiple complete matches and network changes. Record failures, p99, maximum, cadence, CPU, memory and reconnect ordering. The script rejects any sequence discontinuity, missing event, inconsistent score, delay at or above one second or measured gap above three seconds.

### 4. Verify a phone and rehearse

- Sign in on HTTPS. Enable wicket alerts, background the app, receive and tap a real wicket, then opt out. Confirm later wickets no longer alert.
- Install the app, load the scorecard, disable connectivity, reopen the scorecard and verify the saved-score label. Reconnect after several deliveries. Compare the latest score to the server and check that each missing sequence appears once.
- Test microphone denial, typed fallback, an English India voice question, stop, playback and keyboard-only navigation. Check a screen reader and reduced motion.
- Before judging, test common unsupported questions and misleading player or team names. Record refusal accuracy separately from factual accuracy. Include regional language variants and review moderation false positives.

### 5. Preserve Git history

The original bundle remains unchanged. In the extracted handoff run these commands from the folder containing package.json. Choose a new destination if the sibling directory already exists.

```sh
git clone history/krikbuzz-reviewed.bundle ../krikbuzz-reviewed
cd ../krikbuzz-reviewed
git log --oneline -10
git remote rename origin archive
git status --short
npm ci
```

The clone has no live credentials or user data. Add the intended private GitHub remote after verifying the repository and branch policy. Push a new review branch and inspect Actions before merging. Do not commit .env, backups, model files or data.

## Four walkthrough answers

**How does reconnect work?** Each committed delivery gets a strictly increasing sequence across match loops. The client remembers the last one it applied. The hub skips live broadcast to that socket while replaying later records in ascending order, up to 128 per page. It switches to live in the same event-loop turn as the final read. The client drops duplicates and reconnects on gaps. A 350 ms SQLite check helps recover missed pub/sub signals. Chat and ranks refresh separately.

**How are statistics grounded?** The scorebook is recomputed at the requested sequence. The model selects a supported calculation or verified phrasing. The server validates the selected value, computes the figures itself and refuses unsupported inputs. A classifier can still choose the wrong intent, which is why the refusal tests and visible scorecard cursor matter. Score delivery never waits on inference.

**What breaks first at 100,000 fans?** Expect per-process socket buffers, broadcast CPU, outbound bandwidth and simultaneous replay reads to constrain the system. At an assumed 500 bytes per event, one ball requires about 50 MB before protocol overhead. Full ranking broadcasts, the single SQLite writer and the local moderation queue add pressure. This is a capacity estimate.

**How would it scale?** Keep one ordered writer per match, a durable partitioned event log and stateless WebSocket gateways. Cache recent replay pages and immutable snapshots. Move picks, sessions and chat to shared transactional storage for multiple hosts. Send rank deltas and a personal position, isolate model and push work in bounded workers, and measure delivery percentiles, queue depths and replay gaps.
