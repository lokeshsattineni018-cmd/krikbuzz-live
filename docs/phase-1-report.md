# Phase 1 report

22 December 2026 IST • Krikbuzz Live • Local verification

**The second five-minute test met the delivery target on this machine.** A previous run missed the latency target. Both reports are included. Repeat on the intended public host before submission.

## Results

| Measurement | [First run](results/load-01.json) | [Second run](results/load-02.json) |
| --- | ---: | ---: |
| Duration | 300.00 s | 300.01 s |
| Connected clients | 50 | 50 |
| Deliveries measured | 118 | 119 |
| Expected client messages | 5,900 | 5,950 |
| Received client messages | 5,900 | 5,950 |
| Missing / duplicate / out of order | 0 / 0 / 0 | 0 / 0 / 0 |
| Disconnected clients | 0 | 0 |
| Longest ball interval | 2,592 ms | 2,548 ms |
| Minimum | 8 ms | 7 ms |
| Mean | 77.75 ms | 36.74 ms |
| P95 | 313 ms | 119 ms |
| P99 | 697 ms | 162 ms |
| Maximum | 2,380 ms | 401 ms |
| Every measured receipt under one second | Fail | Pass |

Both runs used two production Node processes on loopback with 25 sockets per instance. The runner captured its baseline after the connections opened. The clock origin is the same on producer and receiver. The timestamp precedes the database transaction, so these figures include write time. They stop at the client message callback. No browser rendering, public network or TLS timing is included.

The first run overlapped other build and test work. Between runs the API gained paged HTTP streaming, asynchronous Redis publication and a database-backed fallback during Redis disruption. Neither the deadline nor the latency calculation was relaxed. Workload and code both changed, so the data cannot isolate the cause of the earlier outlier. Test on dedicated resources and repeat during reconnect load before claiming a sustained guarantee.

## Verified locally

- Node 24.24.0, pnpm 11.25.0, MongoDB 7.0.28 with a single-member replica set, Redis 7.4.7 and two NestJS instances in a managed Linux environment. The services used real local processes.
- Both production targets built. API and frontend TypeScript checks passed. The production Next.js standalone server responded and the compiled API ran with the production dependency tree.
- [37 tests across five files passed](results/tests.txt). The API contract test previously hit the test runner's five-second setup limit during a concurrent build. The general runner timeout is now 20 seconds. The explicit one-second live deadline remains intact.
- Replayed 10 missed deliveries, including a forced handoff with 2 more arrivals while replay was blocked. The frontend resumed from a saved score across an API restart and refresh. A separate 132-event test covered multiple history pages. Both hubs recovered from Redis disconnects. A transaction with a failed insert left the previous score intact.
- The [60-second local idle check](results/idle.json) recorded 23 new deliveries, a 2,548 ms maximum interval and a 32 ms HTTP history response. No fans or periodic HTTP probes kept the simulator active.
- The quota suite used a mock provider with real Redis counters. It checked concurrent reservations, cached reuse, zero-viewer suppression, invalid output handling, 429 cooldowns and bounded retries. No live model credentials were used.
- Docker Compose 2.39.4 validated both configurations. In the production overlay, only the Caddy service publishes ports.

## Pending before a live evaluation

This workspace did not provide a Docker daemon. Building container images, starting Compose, restarting containers with retained volumes and running the GitHub Actions workflow remain unverified. No host, domain, cloud account or LLM account was provisioned. Hosted HTTPS, WSS, no-sleep checks, mobile interaction, and the 50-client public-link test are pending.

Only the Phase 1 foundation is implemented. The technical score page is minimal. Auth, role-protected simulation, predictions, leaderboard, fan chat, live AI integrations and final UX remain later work. The offline scorecard takes precedence over optional push and voice.

## Reproduce

Follow the [README](../README.md) and [test instructions](testing.md). Review the [reconnection explanation](websocket-recovery.md) and [capacity notes](architecture.md) for the walkthrough.
