# Phase 13 · WebSocket delivery and recovery

## Reproduction and scope

Use Node 24 with the root lockfile installed. Run these commands sequentially in the repository root on a machine that allows localhost sockets. The Redis scenario needs a local `redis-server` executable. The harness forks production-mode HTTP and WebSocket servers, binds ephemeral ports on 127.0.0.1 and creates disposable SQLite databases in the system temporary directory. AI is off. The harness does not load project environment files or contact a deployed service.

```sh
node tests/phase13-realtime.mjs fanout
node tests/phase13-realtime.mjs recovery
node tests/phase13-realtime.mjs redis
```

Raw files stay local in `artifacts/phase-13/realtime/`. The harness writes per-client open times and [sequence, creation, receipt] arrays as epoch milliseconds in `fanout-{1,10,50}.json`. It also records recovery cursors and delivery sequences in `recovery.json` and cross-instance checks in `redis.json`. Backend and client are separate processes on the same machine. `server/engine.mjs` stamps each delivery before the write transaction. The client captures Date.now() at the WebSocket message callback before JSON parsing. The same wall clock eliminates cross-device synchronization error. A zero means both readings fell in the same millisecond. These measurements include the database write, broadcast and TCP delivery, excluding browser rendering.

## Live windows

Each window starts with a fresh database. Clients open `/ws?matchId=demo&since=230`. After **all** upgrades, the harness reads `GET /api/matches` for the shared cursor. Only the next fixed count of live balls is scored. No client reconnects or enters a deliberate outage in these windows. The harness waits until the HTTP cursor reaches the end plus a 1,050 ms drain, then compares every sequence, creation time, total and wicket count to `GET /api/matches/demo/balls?since=…`. Statistics reuse `scripts/load-test.mjs` and nearest-rank percentiles. Each delay must be nonnegative and strictly below one second. Timer interval is 1,000 ms, the fastest production setting. The server checks its clock at up to 75 ms intervals. CPU includes HTTP polling. The 50-client sequence crosses the recorded round boundary.

| Connected/requested | Sequence | Balls | Received/expected | Min ms | Mean ms | Median ms | P95 ms | P99 ms | Max ms |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|
| 1/1 | 231–235 | 5 | 5/5 | 0 | 1.4 | 1 | 3 | 3 | 3 |
| 10/10 | 231–240 | 10 | 100/100 | 0 | 1.27 | 1 | 2 | 2 | 2 |
| 50/50 | 231–330 | 100 | 5000/5000 | 0 | 1.3024 | 1 | 3 | 4 | 8 |

**PASS on loopback.** Each window had zero missing, duplicate, out-of-order, invalid or mismatched deliveries, no socket errors and no disconnects. Every one of the 5,000 measured callbacks in the 50-client window occurred within 8 ms. This says nothing about WAN, hosted function renewal, or real provider latency.

| Clients | UTC start–end including drain, 26 Dec 2026 | Stored gaps ms | Max client gap ms | Server CPU ms | RSS MiB before → after | Peak RSS MiB since process start |
|---:|---|---|---:|---:|---|---:|
| 1 | 18:33:16.430–18:33:23.179 | 1063–1066 | 1065 | 107.454 | 29.11 → 33.11 | 72.55 |
| 10 | 18:33:23.287–18:33:35.293 | 1062–1068 | 1068 | 199.57 | 29.35 → 26.00 | 73.16 |
| 50 | 18:33:35.398–18:35:22.927 | 1060–1067 | 1070 | 875.566 | 30.47 → 29.52 | 73.89 |

## Recovery and shared state

The recovery command tested real wall-clock pauses with a faster local engine clock. A client compared each replay plus at least two subsequent live records to persisted history. All ten cases completed with ordered sequences including over, innings and match boundaries. The interrupted replay disconnected again after applying 25 records. The next connection used 256, so application replay continued at 257.

| Actual pause ms | Cursor | Through at reconnect | Missed from applied cursor | Live through |
|---:|---:|---:|---:|---:|
|5004|231|264|33|266|
|15004|231|329|98|331|
|30006|231|427|196|429|
|60008|231|624|393|626|
|35007 interrupted|231 → 256|460|204 remaining|462|
|403–430 repeated ×5|231, 235, 239, 243, 247|233, 237, 241, 245, 249|2 each|235, 239, 243, 247, 251|

Redis plus shared local SQLite passed on two hubs. Both received message IDs 1–5, the sixth hit 429, a pick settled at 10, and duplicate bus signals did not duplicate balls. The publisher was stopped after 239. The survivor saw 231–243 once, and the rejoined client saw 240–243. Actual creation gaps were 713–760 ms under an accelerated 700 ms test clock. There is no permanent elected leader. Both processes can tick, with the transactional due time fencing each write. This evidence applies to one host with shared SQLite, not two MongoDB nodes or Vercel. Redis command exit 0. Fanout and recovery produced complete result files before a session interruption. Rerun records are tracked in the final report where available.

## Clean archive repeat

The same commands ran sequentially against revision `7a39989` in a second directory. Fanout and recovery each exited 0. The later application change only enlarged CSS hit areas and added a browser assertion. Raw samples are in the local final archive under `artifacts/phase-13/realtime/`. Logs in the worktree are `logs/repeat-fanout.log` and `logs/repeat-recovery.log` under the Phase 13 evidence folder.

| Connected/requested | Live range | Received/expected | Min ms | Mean ms | Median ms | P95 ms | P99 ms | Max ms |
|---|---|---|---:|---:|---:|---:|---:|---:|
| 1/1 | 231–235 | 5/5 | 0 | 1.2 | 1 | 2 | 2 | 2 |
| 10/10 | 231–240 | 100/100 | 0 | 1.3 | 1 | 3 | 3 | 3 |
| 50/50 | 231–330 | 5000/5000 | 0 | 1.6524 | 2 | 3 | 4 | 4 |

Again all anomaly, error and disconnect counts were zero. In the 50-client repeat, the start and end timestamps were 1798350350379 and 1798350458055 ms since epoch, including drain. Creation gaps were 1,059–1,067 ms. Server CPU was 1,083.44 ms and RSS moved from 32,034,896 to 31,806,000 bytes, peak 75,712 KiB. Across both synchronized 50-client runs, the largest observed delay was 8 ms.

All ten recovery scenarios passed again. Pauses of 5,004, 15,008, 30,009 and 60,003 ms missed 32, 98, 197 and 394 events. The interrupted replay advanced from 231 to 256 before reconnecting again and receiving the remainder through 461 followed by live balls. Each of five short disconnects missed two records. Counts depend on tick alignment.
