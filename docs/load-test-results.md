# Realtime delivery checks

**Local Docker result — passed on 25 December 2026.** Over 300.011 seconds, all 50 clients received all 119 balls. Maximum live latency was 31 ms, all ten interrupted clients recovered, and the match continued after the containers were recreated. See [Production](#production) for the later public measurements.

## Production

26 December 2026 · Mac on Wi-Fi (en0) · Node 24.24.0 · Vercel sin1 · `wss://krikbuzz-live-ten-sandy.vercel.app/ws?matchId=demo`. All times UTC, all durations in milliseconds unless noted. No second physical network was available. Each run used 50 clients for 300 seconds, including ten offline from 150 to 180 seconds. No client-side proactive renewal flag was used. The first pair exercised Vercel's natural cutoff. The second pair tests server-initiated reconnects before that cutoff.

| Run | Commit | Start UTC | Elapsed | Sequence | Expected / received | Missing / duplicate / unordered / invalid | Live p50 / p95 / p99 / max | Max stored / arrival gap | Result |
|---|---|---|---:|---|---|---|---|---|---|
| 1 | 3c39bf5 | 07:40:08.131Z | 300001 | 1354–1473 | 6000 / 6000 | 0 / 0 / 0 / 0 | 243 / 399 / 444 / 5926 | 2500 / 8355 | **Fail** |
| 2 | 3c39bf5 | 07:45:37.716Z | 300001 | 1486–1605 | 6000 / 6000 | 0 / 0 / 0 / 0 | 246 / 402 / 453 / 5810 | 2500 / 8051 | **Fail** |
| 3 | 41332d8 | 07:51:58.778Z | 300000 | 1638–1757 | 6000 / 6000 | 0 / 0 / 0 / 0 | 242 / 397 / 424 / 823 | 2500 / 2953 | Pass |
| 4 | 41332d8 | 07:57:09.195Z | 299999 | 1762–1882 | 6050 / 6050 | 0 / 0 / 0 / 0 | 244 / 400 / 435 / 605 | 2500 / 2933 | Pass |
| 5 | 0af80a5 | 09:54:03.559Z | 300000 | 4573–4722 | 7500 / 7500 | 0 / 0 / 0 / 0 | 239 / 397 / 417 / 617 | 2000 / 2401 | Pass |

| Run | Offline | Clients recovered | Replayed / expected | Planned recovery p50 / p95 / p99 / max | Auto reconnects / closes | Close code and age range | Close to first ball p50 / p95 / p99 / max | 101 / HTTP 4xx / 5xx |
|---|---:|---|---|---|---|---|---|---|
| 1 | 30002 | 10/10 | 120 / 120 | 324 / 495 / 495 / 495 | 40 / 40 | 1006 at 299843–305007 | 1648 / 1837 / 1853 / 1853 | 100 / 0 / 0 |
| 2 | 30004 | 10/10 | 120 / 120 | 399 / 700 / 700 / 700 | 40 / 40 | 1006 at 300014–305003 | 625 / 2080 / 2161 / 2161 | 100 / 0 / 0 |
| 3 | 30003 | 10/10 | 120 / 120 | 408 / 446 / 446 / 446 | 40 / 40 | 1012 at 270899–288415 | 2434 / 2714 / 2776 / 2776 | 100 / 0 / 0 |
| 4 | 30003 | 10/10 | 120 / 120 | 258 / 403 / 403 / 403 | 40 / 40 | 1012 at 270491–288203 | 2477 / 2688 / 2719 / 2719 | 100 / 0 / 0 |
| 5 | 30002 | 10/10 | 150 / 150 | 434 / 611 / 611 / 611 | 40 / 40 | 1012 at 270207–288731 | 1989 / 2154 / 2277 / 2277 | 100 / 0 / 0 |

The arrival gap is the maximum between consecutive live receipts on any client. Only the deliberate offline replay breaks the interval calculation. Automatic reconnect delays inside the measured window count toward live latency. The script waits for the next ball after the measured window to verify continuity. That extra ball is outside the latency percentiles. Automatic recovery includes waiting for the next scheduled ball. It is distinct from the time to receive a ball already generated.

Runs 1 and 2 · maximum latency changed by -116 ms and maximum live interval changed by -304 ms. The live sample counts were 5,880 and 5,880.

Runs 3 and 4 · maximum latency changed by -218 ms and maximum live interval changed by -20 ms. The live sample counts were 5,880 and 5,930.

The Mac measured latency as receipt time minus delivery timestamp with no correction. Two uncached delivery transitions near the first run bounded server minus Mac time to −160…+106 ms if offset was stable. Two post-fix transitions during run 3 gave −167…+92 ms under the same assumption. The clock samples in [live checks](live-check-results.md) give the bounds, not an exact synchronization measurement.

Natural cutoff build · `3c39bf54af62889a1f46e9f3cdee3e9c01084aac`

Staggered reconnect build · `41332d89d652a10adb5d7f4fc8d51ab5b111c783`

2,000 ms cadence build (`BALL_MS=2000`) · `0af80a52eafbbc7c9d209e8c58d7ac37aee9334d` (`dpl_4knQKB8gVm9kc7bJqsitdxhNCX3F`)

In Run 5 (`BALL_MS=2000`), all 50 clients received all 150 balls (`7,500 / 7,500` receipts), with `48 / 239 / 397 / 417 / 617 ms` (`min / p50 / p95 / p99 / max`) live latency across 7,350 samples, `2,000 ms` max stored gap, `2,401 ms` longest arrival gap, `10/10` recovery (`150/150` replayed, `428 / 434 / 611 / 611 / 611 ms`), and `40/40` staggered `1012` closes (`270,207–288,731 ms`, `autoFirstBall` `1,705 / 1,989 / 2,154 / 2,277 / 2,277 ms`). Pre-deploy check confirmed `seq 4535–4550` kept exact `2,500 ms` spacing (`4535–4540` matching pre-deploy timestamps), transitioning at `4550 → 4551` to `2,000 ms` (`4551–4567`) with zero missing sequences.

### Plain-client 330 s cutoff test (no reconnect logic)

On `0af80a5`, a single plain `ws` client connected at `09:59:19.686Z` with `since=4729` (HTTP `101`) and stayed open without reconnect logic across a `330,003 ms` window (`09:59:19.686Z` to `10:04:49.689Z`):

- Received **138** balls (`seq 4730–4867`, `14` server pings, `0` errors; live latency `min 75 / p50 267 / p95 419 / p99 445 / max 455 ms`).
- Closed at `10:03:53.612Z` (`273,926 ms` connection age) with code **`1012`** and reason `"Reconnect using your last sequence"`.
- Missed **28** balls produced between the close and `330 s`: **`seq 4868–4895`** inclusive (out of `166` stored deliveries `4730–4895`).

Because Vercel Hobby enforces a hard 300-second ceiling per WebSocket function invocation (`1006` at `299.8–305.0 s` in Runs 1–2, or proactive `1012` at `270–288 s` in Runs 3–5 and `273.9 s` here), a judge script that runs `>= 270–300 s` without reconnect logic will stop receiving balls after the socket closes. Clients that reconnect with `?since=<lastSeq>` recover cleanly within `~2 s`.

Both post-fix 2,500 ms runs and Run 5 (2,000 ms) met the delivery and timing thresholds. Run 4's timer fired at 299,999 ms for the requested 300,000 ms window. The sockets stayed active through the final HTTP read and the next delivery. The sequence window is bounded by two server reads, so the second post-fix sample included one more ball per client. The narrowest margin on 2,500 ms was 47 ms below the 3,000 ms arrival-gap threshold, whereas Run 5 on 2,000 ms cleared `< 2,500 ms` arrival gap (`2,401 ms`) and `< 800 ms` max latency (`617 ms`). These results describe the measured Wi-Fi connection and do not guarantee equivalent latency on other networks.

### What changed

The two natural-cutoff runs failed both timing thresholds. The server kept publishing at 2,500 ms intervals, but the client sometimes waited approximately five extra seconds to learn a socket had closed. In run 1, three clients resumed at 1472 and recovered the last measured ball, 1473. In run 2, 25 resumed at 1604. Timing diagnostics traced the 5,810 ms maximum to receipt of seq 1605 immediately after reconnect. Chrome independently saw a 305,073 ms socket lifetime and recovered two missed deliveries. These are delivery successes and timing failures.

The fix staggers a server close after the first live batch following a per-socket threshold between 270 and 288 seconds. Code 1012 asks the client to reconnect before the 300-second function limit. The client resumes using its last sequence. This tests continuous delivery across a change of connection. It does **not** demonstrate that one transport can stay open indefinitely. Browser and load clients must support replay. Baseline results remain separate from the post-fix runs.

### Usage

The four scheduled windows represent 58,800 connected client-seconds (50 × 300 − 10 × 30 per run), excluding setup, recovery delays, drain and browser probes. This is a workload estimate, not billed compute. No dashboard figures were supplied. In Vercel Usage, filter to krikbuzz-live, Production, 26 December 2026, from 07:40 UTC through the last run. Compare function invocations, active CPU, provisioned memory, duration, data transfer, errors and remaining plan allowance against the preceding quiet interval. Check function logs for timeouts and 5xx responses. Shared instances make socket counts an unreliable billing proxy.

## Vercel branch tested locally on 26 December 2026

These strict runs used local WebSockets, the cloud match clock and ten deliberate disconnects. No hosted Vercel or Neon traffic was measured. Each completed run delivered 5,970 live messages and 30 replay messages. All ten interrupted clients recovered. Latencies below are in milliseconds.

| Local run | Seconds | Received | Missing / duplicate / out of order | p50 | p95 | p99 | Max | Result |
|---|---:|---:|---|---:|---:|---:|---:|---|
| In-memory test adapter | 300.007 | 6,000/6,000 | 0 / 0 / 0 | 182 | 333 | 342 | 353 | Pass |
| PGlite over TCP, first run | 300.012 | 6,000/6,000 | 0 / 0 / 0 | 180 | 346 | 6,847 | 9,347 | Failed latency |
| PGlite over TCP, repeat | 300.012 | 6,000/6,000 | 0 / 0 / 0 | 177 | 344 | 350 | 351 | Pass |

The repeat covered sequences 231 to 350 with zero invalid messages or unexpected disconnects. The largest delivery gap was 2,500 ms. Recovery p50 was 4 ms and p95, p99 and maximum were 5 ms. To reproduce locally run `node scripts/load-cloud-local.mjs` with KB_TEST_POSTGRES set to a disposable loopback PostgreSQL database. Leave the variable unset for the memory adapter.

An earlier interrupted in-memory attempt ran beyond 522 seconds without completing recovery and is excluded from the completed runs. The first TCP run exceeded the one-second target despite complete delivery. The cause was not isolated. PGlite runs PostgreSQL locally in WebAssembly. These runs exclude cloud network delays, database cold starts and the hosted function duration limit.

## Procedure

Run against your own already running server from a second terminal. Use synchronized clocks on both machines. The same script accepts an HTTP(S) origin or a WS(S) URL, including a custom WebSocket path on the same host as the API.

```sh
npm run test:load -- ws://127.0.0.1:3000/ws
npm run test:load -- wss://YOUR-DOMAIN/ws
```

Fifty independent clients start from the current sequence. The 300-second window begins after all handshakes. At halfway, ten clients disconnect, wait 30 seconds and reconnect with their own last sequence. All clients reconnect on close. After the window, the script reads HTTP history and waits up to ten seconds to verify continuation. Every expected delivery must match its sequence, timestamp, score and wicket count. Late live arrivals still count toward the latency threshold.

Live latency is the client receipt timestamp minus the server delivery timestamp. This includes the server write and fan-out. It excludes painting the screen. Percentiles use nearest rank. Messages missed during the intentional interruption count toward integrity and replay recovery, separately from live latency. Recovery is measured from reconnect initiation through the last missed delivery. A recovered client must also receive subsequent live traffic in order. An integrity error, unrecovered disconnect, negative latency, maximum live delay of 1,000 ms or more, observed gap of 3,000 ms or more or insufficient volume fails the command.

## Docker and Redis on 25 December 2026

The first full-image attempt on 86a91e8 stopped during npm ci with ECONNRESET before the test began. On revision becc6ff, the operator ran the following on macOS with Node 24.24.0 and Docker Engine 29.10.2.

```sh
npm run test:docker -- --cached
```

The cached build used 24 locked JavaScript packages with AI_MODE=off. Both application containers and Redis 7.4.12 reported healthy. This build excludes the local model and native inference dependencies.

### Two-hub Redis integration

Two tests ran on the Mac against the disposable Redis container. Both passed with zero skips. Their combined test duration was 556.6975 ms. The hub instances in these checks use temporary SQLite files, separate from the timed Docker match.

| Check | Result |
|---|---|
| Chat, prediction and score propagation | The second hub received the chat event, leaderboard update and consecutive balls 231–239 after writes on the first hub. |
| Cross-hub reconnects | 25 clients per hub changed hubs twice. Each client received the exact stored sequence of 135 missed and three subsequent deliveries on each switch. |

### Timed local WebSocket test

The separate timed check connected 50 clients to the second application container after sequence 234. The two application containers shared one SQLite volume. This is local TCP via Docker Desktop with no public TLS or reverse proxy.

The measurement lasted **300.011 seconds** and covered sequences **235–353**. These 119 deliveries crossed a cycle boundary. HTTP history accounted for 119 × 50 = **5,950 expected receipts**. All 5,930 live and 20 replayed receipts matched. There were zero missing, duplicate, out-of-order or invalid messages and zero unexpected disconnects. The longest interval between stored balls was 2,578 ms.

| Population | Count | Minimum | p50 | p95 | p99 | Maximum |
|---|---:|---:|---:|---:|---:|---:|
| Live delivery | 5,930 | 2 ms | 5 ms | 7 ms | 8 ms | 31 ms |
| Reconnect to complete backlog | 10 | 5 ms | 6 ms | 6 ms | 6 ms | 6 ms |

The ten intentionally disconnected clients rejoined through sequence 296. All ten recovered and continued receiving ordered live deliveries. The 6 ms maximum measures reconnect initiation to receipt of the last missed delivery. It excludes the intentional time offline.

### Persistence after recreation

The script saved the current cursor, removed the containers while retaining the named volumes, then recreated both hubs and Redis. All three services reported healthy. The restored cursor was at least as high as the saved cursor. After 3.5 seconds the other hub reported a higher sequence. The terminal confirmed “Both hubs resumed the persisted stream after recreation.” The script then removed the test containers, network and both disposable volumes.

### Docker measurement output

The following JSON is from the operator’s terminal on revision becc6ff. Whitespace has been normalized.

```json
{
  "clients": 50,
  "elapsedMs": 300011,
  "firstSeq": 235,
  "lastSeq": 353,
  "balls": 119,
  "expected": 5950,
  "received": 5950,
  "missing": 0,
  "duplicates": 0,
  "outOfOrder": 0,
  "invalid": 0,
  "disconnects": 0,
  "maxGapMs": 2578,
  "live": {
    "samples": 5930,
    "minMs": 2,
    "p50Ms": 5,
    "p95Ms": 7,
    "p99Ms": 8,
    "maxMs": 31
  },
  "dropped": 10,
  "recovered": 10,
  "expectedReplay": 20,
  "replayed": 20,
  "recovery": {
    "samples": 10,
    "minMs": 5,
    "p50Ms": 6,
    "p95Ms": 6,
    "p99Ms": 6,
    "maxMs": 6
  }
}
```

## Short local TCP check on 25 December 2026

On revision b617b8e the operator ran `npm test` on macOS with Node 24.24.0. The TCP fan-out check in `tests/http.test.mjs` connected 50 clients and checked three consecutive deliveries per client at a 2.5-second interval. It received **150/150** deliveries with **5 ms** maximum local delay. The test took about 7.66 seconds. The separate accelerated ten-client reconnect regression also passed. Redis was skipped.

This short regression is separate from both five-minute runs. It does not measure public WSS latency or proxy behavior.

## Five-minute paired-stream run on 25 December 2026

The runner denied both TCP and Unix socket binds with EPERM. The command below drives the same WebSocket client library, HTTP parser, upgrade handler, simulator, ping/pong and on-disk SQLite store over paired duplex streams within one Node 24.24.0 process. AI and demo fans were off. This measures application delivery only. It cannot establish loopback TCP, internet, TLS, reverse proxy or browser performance.

```sh
node tests/support/local-load.mjs
```

All 5,950 receipts matched the 119 stored deliveries for sequences 231–349. All ten reconnecting clients recovered both missed balls and continued live. The longest server interval was 2,512 ms.

| Population | Count | p50 | p95 | p99 | Maximum |
|---|---:|---:|---:|---:|---:|
| Live delivery | 5,930 | 2 ms | 3 ms | 5 ms | 8 ms |
| Reconnect to complete backlog | 10 | 5 ms | 5 ms | 5 ms | 5 ms |

```json
{
  "clients": 50,
  "elapsedMs": 300006,
  "firstSeq": 231,
  "lastSeq": 349,
  "balls": 119,
  "expected": 5950,
  "received": 5950,
  "missing": 0,
  "duplicates": 0,
  "outOfOrder": 0,
  "invalid": 0,
  "disconnects": 0,
  "maxGapMs": 2512,
  "live": {
    "samples": 5930,
    "minMs": 0,
    "p50Ms": 2,
    "p95Ms": 3,
    "p99Ms": 5,
    "maxMs": 8
  },
  "dropped": 10,
  "recovered": 10,
  "expectedReplay": 20,
  "replayed": 20,
  "recovery": {
    "samples": 10,
    "minMs": 5,
    "p50Ms": 5,
    "p95Ms": 5,
    "p99Ms": 5,
    "maxMs": 5
  }
}
```

A separate accelerated regression splits 50 connections between two hubs with a shared disposable database. All change hubs twice, each time comparing 135 missed deliveries plus three new deliveries with storage. The local test uses SQLite recovery. Set TEST_REDIS to a dedicated Redis URL to include pub/sub in CI.

## Release rerun • 26 December 2026, 06:22–06:27 UTC

The local Vercel adapter used a disposable memory repository and paired streams because TCP listen returned EPERM. The server and clients shared the Mac clock. This measures JSON, HTTP, WebSocket framing, clock expansion, polling and replay. It excludes TCP, TLS, PostgreSQL, a real proxy and WAN delay. Node 24.24.0, base 287e896 with the stricter load check later committed as a1f0d6a. No function renewal. CPU, RSS and event-loop lag were not sampled.

```sh
KB_LOAD_STREAMS=1 node --import ./tests/support/streams.mjs scripts/load-cloud-local.mjs
```

Raw output from the 300-second local measurement follows. Live delay uses the receipt clock minus the server timestamp. The gap is between consecutive delivery timestamps. All 10 deliberately disconnected clients resumed. Replay delay is measured from reconnect initiation.

```text
50 connected after seq 230. Measuring 300 seconds.
10 reconnecting through seq 292.
{
  "clients": 50,
  "elapsedMs": 300007,
  "firstSeq": 231,
  "lastSeq": 350,
  "balls": 120,
  "expected": 6000,
  "received": 6000,
  "missing": 0,
  "duplicates": 0,
  "outOfOrder": 0,
  "invalid": 0,
  "disconnects": 0,
  "maxGapMs": 2500,
  "live": {
    "samples": 5970,
    "minMs": 0,
    "p50Ms": 178,
    "p95Ms": 330,
    "p99Ms": 347,
    "maxMs": 350
  },
  "dropped": 10,
  "recovered": 10,
  "expectedReplay": 30,
  "replayed": 30,
  "recovery": {
    "samples": 10,
    "minMs": 4,
    "p50Ms": 4,
    "p95Ms": 4,
    "p99Ms": 4,
    "maxMs": 4
  }
}
```

A separate local cloud-adapter run paused a second reader at open. The observed socket stayed contiguous with 3 pings at 60 seconds (seq 256), 6 at 120 seconds (280) and 6 at 125 seconds (283). The paused connection reported 1006 at cleanup. The client sent no application messages. The server continued sending balls, so this does not measure an entirely idle proxy timeout or prove the slow-reader buffer limit.

One accelerated direct-server run replaced the commentary method with an unresolved promise for the entire measurement. With 22 callbacks pending at teardown, 50 clients received 1,050/1,050 deliveries. The 1,030 live samples had p50/p95/p99/max 2/6/6/6 ms, gap 458 ms, 10/10 recoveries, 20/20 replays and zero integrity failures over 10.005 seconds. This isolates waiting on a provider. It does not simulate model CPU contention.

## Earlier HTTPS and WSS attempts

| UTC on 26 December | Target | Observation | Public measurement |
|---|---|---|---|
| 06:18:35 | wss://krikbuzz-live-ten-sandy.vercel.app/ws | Originless and same-origin attempts returned ENOTFOUND. The load command failed on the first fetch. Browser health displayed an HTML 404 page. | Not run |
| 06:20:54 | wss://krikbuzz-live-26kwgueek-lokeshsattineni018-cmds-projects.vercel.app/ws | Both WSS attempts returned ENOTFOUND. Load stopped on the first fetch. Anonymous browser health redirected to Vercel login. | Not run |
| — | Independent direct origin | No separate address supplied | Not run |

Those earlier attempts yielded no public measurements. No second network was available. The [release record](release-checks.md) lists the rerun steps. Save strict and renewal results separately. A renewal cannot qualify a failed uninterrupted run.
