# Realtime delivery checks

## Procedure

Run against your own already running server from a second terminal. Use synchronized clocks on both machines. The same script accepts an HTTP(S) origin or a WS(S) URL, including a custom WebSocket path on the same host as the API.

```sh
npm run test:load -- ws://127.0.0.1:3000/ws
npm run test:load -- wss://YOUR-DOMAIN/ws
```

Fifty independent clients start from the current sequence. The 300-second window begins after all handshakes. At halfway, ten clients disconnect, wait for at least two committed deliveries and reconnect with their own last sequence. The remaining clients stay connected. After the window, the script reads the HTTP history and allows two seconds to drain late arrivals. Every expected delivery must match its sequence, timestamp, score and wicket count. Late live arrivals still count toward the latency threshold.

Live latency is the client receipt timestamp minus the server delivery timestamp. This includes the server write and fan-out. It excludes painting the screen. Percentiles use nearest rank. Messages missed during the intentional interruption count toward integrity and replay recovery, separately from live latency. Recovery is measured from reconnect initiation through the last missed delivery. A recovered client must also receive subsequent live traffic in order. An integrity error, unexpected disconnect, negative latency, maximum live delay of 1,000 ms or more, observed gap above 3,000 ms or insufficient volume fails the command.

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

## Short local TCP check on 25 December 2026

On revision b617b8e the operator ran `npm test` on macOS with Node 24.24.0. The TCP fan-out check in `tests/http.test.mjs` connected 50 clients and checked three consecutive deliveries per client at a 2.5-second interval. It received **150/150** deliveries with **5 ms** maximum local delay. The test took about 7.66 seconds. The separate accelerated ten-client reconnect regression also passed. Redis was skipped.

The short TCP check does not measure five-minute network stability, public WSS latency or proxy behavior. The 300-second timings below come from the separate paired-stream run.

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

## Live HTTPS and WSS

Pending deployment. Record URL, commit, UTC time, regions, clock check, provider mode, duration, client count, sequence range, expected and received counts, live p50/p95/p99/max, maximum ball interval, missing, duplicate, out-of-order, invalid, unexpected disconnects, recovered clients and replay delay here. Retain the raw output including any failed runs.
