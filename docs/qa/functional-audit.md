# Functional audit

## Scope and reproducibility

Node 24.24.0, local IPv4 loopback, temporary or in-memory SQLite, disposable users and AI disabled. No external notifications or AI calls. The commands below ran from the worktree root. Logs are local in `artifacts/phase-13/functional/`. The cases overlap the main suite and should be counted once. See [final report](final-report.md) for final rerun results and [WebSocket performance](websocket-performance.md) for delivery timing.

| Command | Exit | Observation |
| --- | ---: | --- |
| `./node_modules/.bin/prettier --single-quote --no-semi --print-width 110 --write tests/phase13-functional.test.mjs` | 127 | Worktree had no local binary |
| `node --test tests/phase13-functional.test.mjs` | 1 | Initial sandbox denied loopback binds, five EPERM, one pure unit case passed. See `new.log` |
| Same command with loopback permission | 0 | 6/6 passed in `loopback.log` |
| `../../node_modules/.bin/prettier --single-quote --no-semi --print-width 110 --write tests/phase13-functional.test.mjs` | 0 | Formatted only the new suite using the parent workspace installation |
| Targeted command below with loopback permission | 1 | 41/42 passed. One presentation mismatch in `journey.test.mjs:33`. See `targeted.log` |
| `node artifacts/phase-13/functional/wall-clock.mjs` | 0 | Independent real-time retry confirmation in `wall-clock.log`. The committed test also checks the exact boundary with controlled time |

```sh
env -u TEST_AI -u GEMINI_API_KEY -u GOOGLE_API_KEY -u REDIS_URL -u TEST_REDIS -u DEMO_FANS -u NODE_ENV \
  node --test --test-concurrency=1 tests/phase13-functional.test.mjs tests/http.contract.test.mjs \
  tests/ws.contract.test.mjs tests/journey.test.mjs tests/match.test.mjs tests/real-match.test.mjs \
  tests/predictions.test.mjs tests/moderation.test.mjs
```

## Cricket and lifecycle

- **PASS**. The new three-cycle case starts with delivery 1 and advances the actual engine using forced ticks. Each of 735 deliveries matched independently accumulated runs, wickets, legal overs and CRR from the recorded book. Both innings closed in each cycle. Three results were Australia 181/6, India 179/5, Australia by two runs. Each innings had three highlights from the fallback. Sequence 736 was innings 1, over 1, ball 1 of cycle four, the only delivery in that snapshot. HTTP returned all 736 in order. This verifies cycling independently of the clock.
- **PASS**. A separate Cricsheet replay in `real-match.test.mjs` validated 251 attempts, 240 legal, India 176/7 versus 169/8 and a seven-run margin, with persisted scores, HTTP history and paged WebSocket replay.
- **PASS**. A controlled sequence starts with a wide and a no-ball four for six runs at 0.0, then 3, 2, 1, wicket, dot, six and single. The score reached 19/1 after 1.1 at 16.29. The last wicket fell at 12 after 0.4. The partnership was seven off three legal balls. Strike, new batter, change of bowler, balls faced, boundaries and bowling figures matched explicit expected values. `match.test.mjs` adds byes, leg byes, maiden, non-striker run-out, slots, empty rates, ten wickets, win, loss, tie, chase remaining, target and RRR checks.
- **FAIL against the five-over request**. The default `demo` is the 20-over fixture in `src/match.json` specified by `docs/requirements.md`. The five-over test below exercises the supported injected book only. Changing the default would invalidate the recorded history and evaluator examples. There is no independent free-hit rules engine. Dismissals come from recorded deliveries.

## Predictions and ranking

**PASS** on the API and scoring cases. Each cell is a persisted award verified through HTTP in `phase13-functional.test.mjs`. Three independent fans picked each of five consecutive overs. Values map each predicted bucket to every actual bucket.

| Prediction | Actual 0–5 (0 and 5) | Actual 6–10 (6 and 10) | Actual 11+ (11) | Five awards total |
| --- | ---: | ---: | ---: | ---: |
| 0-5 | 10 | 3 | 0 | 26 |
| 6-10 | 3 | 10 | 3 | 29 |
| 11+ | 0 | 3 | 10 | 16 |

An opening wide and an opening no-ball four each locked the over. The sixth legal ball settled it. A chase of 22 reached 11 with 24 balls left, requiring 2.75, and finished ten runs short of a tie. The signed-in leader's rank was 1. The last WebSocket board matched HTTP, including attempts, exact and close counts. After rollover the new board was empty, old-cycle scores unchanged and a stale write returned 409. `predictions.test.mjs` also produced one accepted pick and eleven conflicts from concurrent requests across two hubs, verified a single settlement and confirmed void treatment for incomplete or unplayed overs. The initial `journey.test.mjs` run passed the role, event, user rank and demo-label checks but the personal strip used a space before the bold rank tag where the exact markup assertion expected none. See [final report](final-report.md) for the regression outcome.

## Contracts and authentication

**PASS**. `http.contract.test.mjs` covered exact health JSON, listing `demo`, signup, login, bearer checks, ball cursor boundaries and empty results, picks, leaderboard, chat, guest Ask and admin simulation. Unsupported match IDs, invalid types, missing fields, stale cycles, malformed JSON, media types, oversized requests and invalid buckets were rejected. `ws.contract.test.mjs` exercised origin handling and invalid upgrades.

Separate bearer sessions resolve to the same fan, including when signup requests admin. Logout revoked one session and preserved the other. A fan received 403 on simulation. Changing the disposable user's stored role to admin permitted the next sequence. Expiring the session then produced 401. The user payload contained only name, email, id and role. The unauthenticated match snapshot contained neither the disposable account's credentials, tokens or email nor password or salt fields. These checks cover the exercised responses only.

## Chat and moderation

**PASS** on sending, ordering, quota and likes. The observer saw exactly the accepted message IDs in order. Timestamps, sender IDs, sequence number, Hindi, emoji, a 240-code-unit message, rejection at 241, whitespace rejection and account-specific like visibility after fetching a new snapshot all matched. A second session could remove the same user's heart. The quota followed the account across both sessions, with another user still able to post. With controlled time the sixth request and a retry at 9,999 ms returned 429, then a retry at 10,000 ms succeeded. On wall time, five posts returned 200 by 11 ms, the sixth returned 429 at 12 ms and a retry returned 200 at 10,050 ms. The server sent no Retry-After header.

**PASS for the tested fallback sets**. Across the three local moderation suites, 59 labelled blocked and 56 labelled allowed cases matched, with zero false positives or negatives. The HTTP checks verified rejected messages returned 422 and stayed out of storage and broadcasts. See [AI grounding](ai-grounding.md) for provider-specific evidence. These figures describe the supplied fixtures and deterministic fallback only.

**PARTIAL**. An 81-message fixture returned the newest 80 in order while all 81 remained in storage. No older-page cursor or exact retry countdown exists. Unique message IDs let the browser deduplicate the socket echo and POST result. The API does not promise idempotent repeated POSTs. See [visual audit](visual-audit.md) for actual browser interactions.
