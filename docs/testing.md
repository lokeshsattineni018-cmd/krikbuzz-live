# Testing and acceptance

Use Node 24 and install dependencies with the frozen lockfile. Start the real MongoDB replica set and Redis first. The integration tests start isolated Nest servers on ports 4367, 4368, 4370, 4381, 4382, 4390 and 4391. They use random test database names and drop only the generated database at teardown. Run them against test services only.

```sh
docker compose up -d --wait mongo redis
pnpm build
pnpm typecheck
pnpm test
pnpm test:integration
```

To use an existing replica set and Redis for tests, explicitly export MONGODB_URI and REDIS_URL. The tests default to the loopback ports in the development Compose file. Provider fixtures are local. None of these tests needs a live LLM key.

## Suites

| File | Evidence |
| --- | --- |
| tests/unit/cricket.test.ts | A01–A20 plus a 9,000-step conservation run |
| tests/unit/config.test.ts | Startup checks and cursor validation |
| tests/unit/predictions.test.ts | Run boundaries, the full 10/3/0 matrix and first-delivery locks, including wides and no-balls |
| tests/contract/http.ts | C01–C10, run by the live integration suite |
| tests/integration/live.test.ts | Storage, transaction rollback, sequencing, Redis lease transfer, replay race, database repair, multi-page reads and two disconnected Redis clients |
| tests/integration/client.test.ts | Browser connection module with real HTTP and sockets, simulated local storage, process restart and refresh |
| tests/integration/phase2.test.ts | Accounts, server roles, concurrent picks, first-ball races, awards, rollback, restart, early chases and upgrades from a Phase 1 score |
| tests/integration/fan-flow.test.ts | The web client's request and connection modules in Node, including signup, login, prediction, admin simulation, standings over the other hub and logout |
| tests/integration/quota.test.ts | Concurrent rolling budgets, mock provider calls, idle suppression, reuse, response validation, throttling and timeouts |
| tests/load/fans.mjs | 50 WebSocket clients and ledger comparison |
| tests/load/idle.mjs | Period with no test requests and post-idle timestamp audit |

## Five-minute run

Start the complete stack. Keep builds and other heavy work off the load host. The load runner exits nonzero on a failed acceptance check.

```sh
docker compose up -d --build --wait
BASE_URLS=http://127.0.0.1:4000,http://127.0.0.1:4001 pnpm test:load
```

For the evaluation link run the following with the real origin.

```sh
BASE_URLS=https://cricket.example.org CLIENTS=50 SECONDS_TO_RUN=300 node tests/load/fans.mjs
BASE_URL=https://cricket.example.org IDLE_SECONDS=3600 node tests/load/idle.mjs
```

The load script divides clients round-robin across the supplied origins. It uses WS for HTTP and WSS for HTTPS. It captures a starting sequence after all handshakes and an ending sequence after the measurement interval. Initial history and deliveries outside these boundaries are excluded. After a short drain it fetches the stored history, checks timestamps and sequence sets per peer, and reports maximum and percentile delivery times in milliseconds.

A timestamp is taken before the database write. The measurement includes the commit, dispatch, transit and client message callback. It does not measure browser painting. The time budget is strictly below 1,000 ms for every client-event pair. A long outlier fails the run regardless of the percentiles. All local processes use the same clock. For remote hosts synchronize both clocks first. Only specify SERVER_CLOCK_OFFSET_MS when independently measured as server time minus client time. An unknown offset makes latency evidence inconclusive.

Compare maxInterval against 3,000 ms and inspect the number of deliveries. The sequence comparison covers every client, including the slowest. Run the idle check separately without viewers. It performs no keepalive traffic during the wait.

## Operational checks

Verify a clean Docker build and service health, restart both API containers, then restart the database and confirm the persisted sequence is still present. Verify Caddy-issued TLS and WSS on a real DNS name. Run a browser offline/online cycle on a real mobile device. The hosted tests are separate from the local results in the report.

The GitHub Actions workflow validates dependencies, builds both targets, runs unit and integration tests, starts Compose, validates the production overlay and retains the JSON load report. The workflow runs after this project is pushed into a compatible repository. No external push is performed by the source package.
