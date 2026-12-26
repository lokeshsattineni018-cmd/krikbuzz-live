# Krikbuzz Live: Requirements Checklist

Derived from `docs/problem.md`. If this file conflicts with problem.md, problem.md wins.
Status key: [ ] not done, [~] partly done, [x] done and tested. Update this file as work lands.

## Decisions (change only with a note in docs/decisions.md)
- Demo match: 20 overs per innings, two innings, loops forever with the same `matchId` `demo`.
- Database: keep whatever the repo already uses; do not migrate.
- `seq` is per match, starts at 1, and keeps increasing across demo loops (never resets).
- Each loop has an internal `cycleId`. Predictions and the leaderboard are scoped to the cycle, so old loops never clash with new ones.

## Contract (automated tests will hit these exactly)
| ID | Requirement | Test |
|---|---|---|
| [x] C1 | `GET /api/health` -> `{"status":"ok"}` | 200 and exact JSON |
| [x] C2 | `POST /api/auth/signup {email,password,name}` -> `{token,user}` | valid, duplicate, invalid input |
| [x] C3 | `POST /api/auth/login {email,password}` -> `{token,user}` | valid and invalid credentials |
| [x] C4 | Bearer token auth on protected routes | valid, missing, invalid token |
| [x] C5 | `GET /api/matches` includes `demo` | demo present |
| [x] C6 | `GET /api/matches/:id/balls?since=<seq>` -> `{balls:[...]}` ascending, only seq > since | various `since`, empty result |
| [x] C7 | WebSocket `/ws?matchId=<id>&since=<seq>` | replay then live |
| [x] C8 | Each ball message: `"type":"ball"`, integer increasing `"seq"` | validate every message |
| [x] C9 | `POST /api/matches/:id/predictions {innings,over,bucket}` | valid, duplicate, late, invalid |
| [x] C10 | Buckets exactly `0-5`, `6-10`, `11+` | accept 3, reject others |
| [x] C11 | `GET /api/matches/:id/leaderboard` | matches independent scoring |
| [x] C12 | `POST /api/matches/:id/chat {text}` | ok, abuse, rate limit |
| [x] C13 | `POST /api/matches/:id/ask {question}` -> `{answer}` | correct answer, refusal |
| [x] C14 | `POST /api/matches/:id/simulate` admin only | admin ok, fan 403, anonymous 401 |

## Platform
| ID | Requirement | Test |
|---|---|---|
| [~] A1 | Mobile-first client: scoreboard, ball feed, predictions, leaderboard, chat, Ask | all six work on phone and desktop |
| [x] A4 | Ball simulator built by us | valid cricket state over many balls |
| [x] A5 | `demo` match starts automatically and runs forever | no user action needed |
| [x] A6 | At least one ball every 3 seconds (target about 2.5s) | measure gaps, none over 3s |
| [x] A7 | Demo loops after finishing, history kept, seq continues | several loops plus a server restart |
| [x] A8 | Persist users, balls, predictions, chat | restart, data remains |
| [x] A9 | LLM used for commentary, Q&A, moderation | real calls, timeouts, failure handling |

## M1 Auth and roles (10)
| ID | Requirement | Test |
|---|---|---|
| [x] M1.1 | Passwords hashed, never returned | no plaintext in DB or responses |
| [x] M1.2 | Opaque tokens hashed at rest and expiring | expired and tampered tokens rejected |
| [x] M1.3 | Roles `fan` and `admin` enforced on the server | cannot self-assign admin at signup |
| [x] M1.4 | Admin created through server configuration | admin can call simulate |

## M2 Live feed and data model (12)
| ID | Requirement | Test |
|---|---|---|
| [x] M2.1 | Every delivery stored with unique increasing per-match seq | no gaps or duplicates |
| [x] M2.2 | Runs correct, including extras | singles, fours, sixes, wides, no-balls |
| [x] M2.3 | Wickets correct | wicket and non-wicket balls, innings end |
| [x] M2.4 | Overs count legal balls only | wide/no-ball do not advance the over |
| [x] M2.5 | Run rate = runs x 6 / legal balls, zero-ball safe | 36 from 24 = 9.00 |
| [x] M2.6 | Ball and scoreboard saved atomically before broadcast | compare to independent calculation |
| [x] M2.7 | Replay returns every ball after a given seq | compare with full history |

## M3 Realtime (20)
| ID | Requirement | Test |
|---|---|---|
| [~] M3.1 | Fan-out to every client of a match, isolated per match | clients on two matches |
| [~] M3.2 | Every ball reaches every client in under 1 second | 31 ms maximum locally, public WSS pending |
| [ ] M3.3 | 50 simultaneous clients on the deployed link | load script against live URL |
| [x] M3.4 | Client remembers last seq and reconnects with `since` | disconnect at 50, expect since=50 |
| [x] M3.5 | Missed balls all delivered | compare with DB |
| [x] M3.6 | Missed balls arrive in order before live ones | balls generated during replay |
| [x] M3.7 | No gaps or duplicates after reconnect | repeated disconnects |
| [~] M3.8 | Scoreboard updates immediately; animation never delays data | measure UI latency |

Acceptance targets: 50 clients, max latency under 1000 ms, 0 missing, 0 duplicate, 0 out of order, 100% recovery.

## M4 Predictions and leaderboard (15)
| ID | Requirement | Test |
|---|---|---|
| [x] M4.1 | Predict the runs bucket for the next over | next over ok, current or past rejected |
| [x] M4.2 | Totals map to buckets correctly | 0, 5, 6, 10, 11 |
| [x] M4.3 | Locks when the over starts (first delivery, including wides and no-balls) | before, during, after |
| [x] M4.4 | One prediction per fan per over (unique constraint) | simultaneous duplicate requests |
| [x] M4.5 | Scored after the over completes, never twice | settlement runs once |
| [x] M4.6 | 10 points for the right bucket | all three buckets |
| [x] M4.7 | 3 points for the adjacent bucket, 0 otherwise | scoring matrix |
| [x] M4.8 | Live leaderboard updates for connected clients | no refresh needed |

Scoring matrix (predicted rows, actual columns): 0-5: 10/3/0, 6-10: 3/10/3, 11+: 0/3/10.
Extras count toward over runs. An over cut short by innings end voids its predictions.

## M5 Fan chat (10)
| ID | Requirement | Test |
|---|---|---|
| [x] M5.1 | Realtime chat per match | two clients |
| [~] M5.2 | Isolation between matches | other match gets nothing |
| [x] M5.3 | 5 messages per 10 seconds per user per match | 6th rejected with 429, recovers |
| [x] M5.4 | AI moderation blocks abuse before storing or broadcasting | abusive, harmless, ambiguous |
| [x] M5.5 | Abuse returns HTTP 422 | assert status |
| [x] M5.6 | Approved messages persisted | restart |

## M6 AI (18)
| ID | Requirement | Test |
|---|---|---|
| [x] M6.1 | One commentary line per ball | one per seq after processing |
| [x] M6.2 | Generated from that ball's data only | no invented facts |
| [x] M6.3 | Never blocks the live feed | slow LLM, latency still under 1s |
| [x] M6.4 | Ask answers from stored data | known-answer questions |
| [x] M6.5 | Handles "who is the top scorer?" including ties | known scorecard |
| [x] M6.6 | Never invents numbers; backend computes, LLM only phrases | misleading prompts |
| [x] M6.7 | Refuses what data cannot answer | future, unknown, out of scope |
| [~] M6.8 | Output validated against facts; failures retried without duplicates | provider failure |

## M7 Product quality and engineering (15)
| ID | Requirement | Test |
|---|---|---|
| [~] M7.1 | Responsive mobile UI | phone, tablet, desktop |
| [~] M7.2 | Loading states | throttled network |
| [~] M7.3 | Empty states | empty chat, leaderboard, feed |
| [~] M7.4 | Error states | failed requests, offline |
| [~] M7.5 | Keyboard use | complete every action by keyboard |
| [~] M7.6 | Screen-reader basics | labels, live regions, automated checks |
| [x] E1 | Contract tests for every endpoint and the WebSocket | run suite |
| [x] E2 | Unit tests: scoring, legal balls, buckets, locking, seq, moderation, AI validation | run suite |
| [x] E3 | Docs: install, env vars, architecture, API, tests, deploy | follow from a clean machine |
| [x] E4 | Meaningful small commits | review history |

## Good to have
| ID | Requirement | Test |
|---|---|---|
| [x] G1 | Hub across 2 instances with Redis pub/sub, one active simulator | 25 clients per instance, all get the same ordered balls |
| [x] G2 | AI innings summary with exactly 3 highlights at innings end | facts match stored data |

## Bonus (+30)
| ID | Requirement | Order |
|---|---|---|
| [~] B2 | PWA with offline scorecard | first |
| [~] B1 | Push notification for wickets | second |
| [~] B3 | Voice Ask the match | third |

Must work on the live HTTPS link.

## Assumptions to document
- T20 structure with 20 overs per innings.
- Over numbers are one-based in the prediction API.
- `GET /api/matches` returns `{matches:[...]}`; the leaderboard returns `{leaderboard:[...]}`.
- Public: match view, balls, WebSocket, leaderboard, Ask. Authenticated: predictions and chat writes.
- Duplicate or locked prediction returns 409; invalid fields return 400; chat rate limit returns 429.
- Public signup always creates a fan.
- LLM down: live feed continues with scorebook lines, Ask uses verified facts or refuses, local filters moderate chat. See [decisions](decisions.md).

## Walkthrough answers to prepare
1. Reconnect: stored seq, `since`, replay from the committed log until caught up, then switch to live delivery and de-duplicate.
2. No invented stats: backend computes every number, the LLM only interprets and phrases, outputs are validated, unsupported questions are refused.
3. At 100,000 fans: connection count per node, fan-out bandwidth, slow clients, Redis throughput, and database reads on reconnect storms. Back it with measurements.

## Rule for UI work
Visual polish never delays the score. Anything not listed here comes after every mandatory item above passes.

## Verification in this checkout

This Node 24 project uses the checklist and statement supplied with the sibling Krikbuzz-Live-Codex project. Results from that different implementation are excluded. Unless a row explicitly calls for deployment, checks here are local. Paired streams exercise HTTP and WebSocket framing without TCP. The release needs HTTPS and WSS measurements.

1. [x] C7–C8. Originless clients and configured origins, bad cursors and matches, complete score fields on historical and live deliveries. See tests/ws.contract.test.mjs.
2. [x] C1–C14 and E1. The CI contract command checks each required path, JSON errors, role boundaries, bad types and body limits. Missing since starts at zero. Repeated or malformed cursors return 400 and future HTTP cursors return an empty array.
3. [x] A5, A7, A8, M1.4 and C11. A disposable database exercises seeding, signup, chat, settlement, personal rank, production filtering and automatic ticks across restart.
4. [x] Local realtime verification. The [five-minute Docker test](load-test-results.md) delivered 5,950/5,950 messages. Live p50/p95/p99/max were 5/7/8/31 ms. All ten clients resumed with 20/20 replays and zero integrity errors. The longest ball interval was 2,578 ms. The live results section is ready for M3.3. Public WSS remains unmeasured.
5. [x] Local [AI results](ai-results.md). Real CPU Qwen, 30 validated lines, 30 Ask cases, tie and simulated provider failures passed. M6.8 remains partial for automatic retry of every failed generation. Hosted inference is unverified.
6. [x] M5.3–M5.6. [Moderation results](moderation-results.md) cover 49 labels, 422, no rejected storage or broadcast, and rate-limit recovery.
7. [x] M4. Partial innings, winning extras, unplayed overs, exact sixth-ball finish, stale cycles and 12 simultaneous submissions across two hubs passed. See [settlement rules](decisions.md).
8. [x] E1–E4. CI includes a separate contract run and registry audit. Reviewed the original 11 commits and new commits without rewriting history. [High tar finding resolved](dependency-audit.md). The operator reran the registry audit and saw zero vulnerabilities. Hosted CI execution remains unverified.
9. [~] [Vercel deployment guide](deployment.md), compose configuration, site generator, relay and post-deploy script prepared. Local smoke, worker simulations, relay tests and cached container recreation passed. Full model image, public WSS, offline relaunch, voice and real push remain unverified.
10. [x] [Updated project report](Krikbuzz-Live-Project-Report.pdf) with measured local results and live placeholders. A separate [recorded final](../tests/fixtures/README.md) verifies all 251 deliveries, 240 legal balls, 176/7 and 169/8 through the scorer, HTTP and WebSocket replay. The public demo is unchanged.

### Verification after the dependency update on 25 December 2026

[x] Revision b617b8e selects tar 8.2.1 only under cmake-js. The Mac terminal confirmed a clean install, zero npm audit findings, successful header extraction, real local Qwen inference and a successful build. The deprecation warning for @tinyhttp/content-disposition remains separate.

| Environment | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Mac, npm test over local TCP | 73 | 0 | 1 Redis |
| Clean offline install, TEST_AI=local, paired streams | 73 | 0 | 1 Redis |
| Separate contract suite, paired streams | 5 | 0 | 0 |

These suites overlap. The default Mac Ask and moderation regression sets used deterministic rules. The dedicated local Qwen check and the model-enabled suite verified inference. Gemini error responses were simulated. The skipped Redis scenario passed in the later two-test Redis run. Hosted CI, live WSS, browser and device checks remain open.

### Docker follow-up to items 4 and 9 on revision becc6ff

[x] G1. Docker Engine 29.10.2 ran the two cached application containers and Redis 7.4.12. Both Redis tests passed with zero skips. One covered cross-hub chat, predictions and sequenced balls. The other compared storage with replay for 25 clients per hub across two switches per client.

[x] The cached Docker test measured 50 clients for 300.011 seconds over local TCP. The two container hubs shared a SQLite volume. Both resumed after recreation, the sequence advanced and the script cleaned up its disposable volumes. This verifies local persistence.

[~] The full image build on 86a91e8 lost its npm connection before startup. The [cached build](deployment.md#docker-build-recovery) succeeded with 24 JavaScript packages and AI off. The full production image and public WSS still need verification.

### vercel-free branch, 26 December 2026

- [x] The root Vercel function serves the shared HTTP handlers and WebSocket protocol. The public UI matches 3b4f117 byte for byte. This release uses the [GitHub and Neon instructions](vercel-free.md).
- [x] Time-based delivery history, persisted manual ticks, administrator seed, session and subscription state, simultaneous pick rejection, cross-instance chat, moderation quotas, leaderboard settlement and optional Gemini commentary batch tested locally.
- [x] Node 24.24.0 full suite 80/80, contracts 11/11, recorded replay 1/1, real local Qwen, Docker context checks 2/2 and build passed. Counts overlap. Both dependency audits found zero vulnerabilities. A local Redis server and PGlite over TCP exercised the database driver and rollback. Native PostgreSQL initialization was blocked by shared-memory permissions. CI includes PostgreSQL 17. The Docker Engine was unavailable on this rerun.
- [x] Fresh and repeated local @vercel/node builds packaged the Node 24 function. The packaged entry returned health and demo data, replayed two balls and delivered a live tick. The portable install also passed the local post-deploy smoke test.
- [~] Local five-minute tests and limitations appear in [load results](load-test-results.md). Verify the live service and record strict and Hobby renewal results separately.
- [ ] Hosted CI, Vercel routing, Neon persistence and quotas, domain assignment, real Gemini responses and HTTPS device checks remain unverified. No production change was made.

### Public release review • 26 December 2026

- [x] Local C1–C14 release probe and strict <3,000 ms threshold. Paired streams passed tests/live-check.test.mjs and tests/load.test.mjs including the redirect guard and three personal ranks.
- [~] Public HTTP and WSS. The supplied generated address opened Vercel login. The previous domain rendered a 404 page for health. Terminal probes stopped at DNS. Neither host passed anonymous access.
- [x] Local M6 extended gate. See docs/ai-results.md for 100 CPU commentary lines and 40 pinned Ask cases. Public provider checks remain unrun.
- [x] M5 local 49+30 label tests, quotas, storage and live subscribers. See docs/moderation-results.md for the four initial misses. No hosted run.
- [ ] A1, M7 and B1–B3 live acceptance awaits docs/manual-checks.md on real devices.
- [x] Base CI and registry evidence for 287e896 linked in docs/dependency-audit.md. New local commits still require CI.
- [x] E3 walkthrough rehearsal, scale calculations and public failure record prepared in docs/walkthrough.md and docs/release-checks.md. Local clock test and 125-second observation are in docs/load-test-results.md.
