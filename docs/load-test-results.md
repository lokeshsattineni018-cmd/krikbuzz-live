# Realtime delivery checks

**Local Docker result — passed on 25 December 2026.** Over 300.011 seconds, all 50 clients received all 119 balls. Maximum live latency was 31 ms, all ten interrupted clients recovered, and the match continued after the containers were recreated. Public HTTPS and WSS results remain pending.

## Vercel branch tested locally on 26 December 2026

These strict runs used local WebSockets, the cloud match clock and ten deliberate disconnects. No hosted Vercel or Neon traffic was measured. Each completed run delivered 5,970 live messages and 30 replay messages. All ten interrupted clients recovered. Latencies below are in milliseconds.

| Local run | Seconds | Received | Missing / duplicate / out of order | p50 | p95 | p99 | Max | Result |
|---|---:|---:|---|---:|---:|---:|---:|---|
| In-memory test adapter | 300.007 | 6,000/6,000 | 0 / 0 / 0 | 182 | 333 | 342 | 353 | Pass |
| PGlite over TCP, first run | 300.012 | 6,000/6,000 | 0 / 0 / 0 | 180 | 346 | 6,847 | 9,347 | Failed latency |
| PGlite over TCP, repeat | 300.012 | 6,000/6,000 | 0 / 0 / 0 | 177 | 344 | 350 | 351 | Pass |

The repeat covered sequences 231 to 350 with zero invalid messages or unexpected disconnects. The largest delivery gap was 2,500 ms. Recovery p50 was 4 ms and p95, p99 and maximum were 5 ms. To reproduce locally run `node scripts/load-cloud-local.mjs` with KB_TEST_POSTGRES set to a disposable loopback PostgreSQL database. Leave the variable unset for the memory adapter.

An earlier interrupted in-memory attempt ran beyond 522 seconds without completing recovery and is excluded from the completed runs. The first TCP run exceeded the one-second target despite complete delivery. The cause was not isolated. PGlite runs PostgreSQL locally in WebAssembly. These runs exclude cloud network delays, database cold starts and the hosted function duration limit.

| Public check | Result |
|---|---|
| Vercel Hobby with planned connection renewal | Pending |
| Strict public test without renewal of the other 40 sockets | Pending |

## Procedure

Run against your own already running server from a second terminal. Use synchronized clocks on both machines. The same script accepts an HTTP(S) origin or a WS(S) URL, including a custom WebSocket path on the same host as the API.

```sh
npm run test:load -- ws://127.0.0.1:3000/ws
npm run test:load -- wss://YOUR-DOMAIN/ws
```

Fifty independent clients start from the current sequence. The 300-second window begins after all handshakes. At halfway, ten clients disconnect, wait for at least two committed deliveries and reconnect with their own last sequence. The remaining clients stay connected. After the window, the script reads the HTTP history and allows two seconds to drain late arrivals. Every expected delivery must match its sequence, timestamp, score and wicket count. Late live arrivals still count toward the latency threshold.

Live latency is the client receipt timestamp minus the server delivery timestamp. This includes the server write and fan-out. It excludes painting the screen. Percentiles use nearest rank. Messages missed during the intentional interruption count toward integrity and replay recovery, separately from live latency. Recovery is measured from reconnect initiation through the last missed delivery. A recovered client must also receive subsequent live traffic in order. An integrity error, unexpected disconnect, negative latency, maximum live delay of 1,000 ms or more, observed gap of 3,000 ms or more or insufficient volume fails the command.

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

## Live HTTPS and WSS

| UTC on 26 December | Target | Observation | Public measurement |
|---|---|---|---|
| 06:18:35 | wss://krikbuzz-live-ten-sandy.vercel.app/ws | Originless and same-origin attempts returned ENOTFOUND. The load command failed on the first fetch. Browser health displayed an HTML 404 page. | Not run |
| 06:20:54 | wss://krikbuzz-live-26kwgueek-lokeshsattineni018-cmds-projects.vercel.app/ws | Both WSS attempts returned ENOTFOUND. Load stopped on the first fetch. Anonymous browser health redirected to Vercel login. | Not run |
| — | Independent direct origin | No separate address supplied | Not run |

No counts, latency, longest gap, public heartbeat, saturation, host metrics, clock difference or proxy cutoff were observed on either target. No second network was available. The [release record](release-checks.md) lists the rerun steps. Save strict and renewal results separately. A renewal cannot qualify a failed uninterrupted run.
