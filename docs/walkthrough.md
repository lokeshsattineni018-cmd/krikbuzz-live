# Competition walkthrough

## 1. How a fan catches up

Imagine the phone displayed ball 230 before the train entered a tunnel. On return it opens `/ws?matchId=demo&since=230`. If the room has reached 233, the first three ball events are 231, 232 and 233. A duplicate sequence is ignored. A gap causes another connection from the last contiguous event. The browser keeps the most recent scorecard locally. Reconnect delay starts at 400 ms and doubles to a 6.5-second cap plus up to 180 ms of jitter.

The hub sets a replay flag and reads up to 128 deliveries at a time. It yields between full pages. Broadcast skips a socket while that flag is set. A ball committed during the read appears on a later page. The last short read and the switch to live happen synchronously. Per-socket cursors suppress duplicate publishes. A second snapshot refreshes chat, predictions and rankings. The sequence stays monotonic across match loops.

On the direct Node server, SQLite holds committed balls. Redis signals help other hubs catch up and a 350 ms check repairs missed notifications. On this Vercel branch a PostgreSQL snapshot holds a fixture and timestamped segments. They reconstruct each seq, including time with no readers. A forced tick starts another segment. Changes to precomputed commentary can change replay wording.

**Proof to show.** [Local 50-client run](load-test-results.md) covered 6,000 receipts, 30 replayed balls and 10 successful resumptions. A separate recorded final checked all 251 deliveries. On the public link, first show health JSON and a 101 upgrade. If either fails, identify the local demonstration explicitly.

<div style="break-after: page"></div>

## 2. How the scorebook controls AI answers

The phone sends its displayed seq and cycle. The server rejects a stale cycle or future delivery, then calculates the scorecard using only the permitted prefix. At demo position 230 the score is 156/4 after 17.3. The decimal notation means 105 legal balls, so 15 remain. A target of 182 leaves 26 runs. Required rate is 26 × 6 ÷ 15 = 10.40. Current rate is 156 × 6 ÷ 105 = 8.91.

Common questions map to a known calculation. An eligible model can choose an operation or permitted wording. The server validates the selected value before using or caching it. The model has no general query tool. Unsupported facts, future outcomes and instruction overrides get a refusal. Classification still risks selecting the wrong valid operation.

The scorer supplies a line at publication. The direct host can add Qwen wording asynchronously by sequence. The Vercel adapter can reuse a validated Gemini batch. It has no local model and defaults to rule-based moderation. The [40-case Ask set](ai-results.md) checks the answer subject and every numeric token. All 20 supported cases and 20 refusals passed locally. The tests simulated provider failures. No new live Gemini response is available.

<div style="break-after: page"></div>

## 3. Where 100,000 fans put pressure on the system

At an assumed 500 bytes per ball, 100,000 sockets require 50 MB per update. At a 2.5-second cadence that is 20 MB/s or 160 Mbit/s on average. Sending it within one second requires 400 Mbit/s before TLS, framing, chat and rankings. At just 32 KiB of resident state per socket the total is about 3.05 GiB. These are estimates. A reconnect storm 128 balls behind creates 12.8 million logical deliveries.

Expect bandwidth, socket memory, queued writes and event-loop time to compete first. The current hub pings every 20 seconds, slows replay above 256 KiB queued and closes a lagging writer above 1 MiB with 1013. A single SQLite writer and local disk limit cross-host operation. The Vercel adapter serializes writes on one room and copies a growing state snapshot. A popular chat can overwhelm that path before delivery bandwidth saturates.

Use one ordered partition per match, durable events, stateless fan-out gateways and cached replay pages. Move fan writes to independently indexed tables. Send ranking deltas and personal rank. Isolate model workers and push queues, add jitter, and measure queue sizes, lag, memory, p99, max and recovery as load grows.

[Phase 3](load-test-results.md) measured only 50 local clients. The current paired run peaked at 350 ms. A prior local PGlite run peaked at 9,347 ms and a repeat at 351 ms. That outlier remains a risk. Public capacity and a 100,000-fan run are unmeasured.

<div style="break-after: page"></div>

## 4. Five-minute demo

The intended site is [the production alias](https://krikbuzz-live-ten-sandy.vercel.app), currently blocked by its API check. Use the exact local links below for rehearsal. Run `AI_MODE=off DB_PATH=data/judge.sqlite npm start` from a clean install. Keep a guest window and a fan window. Use a fresh fan in each rehearsal, such as `krikbuzz.judge.20261226@example.org`, and a private disposable password. Avoid reusing an old account's pick.

| Time | Action | What to show |
|---|---|---|
| 0:00–0:35 | Open [health](http://localhost:3000/api/health), [matches](http://localhost:3000/api/matches) and [Live](http://localhost:3000/live) in both windows. | Exact ok JSON, demo seq and live score. |
| 0:35–1:15 | Disconnect a viewer for ten seconds, restore it and inspect frames on ws://localhost:3000/ws?matchId=demo&since=230 using the actual stored cursor. | Consecutive ball sequences before new events. |
| 1:15–2:05 | Sign up and [predict](http://localhost:3000/predict) twice for the same next over. | One pick, locked control or 409. Wait for a new cycle if the innings has no next over. |
| 2:05–2:50 | Send “What a finish!” to [chat](http://localhost:3000/chat) and open [rank](http://localhost:3000/leaderboard). | Guest sees chat. After settlement the fan sees a personal rank. Use test logs for 422 and 429. |
| 2:50–4:00 | [Ask](http://localhost:3000/ask) for top scorer, current rate and weather. Compare to [scorecard](http://localhost:3000/scorecard). | Match names and figures at that seq, then a number-free refusal. |
| 4:00–5:00 | Show saved load results, the recorded final and moderation evidence. | Distinguish the simulated match from India 176/7 vs South Africa 169/8. Identify the failed public gate and the scope of local tests. |
